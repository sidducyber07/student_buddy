import React, { useMemo, useState } from 'react';
import { CheckCircle2, FileText, Loader2, Pencil, Save, Search, Sparkles, Trash2, Upload, X } from 'lucide-react';
import type {
  Difficulty,
  PrepCardWorkspaceState,
  QuestionItem,
  QuestionPaperItem,
} from '../types/prepcard';
import { stripOptionPrefix } from '../utils/prepcardEngine';
import { getApiHeaders } from '../lib/authHeaders';

interface PaperVaultViewProps {
  workspace: PrepCardWorkspaceState;
  onAddPaperWithQuestions: (paper: QuestionPaperItem, extracted: QuestionItem[]) => void;
  onVerifyQuestion: (questionId: string, updates: Partial<QuestionItem>) => void;
  onDeletePaper: (paperId: string) => void;
}

export const PaperVaultView: React.FC<PaperVaultViewProps> = ({
  workspace,
  onAddPaperWithQuestions,
  onVerifyQuestion,
  onDeletePaper,
}) => {
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('all');
  const [selectedPaperId, setSelectedPaperId] = useState<string>(workspace.papers[0]?.id || '');
  const [confirmDeletePaperId, setConfirmDeletePaperId] = useState<string | null>(null);
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    text: string;
    topic: string;
    marks: string;
    difficulty: Difficulty;
    answerKey: string;
    explanation: string;
  } | null>(null);

  const [uploadSubjectId, setUploadSubjectId] = useState<string>(workspace.subjects[0]?.id || '');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadYear, setUploadYear] = useState(String(new Date().getFullYear()));
  const [uploadExamType, setUploadExamType] = useState('End-Semester');
  const [uploadSourceUrl, setUploadSourceUrl] = useState('');
  const [rawPasteText, setRawPasteText] = useState('');
  const [processing, setProcessing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const years = useMemo(
    () => Array.from(new Set(workspace.papers.map((p) => p.year))).sort((a, b) => b - a),
    [workspace.papers]
  );

  const filteredPapers = useMemo(() => {
    return workspace.papers
      .filter((p) => (subjectFilter === 'all' ? true : p.subjectId === subjectFilter))
      .filter((p) => (yearFilter === 'all' ? true : String(p.year) === yearFilter))
      .filter((p) =>
        search.trim()
          ? `${p.title} ${p.examType} ${p.year}`.toLowerCase().includes(search.toLowerCase())
          : true
      )
      .sort((a, b) => b.year - a.year);
  }, [workspace.papers, subjectFilter, yearFilter, search]);

  const activePaper = workspace.papers.find((p) => p.id === selectedPaperId) || filteredPapers[0];
  const paperQuestions = useMemo(
    () => (activePaper ? workspace.questions.filter((q) => q.paperId === activePaper.id) : []),
    [workspace.questions, activePaper]
  );

  const runExtraction = async (payload: {
    fileBase64?: string;
    mimeType: string;
    fileName?: string;
    rawText?: string;
  }) => {
    const subj = workspace.subjects.find((s) => s.id === (uploadSubjectId || workspace.subjects[0]?.id));
    if (!subj) {
      setStatusMsg({ type: 'error', text: 'Create a subject inside Syllabus Setup before uploading a paper.' });
      return;
    }
    setProcessing(true);
    setStatusMsg(null);
    try {
      const syllabusTopics = workspace.chapters
        .filter((c) => c.subjectId === subj.id)
        .flatMap((c) => c.topics.map((t) => t.title));

      const headers = await getApiHeaders();
      const resp = await fetch('/api/ai/extract-paper', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          fileBase64: payload.fileBase64,
          mimeType: payload.mimeType,
          rawText: payload.rawText,
          subjectName: subj.name,
          syllabusTopics,
          model: workspace.preferences.aiModel,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Question paper processing failed.');
      }

      const paperId = `paper_${Date.now()}`;
      const extracted = data.result.questions || [];
      const hasUncertain = extracted.some((q: { confidence: number }) => q.confidence < 0.78);

      const newPaper: QuestionPaperItem = {
        id: paperId,
        subjectId: subj.id,
        title: uploadTitle.trim() || data.result.detectedTitle || `${subj.name} Paper (${uploadYear})`,
        year: Number(uploadYear) || data.result.detectedYear || new Date().getFullYear(),
        examType: uploadExamType.trim() || data.result.detectedExamType || 'Examination',
        sourceType: uploadSourceUrl.trim() ? 'configured_source' : 'manual_upload',
        sourceUrl: uploadSourceUrl.trim() || undefined,
        retrievalDate: new Date().toISOString().slice(0, 10),
        fileName: payload.fileName,
        fileMimeType: payload.mimeType,
        extractionStatus: hasUncertain ? 'needs_review' : 'completed',
        questionCount: extracted.length,
        maxMarks: Number(
          data.result.detectedMaxMarks ||
            extracted.reduce((s: number, q: { marks: number }) => s + Number(q.marks || 0), 0)
        ),
        uploadedAt: new Date().toISOString(),
      };

      const mappedQuestions: QuestionItem[] = extracted.map(
        (
          q: {
            text: string;
            topic: string;
            marks: number;
            questionType: QuestionItem['questionType'];
            difficulty: QuestionItem['difficulty'];
            options?: string[];
            answerKey?: string;
            explanation?: string;
            confidence: number;
            sourceLocation?: string;
            section?: string;
          },
          idx: number
        ) => ({
          id: `q_${paperId}_${idx}`,
          subjectId: subj.id,
          paperId,
          topic: q.topic,
          text: q.text,
          questionType: q.questionType,
          marks: q.marks,
          difficulty: q.difficulty,
          year: newPaper.year,
          options:
            q.options && q.options.length > 0
              ? q.options.map((o) => stripOptionPrefix(o))
              : undefined,
          answerKey: q.answerKey ? stripOptionPrefix(q.answerKey) : '',
          explanation: q.explanation || '',
          provenance: 'verified_extracted',
          confidence: q.confidence,
          verificationStatus: q.confidence >= 0.78 ? 'verified' : 'needs_review',
          bookmarked: false,
          sourceLocation: q.sourceLocation,
          section: q.section,
          createdAt: new Date().toISOString(),
        })
      );

      onAddPaperWithQuestions(newPaper, mappedQuestions);
      setSelectedPaperId(paperId);
      setUploadTitle('');
      setRawPasteText('');
      setStatusMsg({
        type: 'ok',
        text: `Processed ${mappedQuestions.length} question(s) from "${newPaper.title}". ${
          hasUncertain ? 'Low-confidence items are flagged for review.' : 'All extractions passed confidence threshold.'
        }`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to extract question paper.',
      });
    } finally {
      setProcessing(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setStatusMsg({ type: 'error', text: 'File exceeds the 10 MB upload limit.' });
      e.target.value = '';
      return;
    }
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const s = String(reader.result || '');
        resolve(s.includes(',') ? s.split(',')[1] : s);
      };
      reader.onerror = () => reject(new Error('Could not read file.'));
      reader.readAsDataURL(file);
    });
    await runExtraction({
      fileBase64: base64,
      mimeType: file.type || 'application/pdf',
      fileName: file.name,
    });
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Question paper vault</h2>
        <p className="text-sm text-slate-500 mt-1">
          Upload digital PDFs or scanned paper images for multimodal OCR & question extraction with provenance tracking.
        </p>
      </div>

      {/* Upload & Processing Pipeline */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Upload & process examination paper</h3>
            <p className="text-xs text-slate-500">Original wording is preserved verbatim; uncertain OCR extractions are flagged for review.</p>
          </div>
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-900 text-white text-xs font-medium hover:bg-indigo-800 cursor-pointer whitespace-nowrap">
            {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            Upload PDF / Scanned Image
            <input
              type="file"
              accept=".pdf,image/png,image/jpeg,image/webp"
              onChange={handleFileUpload}
              disabled={processing}
              className="hidden"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <select
            value={uploadSubjectId || workspace.subjects[0]?.id || ''}
            onChange={(e) => setUploadSubjectId(e.target.value)}
            aria-label="Subject for uploaded paper"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-700 focus:outline-none"
          >
            {workspace.subjects.length === 0 ? (
              <option value="">Add a subject first</option>
            ) : (
              workspace.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))
            )}
          </select>
          <input
            type="text"
            value={uploadTitle}
            onChange={(e) => setUploadTitle(e.target.value)}
            placeholder="Paper title (optional)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-700 focus:outline-none"
          />
          <input
            type="number"
            min={1950}
            max={2100}
            value={uploadYear}
            onChange={(e) => setUploadYear(e.target.value)}
            placeholder="Exam year"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-700 focus:outline-none"
          />
          <input
            type="text"
            value={uploadExamType}
            onChange={(e) => setUploadExamType(e.target.value)}
            placeholder="Exam type (Mid/End-Sem)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-700 focus:outline-none"
          />
          <input
            type="url"
            value={uploadSourceUrl}
            onChange={(e) => setUploadSourceUrl(e.target.value)}
            placeholder="Official source URL (optional)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-700 focus:outline-none"
          />
        </div>

        <div className="space-y-2">
          <textarea
            rows={3}
            value={rawPasteText}
            onChange={(e) => setRawPasteText(e.target.value)}
            placeholder="Or paste raw question paper text here to parse sections, marks, and topics with Gemini…"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-700 focus:outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs">
              {statusMsg && (
                <span className={statusMsg.type === 'ok' ? 'text-emerald-700 font-medium' : 'text-rose-700 font-medium'}>
                  {statusMsg.text}
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={processing || !rawPasteText.trim()}
              onClick={() => runExtraction({ mimeType: 'text/plain', rawText: rawPasteText })}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg border border-slate-300 text-slate-800 text-xs font-medium hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-700" aria-hidden="true" />
              Parse pasted paper text
            </button>
          </div>
        </div>
      </section>

      {/* Vault List + Extracted Questions Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-100 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search papers…"
                className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-1.5 text-xs focus:border-indigo-700 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                aria-label="Filter papers by subject"
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
              >
                <option value="all">All subjects</option>
                {workspace.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code}
                  </option>
                ))}
              </select>
              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                aria-label="Filter papers by year"
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
              >
                <option value="all">All years</option>
                {years.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
            {filteredPapers.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">No papers match your filters.</p>
            ) : (
              filteredPapers.map((paper) => {
                const subj = workspace.subjects.find((s) => s.id === paper.subjectId);
                return (
                  <button
                    key={paper.id}
                    type="button"
                    onClick={() => setSelectedPaperId(paper.id)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      activePaper?.id === paper.id ? 'bg-indigo-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs text-slate-500 mb-0.5 tabular-nums">
                          {subj?.code || 'Subject'} · {paper.year} · {paper.sourceType === 'demo_sample' ? 'Demo sample' : paper.sourceType === 'configured_source' ? 'External ref' : 'Uploaded'}
                        </div>
                        <h4 className="text-sm font-medium text-slate-900 truncate">{paper.title}</h4>
                        <div className="text-xs text-slate-500 mt-1 tabular-nums">
                          {paper.questionCount} questions · {paper.maxMarks} marks ·{' '}
                          <span className={paper.extractionStatus === 'needs_review' ? 'text-amber-700 font-medium' : 'text-emerald-700 font-medium'}>
                            {paper.extractionStatus.replace('_', ' ')}
                          </span>
                        </div>
                      </div>
                      <FileText className="w-4 h-4 text-slate-400 shrink-0 mt-1" aria-hidden="true" />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          {!activePaper ? (
            <p className="text-sm text-slate-500 text-center py-12">Select a paper from the repository to inspect extracted questions.</p>
          ) : (
            <div className="space-y-4">
              <div className="pb-4 border-b border-slate-100 flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-slate-500 mb-1 tabular-nums">
                    {activePaper.year} · {activePaper.examType} ·{' '}
                    {activePaper.sourceType === 'demo_sample' ? 'Illustrative sample document' : 'User-supplied paper'}
                    {activePaper.retrievalDate ? ` · Retrieved ${activePaper.retrievalDate}` : ''}
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900">{activePaper.title}</h3>
                  {activePaper.notes && <p className="text-xs text-slate-500 mt-1">{activePaper.notes}</p>}
                </div>
                {confirmDeletePaperId === activePaper.id ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = activePaper.id;
                        setConfirmDeletePaperId(null);
                        setEditingQuestionId(null);
                        setEditDraft(null);
                        onDeletePaper(targetId);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium hover:bg-rose-700 cursor-pointer"
                    >
                      Confirm delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeletePaperId(null)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeletePaperId(activePaper.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Delete paper
                  </button>
                )}
              </div>

              {paperQuestions.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">No extracted questions linked to this paper yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {paperQuestions.map((q, idx) => {
                    const isEditing = editingQuestionId === q.id && editDraft !== null;
                    return (
                      <div key={q.id} className="py-4 first:pt-1 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="tabular-nums">
                            Q{idx + 1} · {q.marks}m · {q.questionType.replace('_', ' ')} · {q.topic}
                            {typeof q.confidence === 'number' ? ` · ${Math.round(q.confidence * 100)}% conf.` : ''}
                          </span>
                          <div className="flex items-center gap-3">
                            <span className={q.verificationStatus === 'verified' ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                              {q.verificationStatus.replace('_', ' ')}
                            </span>
                            {!isEditing && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingQuestionId(q.id);
                                  setEditDraft({
                                    text: q.text,
                                    topic: q.topic,
                                    marks: String(q.marks),
                                    difficulty: q.difficulty,
                                    answerKey: q.answerKey,
                                    explanation: q.explanation || '',
                                  });
                                }}
                                className="inline-flex items-center gap-1 text-slate-600 font-medium hover:text-slate-900 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                Edit
                              </button>
                            )}
                            {q.verificationStatus !== 'verified' && !isEditing && (
                              <button
                                type="button"
                                onClick={() => onVerifyQuestion(q.id, { verificationStatus: 'verified' })}
                                className="inline-flex items-center gap-1 text-indigo-700 font-medium hover:text-indigo-900 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                Approve
                              </button>
                            )}
                          </div>
                        </div>

                        {isEditing && editDraft ? (
                          <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-3 space-y-2.5">
                            <label className="block">
                              <span className="text-[11px] font-medium text-slate-600">Question text</span>
                              <textarea
                                rows={2}
                                value={editDraft.text}
                                onChange={(e) => setEditDraft({ ...editDraft, text: e.target.value })}
                                className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              />
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <label className="block">
                                <span className="text-[11px] font-medium text-slate-600">Topic</span>
                                <input
                                  type="text"
                                  value={editDraft.topic}
                                  onChange={(e) => setEditDraft({ ...editDraft, topic: e.target.value })}
                                  className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                />
                              </label>
                              <label className="block">
                                <span className="text-[11px] font-medium text-slate-600">Marks</span>
                                <input
                                  type="number"
                                  min={0.5}
                                  max={100}
                                  step={0.5}
                                  value={editDraft.marks}
                                  onChange={(e) => setEditDraft({ ...editDraft, marks: e.target.value })}
                                  className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                                />
                              </label>
                              <label className="block">
                                <span className="text-[11px] font-medium text-slate-600">Difficulty</span>
                                <select
                                  value={editDraft.difficulty}
                                  onChange={(e) =>
                                    setEditDraft({ ...editDraft, difficulty: e.target.value as Difficulty })
                                  }
                                  className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                >
                                  <option value="easy">Easy</option>
                                  <option value="medium">Medium</option>
                                  <option value="hard">Hard</option>
                                </select>
                              </label>
                            </div>
                            <label className="block">
                              <span className="text-[11px] font-medium text-slate-600">Answer key</span>
                              <input
                                type="text"
                                value={editDraft.answerKey}
                                onChange={(e) => setEditDraft({ ...editDraft, answerKey: e.target.value })}
                                className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              />
                            </label>
                            <label className="block">
                              <span className="text-[11px] font-medium text-slate-600">Explanation (optional)</span>
                              <textarea
                                rows={2}
                                value={editDraft.explanation}
                                onChange={(e) => setEditDraft({ ...editDraft, explanation: e.target.value })}
                                className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              />
                            </label>
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  const trimmedText = editDraft.text.trim();
                                  if (!trimmedText) return;
                                  const parsedMarks = Math.max(0.5, Math.min(100, Number(editDraft.marks) || q.marks));
                                  onVerifyQuestion(q.id, {
                                    text: trimmedText,
                                    topic: editDraft.topic.trim() || q.topic,
                                    marks: parsedMarks,
                                    difficulty: editDraft.difficulty,
                                    answerKey: editDraft.answerKey.trim(),
                                    explanation: editDraft.explanation.trim(),
                                    verificationStatus: 'verified',
                                  });
                                  setEditingQuestionId(null);
                                  setEditDraft(null);
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-indigo-900 text-white text-xs font-medium hover:bg-indigo-800 cursor-pointer"
                              >
                                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                                Save & verify
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingQuestionId(null);
                                  setEditDraft(null);
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <p className="text-sm text-slate-900 leading-relaxed">{q.text}</p>
                            {q.options && q.options.length > 0 && (
                              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs text-slate-600 pl-2">
                                {q.options.map((opt, oi) => (
                                  <li key={oi}>{String.fromCharCode(65 + oi)}. {stripOptionPrefix(opt)}</li>
                                ))}
                              </ul>
                            )}
                            {q.answerKey && (
                              <p className="text-xs text-slate-600 bg-slate-50 rounded-lg px-3 py-2">
                                <span className="font-medium text-slate-800">Answer key:</span> {q.answerKey}
                              </p>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
