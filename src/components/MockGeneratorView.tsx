import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  FileCheck2,
  FolderArchive,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  ActiveExamPaper,
  AppSection,
  Difficulty,
  ExamSectionSpec,
  MockBuildFlow,
  PrepCardWorkspaceState,
  QuestionItem,
  QuestionType,
} from '../types/prepcard';
import {
  calculateMarksFromSections,
  deriveSyllabusFromUploadedQuestions,
  mergeOriginalAndGeneratedQuestions,
  selectUploadedQuestionsForExam,
  validateMockPaper,
} from '../utils/prepcardEngine';
import { auth } from '../lib/firebase';

interface MockGeneratorViewProps {
  workspace: PrepCardWorkspaceState;
  initialSubjectId?: string;
  buildFlow: MockBuildFlow;
  onOpenModePrompt: () => void;
  onNavigate?: (section: AppSection) => void;
  onStartExam: (paper: ActiveExamPaper) => void;
}

const QUESTION_TYPE_OPTIONS: Array<{ value: QuestionType; label: string }> = [
  { value: 'mcq', label: 'MCQ' },
  { value: 'multi_select', label: 'Multiple select' },
  { value: 'true_false', label: 'True / False' },
  { value: 'fill_blank', label: 'Fill in blank' },
  { value: 'short_answer', label: 'Short answer' },
  { value: 'long_answer', label: 'Long answer' },
  { value: 'numerical', label: 'Numerical' },
  { value: 'case_based', label: 'Case-based' },
  { value: 'application', label: 'Application' },
  { value: 'coding', label: 'Coding' },
  { value: 'match', label: 'Match following' },
];

export const MockGeneratorView: React.FC<MockGeneratorViewProps> = ({
  workspace,
  initialSubjectId,
  buildFlow,
  onOpenModePrompt,
  onNavigate,
  onStartExam,
}) => {
  const defaultSubj =
    workspace.subjects.find((s) => s.id === initialSubjectId) || workspace.subjects[0];

  const [subjectId, setSubjectId] = useState(defaultSubj?.id || '');
  const [title, setTitle] = useState(
    defaultSubj
      ? `${defaultSubj.name} — ${buildFlow === 'uploaded_only' ? 'Uploaded Set Exam' : 'Original + AI Mock Exam'}`
      : 'Custom Mock Examination'
  );
  const [selectedPaperIds, setSelectedPaperIds] = useState<string[]>([]);
  const [difficulty, setDifficulty] = useState<Difficulty | 'mixed'>('mixed');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [negativeMarking, setNegativeMarking] = useState(0);
  const [practiceMode, setPracticeMode] = useState(false);

  // Uploaded-only subset selection state
  const [uploadedCount, setUploadedCount] = useState<number>(6);
  const [shuffleOrder, setShuffleOrder] = useState(true);

  // Hybrid flow: original core count + additional AI sections
  const [originalKeepCount, setOriginalKeepCount] = useState<number>(4);
  const [additionalSections, setAdditionalSections] = useState<ExamSectionSpec[]>([
    {
      id: 'add_sec_a',
      title: 'Additional Objective Set',
      questionType: 'mcq',
      questionCount: 2,
      marksPerQuestion: 2,
    },
    {
      id: 'add_sec_b',
      title: 'Additional Short Answer Set',
      questionType: 'short_answer',
      questionCount: 2,
      marksPerQuestion: 3,
    },
  ]);

  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewPaper, setPreviewPaper] = useState<ActiveExamPaper | null>(null);
  const [previewBreakdown, setPreviewBreakdown] = useState<{
    originalCount: number;
    generatedCount: number;
    skippedDuplicates: number;
  } | null>(null);

  const selectedSubject =
    workspace.subjects.find((s) => s.id === subjectId) || workspace.subjects[0];

  // Clear preview & update default title when switching build mode
  useEffect(() => {
    setPreviewPaper(null);
    setPreviewBreakdown(null);
    setErrorMsg(null);
    if (selectedSubject) {
      setTitle(
        `${selectedSubject.name} — ${
          buildFlow === 'uploaded_only' ? 'Uploaded Set Exam' : 'Original + AI Mock Exam'
        }`
      );
    }
  }, [buildFlow, selectedSubject?.id]);

  // Uploaded papers belonging to this subject
  const subjectPapers = useMemo(
    () =>
      selectedSubject
        ? workspace.papers.filter((p) => p.subjectId === selectedSubject.id)
        : [],
    [workspace.papers, selectedSubject]
  );

  // All uploaded/existing questions belonging to this subject
  const allSubjectUploadedQuestions = useMemo(
    () =>
      selectedSubject
        ? workspace.questions.filter((q) => q.subjectId === selectedSubject.id)
        : [],
    [workspace.questions, selectedSubject]
  );

  // Filtered uploaded pool respecting selected paper checkboxes & difficulty (for uploaded_only)
  const matchingUploadedPool = useMemo(
    () =>
      selectUploadedQuestionsForExam(allSubjectUploadedQuestions, {
        subjectId: selectedSubject?.id,
        paperIds: selectedPaperIds,
        difficulty: buildFlow === 'uploaded_only' ? difficulty : 'mixed',
        count: allSubjectUploadedQuestions.length,
        shuffle: false,
      }),
    [allSubjectUploadedQuestions, selectedSubject?.id, selectedPaperIds, difficulty, buildFlow]
  );

  const effectiveUploadedCount = useMemo(() => {
    if (matchingUploadedPool.length === 0) return 0;
    return Math.max(1, Math.min(uploadedCount, matchingUploadedPool.length));
  }, [uploadedCount, matchingUploadedPool.length]);

  const effectiveOriginalKeepCount = useMemo(() => {
    if (matchingUploadedPool.length === 0) return 0;
    return Math.max(1, Math.min(originalKeepCount, matchingUploadedPool.length));
  }, [originalKeepCount, matchingUploadedPool.length]);

  const originalCorePreview = useMemo(
    () =>
      selectUploadedQuestionsForExam(allSubjectUploadedQuestions, {
        subjectId: selectedSubject?.id,
        paperIds: selectedPaperIds,
        difficulty: 'mixed',
        count: effectiveOriginalKeepCount,
        shuffle: false,
      }),
    [allSubjectUploadedQuestions, selectedSubject?.id, selectedPaperIds, effectiveOriginalKeepCount]
  );

  // Derived syllabus strictly from the selected uploaded questions
  const derivedSyllabus = useMemo(
    () => deriveSyllabusFromUploadedQuestions(originalCorePreview),
    [originalCorePreview]
  );

  const originalCoreMarks = useMemo(
    () => Number(originalCorePreview.reduce((s, q) => s + Number(q.marks || 0), 0).toFixed(1)),
    [originalCorePreview]
  );

  const additionalMarks = useMemo(
    () => calculateMarksFromSections(additionalSections),
    [additionalSections]
  );
  const additionalQuestionCount = useMemo(
    () => additionalSections.reduce((sum, s) => sum + Math.max(0, s.questionCount), 0),
    [additionalSections]
  );

  const uploadedOnlyPreviewMarks = useMemo(() => {
    const slice = matchingUploadedPool.slice(0, effectiveUploadedCount);
    return Number(slice.reduce((s, q) => s + Number(q.marks || 0), 0).toFixed(1));
  }, [matchingUploadedPool, effectiveUploadedCount]);

  const togglePaperId = (paperId: string) => {
    setSelectedPaperIds((prev) =>
      prev.includes(paperId) ? prev.filter((id) => id !== paperId) : [...prev, paperId]
    );
  };

  const addAdditionalSection = () => {
    setAdditionalSections((prev) => [
      ...prev,
      {
        id: `add_sec_${Date.now()}`,
        title: `Additional Set ${String.fromCharCode(65 + prev.length)}`,
        questionType: 'long_answer',
        questionCount: 1,
        marksPerQuestion: 5,
      },
    ]);
  };

  const updateAdditionalSection = (id: string, patch: Partial<ExamSectionSpec>) => {
    setAdditionalSections((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const removeAdditionalSection = (id: string) => {
    if (additionalSections.length <= 1) return;
    setAdditionalSections((prev) => prev.filter((s) => s.id !== id));
  };

  // Option 1: Deterministic exam strictly from uploaded question list
  const handleBuildUploadedOnlyExam = () => {
    setErrorMsg(null);
    setPreviewBreakdown(null);
    if (!selectedSubject) {
      setErrorMsg('No subject is available yet. Ask your staff administrator to set up subjects.');
      return;
    }
    const picked = selectUploadedQuestionsForExam(allSubjectUploadedQuestions, {
      subjectId: selectedSubject.id,
      paperIds: selectedPaperIds,
      difficulty,
      count: effectiveUploadedCount,
      shuffle: shuffleOrder,
    });
    if (picked.length === 0) {
      setErrorMsg(
        'No uploaded questions match this filter. Upload a question paper in Paper Vault or widen the filter.'
      );
      return;
    }
    const totalMarks = Number(picked.reduce((s, q) => s + Number(q.marks || 0), 0).toFixed(2));
    const validation = validateMockPaper(picked, totalMarks, picked.length);
    setPreviewBreakdown({
      originalCount: picked.length,
      generatedCount: 0,
      skippedDuplicates: 0,
    });
    setPreviewPaper({
      id: `upload_mock_${Date.now()}`,
      title: title.trim() || `${selectedSubject.name} — Uploaded Set Exam`,
      subjectId: selectedSubject.id,
      mode: 'previous_paper',
      totalMarks: validation.actualTotalMarks,
      durationMinutes: Math.max(5, Number(durationMinutes) || 45),
      negativeMarking: Math.max(0, Number(negativeMarking) || 0),
      practiceMode,
      instructions: [
        `Built strictly from ${picked.length} uploaded question(s) — zero AI-generated questions added.`,
        `Total marks: ${validation.actualTotalMarks} | Duration: ${Math.max(5, Number(durationMinutes) || 45)} minutes.`,
        negativeMarking > 0
          ? `Negative marking of -${negativeMarking} applies to incorrect objective answers.`
          : 'No negative marking is applied.',
      ],
      questions: picked,
      validationWarnings: [...validation.errors, ...validation.warnings],
      startedAt: new Date().toISOString(),
    });
  };

  // Fallback for Option 2 if AI fails: launch using just the originals
  const handleStartOriginalsOnlyFallback = () => {
    if (!selectedSubject || originalCorePreview.length === 0) return;
    setErrorMsg(null);
    const validation = validateMockPaper(
      originalCorePreview,
      originalCoreMarks,
      originalCorePreview.length
    );
    setPreviewBreakdown({
      originalCount: originalCorePreview.length,
      generatedCount: 0,
      skippedDuplicates: 0,
    });
    setPreviewPaper({
      id: `orig_only_${Date.now()}`,
      title: `${selectedSubject.name} — Originals Only`,
      subjectId: selectedSubject.id,
      mode: 'previous_paper',
      totalMarks: validation.actualTotalMarks,
      durationMinutes: Math.max(5, Number(durationMinutes) || 45),
      negativeMarking: Math.max(0, Number(negativeMarking) || 0),
      practiceMode,
      instructions: [
        `Running with the ${originalCorePreview.length} original uploaded question(s) only.`,
      ],
      questions: originalCorePreview,
      validationWarnings: [...validation.errors, ...validation.warnings],
      startedAt: new Date().toISOString(),
    });
  };

  // Option 2: Keep original uploaded questions + derive syllabus from them + generate additional via Gemini
  const handleGenerateHybridFromUploads = async () => {
    setErrorMsg(null);
    setPreviewBreakdown(null);
    if (!selectedSubject) {
      setErrorMsg('No subject is available yet. Ask your staff administrator to set up subjects.');
      return;
    }
    if (originalCorePreview.length === 0) {
      setErrorMsg(
        'Upload at least one question paper in Paper Vault first so PrepCard can use those questions as the syllabus.'
      );
      return;
    }
    if (additionalMarks <= 0 || additionalQuestionCount <= 0) {
      setErrorMsg('Configure at least one additional question section with valid count and marks.');
      return;
    }

    setGenerating(true);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const resp = await fetch('/api/ai/generate-mock', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          title: title.trim() || `${selectedSubject.name} — Original + AI Mock Exam`,
          subjectName: selectedSubject.name,
          academicContext: `${workspace.profile.institution} · ${workspace.profile.course} · Grounded strictly in the uploaded questions as syllabus`,
          mode: 'hybrid',
          targetMarks: additionalMarks,
          durationMinutes: Math.max(5, Number(durationMinutes) || 45),
          difficulty,
          topics: derivedSyllabus.topics,
          sections: additionalSections.map((s) => ({
            title: s.title,
            questionType: s.questionType,
            questionCount: s.questionCount,
            marksPerQuestion: s.marksPerQuestion,
          })),
          historicalExamples: derivedSyllabus.historicalExamples,
          model: workspace.preferences.aiModel,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(
          data.error || 'Gemini could not generate additional questions right now.'
        );
      }

      const mappedGenerated: QuestionItem[] = (data.result.questions || []).map(
        (
          q: {
            section: string;
            text: string;
            questionType: QuestionType;
            marks: number;
            difficulty: Difficulty;
            topic: string;
            options?: string[];
            answerKey: string;
            evaluationCriteria?: string;
            explanation?: string;
            provenance: 'ai_generated' | 'ai_modified_historical';
          },
          idx: number
        ) => ({
          id: `gen_${Date.now()}_${idx}`,
          subjectId: selectedSubject.id,
          topic: q.topic,
          text: q.text,
          questionType: q.questionType,
          marks: Number(q.marks),
          difficulty: q.difficulty,
          options: q.options && q.options.length > 0 ? q.options : undefined,
          answerKey: q.answerKey,
          evaluationCriteria: q.evaluationCriteria,
          explanation: q.explanation,
          provenance: 'ai_generated',
          verificationStatus: 'unverified',
          bookmarked: false,
          section: q.section || 'Additional AI Set',
          createdAt: new Date().toISOString(),
        })
      );

      const merged = mergeOriginalAndGeneratedQuestions(originalCorePreview, mappedGenerated);
      const expectedTotal = Number(
        merged.questions.reduce((s, q) => s + Number(q.marks || 0), 0).toFixed(2)
      );
      const validation = validateMockPaper(merged.questions, expectedTotal, merged.questions.length);

      const notes: string[] = [...validation.errors, ...validation.warnings];
      if (merged.skippedDuplicates > 0) {
        notes.push(
          `Skipped ${merged.skippedDuplicates} duplicate generated question(s) that matched an original.`
        );
      }

      setPreviewBreakdown({
        originalCount: merged.originalCount,
        generatedCount: merged.generatedCount,
        skippedDuplicates: merged.skippedDuplicates,
      });
      setPreviewPaper({
        id: `hybrid_upload_${Date.now()}`,
        title: title.trim() || `${selectedSubject.name} — Original + AI Mock Exam`,
        subjectId: selectedSubject.id,
        mode: 'hybrid',
        totalMarks: validation.actualTotalMarks,
        durationMinutes: Math.max(5, Number(durationMinutes) || 45),
        negativeMarking: Math.max(0, Number(negativeMarking) || 0),
        practiceMode,
        instructions: [
          `Includes ${merged.originalCount} original uploaded question(s) plus ${merged.generatedCount} newly generated AI question(s) derived from the uploaded topics.`,
          `Total marks: ${validation.actualTotalMarks} | Duration: ${Math.max(5, Number(durationMinutes) || 45)} minutes.`,
          negativeMarking > 0
            ? `Negative marking of -${negativeMarking} applies to incorrect objective answers.`
            : 'No negative marking is applied.',
        ],
        questions: merged.questions,
        validationWarnings: notes,
        startedAt: new Date().toISOString(),
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to generate additional questions from the uploaded syllabus.'
      );
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-indigo-700 mb-1">
            {buildFlow === 'uploaded_only'
              ? 'Option 1 · Normal — Uploaded questions only'
              : 'Option 2 · Expanded — Original + AI generated'}
          </p>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            {buildFlow === 'uploaded_only'
              ? 'Mock exam from uploaded set'
              : 'Original questions + AI generated'}
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            {buildFlow === 'uploaded_only'
              ? 'Select questions strictly from your uploaded question list. Zero AI questions are added.'
              : 'Keep your original uploaded questions and treat their topics as the syllabus to generate fresh questions alongside them.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenModePrompt}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          Switch exam mode
        </button>
      </div>

      {/* Empty uploaded-questions state */}
      {allSubjectUploadedQuestions.length === 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <FolderArchive className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-semibold text-amber-950">
                No uploaded questions found for {selectedSubject?.name || 'this subject'}
              </h3>
              <p className="text-xs text-amber-900/90 mt-0.5">
                Upload a question paper (PDF, image, or pasted text) in Paper Vault first so PrepCard can build this exam from your question list.
              </p>
            </div>
          </div>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('vault')}
              className="px-4 py-2 rounded-lg bg-amber-900 text-white text-xs font-medium hover:bg-amber-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Upload questions
            </button>
          )}
        </div>
      )}

      {/* Configuration Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 space-y-5">
          {/* Core Exam Settings */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-xs font-medium text-slate-600">Subject</span>
                <select
                  value={selectedSubject?.id || ''}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSubjectId(id);
                    setSelectedPaperIds([]);
                    setPreviewPaper(null);
                    setPreviewBreakdown(null);
                    setErrorMsg(null);
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-indigo-700 focus:outline-none"
                >
                  {workspace.subjects.length === 0 && <option value="">No subjects assigned</option>}
                  {workspace.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600">Examination title</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-700 focus:outline-none"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="block">
                <span className="text-xs font-medium text-slate-600">Duration (minutes)</span>
                <input
                  type="number"
                  min={5}
                  max={360}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:border-indigo-700 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600">
                  {buildFlow === 'uploaded_only' ? 'Difficulty filter' : 'AI question difficulty'}
                </span>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as Difficulty | 'mixed')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-indigo-700 focus:outline-none"
                >
                  <option value="mixed">Mixed</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600">Negative marking</span>
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  max={5}
                  value={negativeMarking}
                  onChange={(e) => setNegativeMarking(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:border-indigo-700 focus:outline-none"
                />
              </label>
            </div>

            {/* Uploaded Paper Filter */}
            {subjectPapers.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">
                    Uploaded question sets ({selectedPaperIds.length === 0 ? 'All sets' : `${selectedPaperIds.length} selected`})
                  </span>
                  {selectedPaperIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedPaperIds([])}
                      className="text-xs font-medium text-indigo-700 hover:text-indigo-900 cursor-pointer"
                    >
                      Use all sets
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {subjectPapers.map((p) => {
                    const countInPaper = allSubjectUploadedQuestions.filter(
                      (q) => q.paperId === p.id
                    ).length;
                    const checked = selectedPaperIds.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className={`flex items-start gap-2.5 p-3 rounded-lg border text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'border-indigo-700 bg-indigo-50/50 text-indigo-950'
                            : 'border-slate-200 hover:bg-slate-50 text-slate-800'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePaperId(p.id)}
                          className="mt-0.5 rounded border-slate-300 text-indigo-900"
                        />
                        <div className="min-w-0">
                          <div className="font-medium truncate">{p.title}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {p.year} · {countInPaper} question(s)
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Mode-Specific Count Controls */}
            {buildFlow === 'uploaded_only' ? (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-800">
                      Number of questions to show from uploaded list
                    </div>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {matchingUploadedPool.length} matching question(s) available
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      aria-label="Number of questions to include"
                      min={matchingUploadedPool.length > 0 ? 1 : 0}
                      max={Math.max(1, matchingUploadedPool.length)}
                      value={effectiveUploadedCount}
                      onChange={(e) => setUploadedCount(Math.max(1, Number(e.target.value) || 1))}
                      className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono tabular-nums text-center focus:border-indigo-700 focus:outline-none"
                    />
                    {matchingUploadedPool.length >= 2 && (
                      <button
                        type="button"
                        onClick={() =>
                          setUploadedCount(Math.max(1, Math.ceil(matchingUploadedPool.length / 2)))
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Half
                      </button>
                    )}
                    {matchingUploadedPool.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setUploadedCount(matchingUploadedPool.length)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        All ({matchingUploadedPool.length})
                      </button>
                    )}
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shuffleOrder}
                    onChange={(e) => setShuffleOrder(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-900"
                  />
                  Randomly pick &amp; shuffle subset from the uploaded list
                </label>
              </div>
            ) : (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-800">
                      Original uploaded questions to keep
                    </div>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      These originals stay verbatim in your exam and define the syllabus for AI
                      generation ({matchingUploadedPool.length} available).
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      aria-label="Original uploaded questions to keep"
                      min={matchingUploadedPool.length > 0 ? 1 : 0}
                      max={Math.max(1, matchingUploadedPool.length)}
                      value={effectiveOriginalKeepCount}
                      onChange={(e) =>
                        setOriginalKeepCount(Math.max(1, Number(e.target.value) || 1))
                      }
                      className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono tabular-nums text-center focus:border-indigo-700 focus:outline-none"
                    />
                    {matchingUploadedPool.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setOriginalKeepCount(matchingUploadedPool.length)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Keep all
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            <label className="flex items-center gap-2 text-xs text-slate-700 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={practiceMode}
                onChange={(e) => setPracticeMode(e.target.checked)}
                className="rounded border-slate-300 text-indigo-900"
              />
              Practice mode (allow revealing answer hints during the test)
            </label>
          </div>

          {/* Option 2 Only: Derived Syllabus Panel + Additional AI Sections */}
          {buildFlow === 'hybrid_from_uploads' && (
            <>
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-indigo-800" aria-hidden="true" />
                      Derived syllabus from uploaded questions
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Extracted automatically from your {originalCorePreview.length} selected
                      uploaded question(s). Gemini uses these topics as the syllabus to generate
                      additional matching questions.
                    </p>
                  </div>
                </div>

                {derivedSyllabus.topicSummary.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">
                    Select or upload questions to inspect the inferred syllabus topics.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    {derivedSyllabus.topicSummary.map((item) => (
                      <div
                        key={item.topic}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80 text-xs"
                      >
                        <span className="font-medium text-slate-900 truncate">{item.topic}</span>
                        <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                          {item.count}Q · avg {item.avgMarks}m
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Additional AI questions to generate
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Fresh questions generated alongside your original uploaded set.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addAdditionalSection}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:text-indigo-900 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    Add section
                  </button>
                </div>

                <div className="space-y-2">
                  {additionalSections.map((sec) => (
                    <div
                      key={sec.id}
                      className="grid grid-cols-12 gap-2 items-center bg-slate-50 border border-slate-200/80 rounded-lg p-2.5"
                    >
                      <input
                        type="text"
                        value={sec.title}
                        onChange={(e) => updateAdditionalSection(sec.id, { title: e.target.value })}
                        aria-label="Additional section title"
                        className="col-span-12 sm:col-span-4 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <select
                        value={sec.questionType}
                        onChange={(e) =>
                          updateAdditionalSection(sec.id, {
                            questionType: e.target.value as QuestionType,
                          })
                        }
                        aria-label="Additional question format"
                        className="col-span-5 sm:col-span-3 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      >
                        {QUESTION_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <div className="col-span-3 sm:col-span-2 flex items-center gap-1">
                        <input
                          type="number"
                          min={1}
                          max={30}
                          value={sec.questionCount}
                          onChange={(e) =>
                            updateAdditionalSection(sec.id, {
                              questionCount: Math.max(1, Number(e.target.value)),
                            })
                          }
                          aria-label="Additional question count"
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono tabular-nums"
                        />
                        <span className="text-[11px] text-slate-500 shrink-0">Q</span>
                      </div>
                      <div className="col-span-3 sm:col-span-2 flex items-center gap-1">
                        <input
                          type="number"
                          min={0.5}
                          max={20}
                          step="0.5"
                          value={sec.marksPerQuestion}
                          onChange={(e) =>
                            updateAdditionalSection(sec.id, {
                              marksPerQuestion: Math.max(0.5, Number(e.target.value)),
                            })
                          }
                          aria-label="Additional marks per question"
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono tabular-nums"
                        />
                        <span className="text-[11px] text-slate-500 shrink-0">m</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeAdditionalSection(sec.id)}
                        aria-label={`Remove ${sec.title}`}
                        disabled={additionalSections.length <= 1}
                        className="col-span-1 flex justify-end text-slate-400 hover:text-rose-700 disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </section>

        {/* Summary & Actions Sidebar */}
        <section className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">Exam summary</h3>

            {buildFlow === 'uploaded_only' ? (
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Source</dt>
                  <dd className="text-xs font-medium text-slate-900">Uploaded set only</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Questions to show</dt>
                  <dd className="font-mono tabular-nums font-medium text-slate-900">
                    {effectiveUploadedCount} / {matchingUploadedPool.length}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Approx. marks</dt>
                  <dd className="font-mono tabular-nums font-medium text-slate-900">
                    {uploadedOnlyPreviewMarks}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">AI questions added</dt>
                  <dd className="font-mono tabular-nums font-medium text-slate-900">0</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Duration</dt>
                  <dd className="font-mono tabular-nums font-medium text-slate-900">
                    {durationMinutes} min
                  </dd>
                </div>
              </dl>
            ) : (
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Original uploaded</dt>
                  <dd className="font-mono tabular-nums font-medium text-slate-900">
                    {originalCorePreview.length}Q ({originalCoreMarks}m)
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Additional AI</dt>
                  <dd className="font-mono tabular-nums font-medium text-indigo-800">
                    +{additionalQuestionCount}Q ({additionalMarks}m)
                  </dd>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-100">
                  <dt className="text-slate-700 font-medium">Combined total</dt>
                  <dd className="font-mono tabular-nums font-semibold text-slate-900">
                    {originalCorePreview.length + additionalQuestionCount}Q (
                    {Number((originalCoreMarks + additionalMarks).toFixed(1))}m)
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Syllabus topics</dt>
                  <dd className="font-mono tabular-nums text-xs text-slate-700">
                    {derivedSyllabus.topics.length} inferred
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">AI model</dt>
                  <dd className="font-mono text-xs text-slate-700">
                    {workspace.preferences.aiModel}
                  </dd>
                </div>
              </dl>
            )}

            {errorMsg && (
              <div className="space-y-2 rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
                {buildFlow === 'hybrid_from_uploads' && originalCorePreview.length > 0 && (
                  <button
                    type="button"
                    onClick={handleStartOriginalsOnlyFallback}
                    className="font-semibold underline underline-offset-2 text-rose-900 cursor-pointer"
                  >
                    Build with original uploaded questions only
                  </button>
                )}
              </div>
            )}

            <div className="pt-2">
              {buildFlow === 'uploaded_only' ? (
                <button
                  type="button"
                  disabled={!selectedSubject || matchingUploadedPool.length === 0}
                  onClick={handleBuildUploadedOnlyExam}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-indigo-900 text-white text-sm font-medium hover:bg-indigo-800 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <FileCheck2 className="w-4 h-4" aria-hidden="true" />
                  Build exam from uploaded set
                </button>
              ) : (
                <button
                  type="button"
                  disabled={generating || !selectedSubject || originalCorePreview.length === 0}
                  onClick={handleGenerateHybridFromUploads}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-indigo-900 text-white text-sm font-medium hover:bg-indigo-800 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {generating ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                  )}
                  {generating ? 'Generating additional…' : 'Keep originals & generate additional'}
                </button>
              )}
            </div>
          </div>

          {previewPaper && (
            <div className="bg-white border border-indigo-200 rounded-xl p-6 space-y-3">
              <div className="flex items-center gap-2 text-xs font-medium text-indigo-800">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                Paper ready for simulation
              </div>
              <h4 className="text-sm font-semibold text-slate-900">{previewPaper.title}</h4>
              <p className="text-xs text-slate-600 tabular-nums">
                {previewPaper.questions.length} question(s) · {previewPaper.totalMarks} total marks ·{' '}
                {previewPaper.durationMinutes} min
              </p>
              {previewBreakdown && (
                <div className="text-[11px] text-slate-700 bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2 tabular-nums">
                  {previewBreakdown.generatedCount > 0 ? (
                    <span>
                      Composition: <strong>{previewBreakdown.originalCount} original</strong> +{' '}
                      <strong>{previewBreakdown.generatedCount} AI generated</strong>
                    </span>
                  ) : (
                    <span>
                      Composition: <strong>{previewBreakdown.originalCount} original</strong> from
                      uploaded list (0 AI generated)
                    </span>
                  )}
                </div>
              )}
              {previewPaper.validationWarnings.length > 0 && (
                <ul className="space-y-1 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                  {previewPaper.validationWarnings.map((w, i) => (
                    <li key={i}>• {w}</li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                onClick={() => onStartExam(previewPaper)}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800 cursor-pointer"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                Start examination
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
