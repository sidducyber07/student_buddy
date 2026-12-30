import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckSquare,
  Loader2,
  Lock,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AcademicProfile,
  ChapterItem,
  PrepCardWorkspaceState,
  SubjectItem,
} from '../types/prepcard';
import { getApiHeaders } from '../lib/authHeaders';
import {
  INBUILT_SUBJECT_CATALOG,
  INBUILT_SUBJECT_CATEGORIES,
  instantiateInbuiltSubject,
  type InbuiltSubjectCategory,
  type InbuiltSubjectTemplate,
} from '../data/inbuiltSubjects';

interface SyllabusViewProps {
  workspace: PrepCardWorkspaceState;
  canManageSyllabus?: boolean;
  onUpdateProfile: (profile: AcademicProfile) => void;
  onAddSubject: (subject: SubjectItem, initialChapters?: ChapterItem[]) => void;
  onAddChapter: (chapter: ChapterItem) => void;
  onUpdateChapter: (chapter: ChapterItem) => void;
  onDeleteChapter: (chapterId: string) => void;
}

export const SyllabusView: React.FC<SyllabusViewProps> = ({
  workspace,
  canManageSyllabus = true,
  onUpdateProfile,
  onAddSubject,
  onAddChapter,
  onUpdateChapter,
  onDeleteChapter,
}) => {
  const [profileDraft, setProfileDraft] = useState<AcademicProfile>(workspace.profile);
  const [profileSaved, setProfileSaved] = useState(false);
  const [activeSubjectId, setActiveSubjectId] = useState<string>(workspace.subjects[0]?.id || '');

  const [subjectCreateMode, setSubjectCreateMode] = useState<'inbuilt' | 'custom'>('inbuilt');
  const [inbuiltSearch, setInbuiltSearch] = useState('');
  const [inbuiltCategory, setInbuiltCategory] = useState<'All' | InbuiltSubjectCategory>('All');
  const [includeStarterUnits, setIncludeStarterUnits] = useState(true);

  const [newSubjName, setNewSubjName] = useState('');
  const [newSubjCode, setNewSubjCode] = useState('');
  const [newSubjDate, setNewSubjDate] = useState('');
  const [newSubjMarks, setNewSubjMarks] = useState('100');
  const [newSubjDuration, setNewSubjDuration] = useState('180');

  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [topicInputs, setTopicInputs] = useState<Record<string, string>>({});

  const [syllabusText, setSyllabusText] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [extractMsg, setExtractMsg] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const filteredInbuilt = useMemo(() => {
    const q = inbuiltSearch.trim().toLowerCase();
    return INBUILT_SUBJECT_CATALOG.filter((tpl) => {
      if (inbuiltCategory !== 'All' && tpl.category !== inbuiltCategory) return false;
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.code.toLowerCase().includes(q) ||
        tpl.category.toLowerCase().includes(q)
      );
    });
  }, [inbuiltSearch, inbuiltCategory]);

  const isTemplateAlreadyAdded = (tpl: InbuiltSubjectTemplate): boolean => {
    const nameLower = tpl.name.toLowerCase();
    const codeLower = tpl.code.toLowerCase();
    return workspace.subjects.some(
      (s) => s.name.toLowerCase() === nameLower || s.code.toLowerCase() === codeLower
    );
  };

  const selectedSubject =
    workspace.subjects.find((s) => s.id === activeSubjectId) || workspace.subjects[0];
  const scopedChapters = selectedSubject
    ? workspace.chapters
        .filter((c) => c.subjectId === selectedSubject.id)
        .sort((a, b) => a.unitNumber - b.unitNumber)
    : [];

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileDraft.institution.trim() || !profileDraft.course.trim()) return;
    onUpdateProfile({ ...profileDraft, updatedAt: new Date().toISOString() });
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2500);
  };

  const handleCreateSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjName.trim()) return;
    const item: SubjectItem = {
      id: `subj_${Date.now()}`,
      name: newSubjName.trim().slice(0, 120),
      code: (newSubjCode.trim() || newSubjName.trim().slice(0, 6).toUpperCase()).slice(0, 40),
      examDate: newSubjDate,
      maxMarks: Math.max(10, Math.min(1000, Number(newSubjMarks) || 100)),
      durationMinutes: Math.max(15, Math.min(600, Number(newSubjDuration) || 180)),
    };
    onAddSubject(item, []);
    setActiveSubjectId(item.id);
    setNewSubjName('');
    setNewSubjCode('');
    setNewSubjDate('');
  };

  const handleAddInbuiltSubject = (tpl: InbuiltSubjectTemplate) => {
    if (isTemplateAlreadyAdded(tpl)) return;
    const { subject, chapters } = instantiateInbuiltSubject(tpl, {
      includeStarterChapters: includeStarterUnits,
    });
    onAddSubject(subject, chapters);
    setActiveSubjectId(subject.id);
  };

  const handleCreateChapter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubject || !newChapterTitle.trim()) return;
    const nextUnit = scopedChapters.length ? Math.max(...scopedChapters.map((c) => c.unitNumber)) + 1 : 1;
    onAddChapter({
      id: `ch_${Date.now()}`,
      subjectId: selectedSubject.id,
      unitNumber: nextUnit,
      title: newChapterTitle.trim(),
      topics: [],
    });
    setNewChapterTitle('');
  };

  const handleAddTopic = (ch: ChapterItem) => {
    const val = (topicInputs[ch.id] || '').trim();
    if (!val) return;
    onUpdateChapter({
      ...ch,
      topics: [
        ...ch.topics,
        { id: `top_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, title: val, completed: false },
      ],
    });
    setTopicInputs((prev) => ({ ...prev, [ch.id]: '' }));
  };

  const handleToggleTopic = (ch: ChapterItem, topicId: string) => {
    onUpdateChapter({
      ...ch,
      topics: ch.topics.map((t) =>
        t.id === topicId
          ? { ...t, completed: !t.completed, revisedAt: !t.completed ? new Date().toISOString().slice(0, 10) : undefined }
          : t
      ),
    });
  };

  const handleSyllabusFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedSubject) return;
    setExtracting(true);
    setExtractMsg(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const s = String(reader.result || '');
          resolve(s.includes(',') ? s.split(',')[1] : s);
        };
        reader.onerror = () => reject(new Error('Failed to read selected file.'));
        reader.readAsDataURL(file);
      });
      const headers = await getApiHeaders();
      const resp = await fetch('/api/ai/extract-syllabus', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          fileBase64: base64,
          mimeType: file.type || 'application/pdf',
          subjectName: selectedSubject.name,
          model: workspace.preferences.aiModel,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Syllabus extraction failed.');
      }
      for (const ch of data.result.chapters || []) {
        onAddChapter({
          id: `ch_${Date.now()}_${ch.unitNumber}_${Math.random().toString(36).slice(2, 5)}`,
          subjectId: selectedSubject.id,
          unitNumber: ch.unitNumber,
          title: ch.title,
          topics: (ch.topics || []).map((t: string, idx: number) => ({
            id: `top_${Date.now()}_${ch.unitNumber}_${idx}`,
            title: t,
            completed: false,
          })),
        });
      }
      setExtractMsg({
        type: 'ok',
        text: `Extracted ${data.result.chapters?.length || 0} syllabus unit(s) into ${selectedSubject.name}.`,
      });
    } catch (err) {
      setExtractMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to parse syllabus document.',
      });
    } finally {
      setExtracting(false);
      e.target.value = '';
    }
  };

  const handleExtractFromText = async () => {
    if (!selectedSubject || !syllabusText.trim()) return;
    setExtracting(true);
    setExtractMsg(null);
    try {
      const headers = await getApiHeaders();
      const resp = await fetch('/api/ai/extract-syllabus', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          mimeType: 'text/plain',
          rawText: syllabusText,
          subjectName: selectedSubject.name,
          model: workspace.preferences.aiModel,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) throw new Error(data.error || 'Syllabus extraction failed.');
      for (const ch of data.result.chapters || []) {
        onAddChapter({
          id: `ch_${Date.now()}_${ch.unitNumber}_${Math.random().toString(36).slice(2, 5)}`,
          subjectId: selectedSubject.id,
          unitNumber: ch.unitNumber,
          title: ch.title,
          topics: (ch.topics || []).map((t: string, idx: number) => ({
            id: `top_${Date.now()}_${ch.unitNumber}_${idx}`,
            title: t,
            completed: false,
          })),
        });
      }
      setSyllabusText('');
      setExtractMsg({
        type: 'ok',
        text: `Added ${data.result.chapters?.length || 0} structured unit(s) from your syllabus text.`,
      });
    } catch (err) {
      setExtractMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Extraction failed.',
      });
    } finally {
      setExtracting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
          {canManageSyllabus ? 'Academic profile & syllabus' : 'Course syllabus'}
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          Flexible hierarchy: Country → Institution / Board → Course → Level → Subject → Chapter → Topic
        </p>
      </div>

      {!canManageSyllabus && (
        <div className="flex items-start gap-3 rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs text-slate-700">
          <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Syllabus and subjects are set by <strong>Staff / Administrators</strong> (read-only view).
            You can upload questions in <strong>Paper Vault</strong> and start mock exams anytime.
          </span>
        </div>
      )}

      {/* Academic Hierarchy Form */}
      <form onSubmit={handleSaveProfile} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">Academic hierarchy</h3>
          {profileSaved && <span className="text-xs font-medium text-emerald-700">Saved</span>}
        </div>
        <fieldset disabled={!canManageSyllabus} className="grid grid-cols-1 md:grid-cols-3 gap-4 disabled:opacity-80">
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Country / System</span>
            <input
              type="text"
              value={profileDraft.country}
              onChange={(e) => setProfileDraft({ ...profileDraft, country: e.target.value })}
              placeholder="e.g., India, UK, US, IB, International"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50 focus:border-indigo-700 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Board / School / University</span>
            <input
              required
              type="text"
              value={profileDraft.institution}
              onChange={(e) => setProfileDraft({ ...profileDraft, institution: e.target.value })}
              placeholder="e.g., Oxford, MIT, CBSE, Anna University"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50 focus:border-indigo-700 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Course / Degree / Program</span>
            <input
              required
              type="text"
              value={profileDraft.course}
              onChange={(e) => setProfileDraft({ ...profileDraft, course: e.target.value })}
              placeholder="e.g., B.Sc. Computer Science"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50 focus:border-indigo-700 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Class / Semester / Year</span>
            <input
              type="text"
              value={profileDraft.academicLevel}
              onChange={(e) => setProfileDraft({ ...profileDraft, academicLevel: e.target.value })}
              placeholder="e.g., Semester 4 or Grade 12"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50 focus:border-indigo-700 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Examination type</span>
            <input
              type="text"
              value={profileDraft.examType}
              onChange={(e) => setProfileDraft({ ...profileDraft, examType: e.target.value })}
              placeholder="e.g., End-Semester Written Exam"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50 focus:border-indigo-700 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Syllabus version</span>
            <input
              type="text"
              value={profileDraft.syllabusVersion}
              onChange={(e) => setProfileDraft({ ...profileDraft, syllabusVersion: e.target.value })}
              placeholder="e.g., 2026 Revision"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50 focus:border-indigo-700 focus:outline-none"
            />
          </label>
        </fieldset>
        {canManageSyllabus && (
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-indigo-900 text-white text-sm font-medium hover:bg-indigo-800 transition-colors cursor-pointer"
            >
              Save academic profile
            </button>
          </div>
        )}
      </form>

      {/* Subjects & Syllabus Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Subjects</h3>
            <div className="space-y-1.5 mb-4">
              {workspace.subjects.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">No subjects yet. Add one below.</p>
              ) : (
                workspace.subjects.map((subj) => {
                  const chs = workspace.chapters.filter((c) => c.subjectId === subj.id);
                  const topics = chs.flatMap((c) => c.topics);
                  const done = topics.filter((t) => t.completed).length;
                  const pct = topics.length ? Math.round((done / topics.length) * 100) : 0;
                  return (
                    <button
                      key={subj.id}
                      type="button"
                      onClick={() => setActiveSubjectId(subj.id)}
                      className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                        selectedSubject?.id === subj.id
                          ? 'bg-indigo-50/70 border-indigo-200 text-indigo-950'
                          : 'bg-white border-transparent hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium truncate">{subj.name}</span>
                        <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0 ml-2">{pct}%</span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {subj.code} · {subj.maxMarks}m · {subj.durationMinutes} min
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {canManageSyllabus && (
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-800">Create subject</div>
                <div
                  role="tablist"
                  aria-label="Subject creation mode"
                  className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-medium"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={subjectCreateMode === 'inbuilt'}
                    onClick={() => setSubjectCreateMode('inbuilt')}
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      subjectCreateMode === 'inbuilt'
                        ? 'bg-white text-indigo-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Inbuilt
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={subjectCreateMode === 'custom'}
                    onClick={() => setSubjectCreateMode('custom')}
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      subjectCreateMode === 'custom'
                        ? 'bg-white text-indigo-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Custom
                  </button>
                </div>
              </div>

              {subjectCreateMode === 'inbuilt' ? (
                <div className="space-y-2.5">
                  <div className="relative">
                    <Search
                      className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={inbuiltSearch}
                      onChange={(e) => setInbuiltSearch(e.target.value)}
                      placeholder="Search inbuilt subjects…"
                      className="w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs focus:border-indigo-700 focus:outline-none"
                    />
                  </div>

                  <select
                    aria-label="Filter inbuilt subject category"
                    value={inbuiltCategory}
                    onChange={(e) =>
                      setInbuiltCategory(e.target.value as 'All' | InbuiltSubjectCategory)
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white focus:border-indigo-700 focus:outline-none"
                  >
                    {INBUILT_SUBJECT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat === 'All' ? 'All categories' : cat}
                      </option>
                    ))}
                  </select>

                  <label className="flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={includeStarterUnits}
                      onChange={(e) => setIncludeStarterUnits(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-800 focus:ring-indigo-600"
                    />
                    Include starter units &amp; topics
                  </label>

                  <ul className="max-h-64 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {filteredInbuilt.length === 0 ? (
                      <li className="px-3 py-4 text-center text-xs text-slate-500">
                        No matching inbuilt subjects. Switch to <strong>Custom</strong> to create one.
                      </li>
                    ) : (
                      filteredInbuilt.map((tpl) => {
                        const added = isTemplateAlreadyAdded(tpl);
                        return (
                          <li
                            key={tpl.templateId}
                            className="px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50/80"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-slate-900 truncate">
                                {tpl.name}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate tabular-nums">
                                {tpl.code} · {tpl.units.length} units · {tpl.category}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={added}
                              onClick={() => handleAddInbuiltSubject(tpl)}
                              className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                                added
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                                  : 'bg-indigo-900 text-white hover:bg-indigo-800 cursor-pointer'
                              }`}
                            >
                              {added ? (
                                <>
                                  <Check className="w-3 h-3" aria-hidden="true" />
                                  Added
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3 h-3" aria-hidden="true" />
                                  Add
                                </>
                              )}
                            </button>
                          </li>
                        );
                      })
                    )}
                  </ul>
                </div>
              ) : (
                <form onSubmit={handleCreateSubject} className="space-y-2.5">
                  <input
                    required
                    type="text"
                    value={newSubjName}
                    onChange={(e) => setNewSubjName(e.target.value)}
                    placeholder="Custom subject name"
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-700 focus:outline-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newSubjCode}
                      onChange={(e) => setNewSubjCode(e.target.value)}
                      placeholder="Code (e.g. CS-301)"
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-700 focus:outline-none"
                    />
                    <input
                      type="date"
                      value={newSubjDate}
                      onChange={(e) => setNewSubjDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-700 focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={10}
                      max={1000}
                      value={newSubjMarks}
                      onChange={(e) => setNewSubjMarks(e.target.value)}
                      placeholder="Max marks"
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-700 focus:outline-none"
                    />
                    <input
                      type="number"
                      min={15}
                      max={600}
                      value={newSubjDuration}
                      onChange={(e) => setNewSubjDuration(e.target.value)}
                      placeholder="Duration (m)"
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-700 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    Add custom subject
                  </button>
                </form>
              )}
            </div>
            )}
          </div>
        </section>

        <section className="lg:col-span-8 space-y-4">
          {!selectedSubject ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-800 flex items-center justify-center mx-auto">
                <BookOpen className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-900">
                  {canManageSyllabus ? 'Start by adding a subject' : 'No subjects assigned yet'}
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {canManageSyllabus ? (
                    <>
                      Pick from ready-made <strong>Inbuilt</strong> subjects (with starter units and topics)
                      or create a <strong>Custom</strong> subject tailored to your syllabus.
                    </>
                  ) : (
                    'Your staff administrator has not configured subjects for this workspace yet. You can still upload question papers in Paper Vault.'
                  )}
                </p>
              </div>
              {canManageSyllabus && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSubjectCreateMode('inbuilt')}
                    className="px-4 py-2 rounded-lg bg-indigo-900 text-white text-xs font-medium hover:bg-indigo-800 cursor-pointer"
                  >
                    Browse inbuilt subjects
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubjectCreateMode('custom')}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-slate-800 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                  >
                    Create custom subject
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* AI Syllabus Import (Staff Only) */}
              {canManageSyllabus && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Import syllabus for {selectedSubject.name}
                    </h3>
                    <p className="text-xs text-slate-500">Upload a syllabus PDF/image or paste syllabus text to structure units automatically with Gemini.</p>
                  </div>
                  <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-xs font-medium hover:bg-indigo-100 cursor-pointer whitespace-nowrap">
                    {extracting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    Upload PDF / Image
                    <input
                      type="file"
                      accept=".pdf,image/png,image/jpeg,image/webp"
                      onChange={handleSyllabusFile}
                      disabled={extracting}
                      className="hidden"
                    />
                  </label>
                </div>
                <textarea
                  rows={3}
                  value={syllabusText}
                  onChange={(e) => setSyllabusText(e.target.value)}
                  placeholder="Or paste raw syllabus text here (e.g., Unit 1: Electrostatics - Gauss Law, Capacitance...)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-700 focus:outline-none"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs">
                    {extractMsg && (
                      <span className={extractMsg.type === 'ok' ? 'text-emerald-700 font-medium' : 'text-rose-700 font-medium'}>
                        {extractMsg.text}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleExtractFromText}
                    disabled={extracting || !syllabusText.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-900 text-white text-xs font-medium hover:bg-indigo-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    Extract units with AI
                  </button>
                </div>
              </div>
              )}

              {/* Chapters List */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h3 className="text-base font-semibold text-slate-900">Chapters & topics</h3>
                  {canManageSyllabus && (
                    <form onSubmit={handleCreateChapter} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newChapterTitle}
                        onChange={(e) => setNewChapterTitle(e.target.value)}
                        placeholder="New unit / chapter title"
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-700 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                      >
                        Add unit
                      </button>
                    </form>
                  )}
                </div>

                {scopedChapters.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center">
                    No chapters added for {selectedSubject.name} yet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {scopedChapters.map((ch) => {
                      const doneCount = ch.topics.filter((t) => t.completed).length;
                      return (
                        <div key={ch.id} className="py-4 first:pt-1 last:pb-1 space-y-3">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <span className="text-xs text-slate-500 tabular-nums">
                                Unit {ch.unitNumber} · {doneCount}/{ch.topics.length} completed
                              </span>
                              <h4 className="text-sm font-semibold text-slate-900">{ch.title}</h4>
                            </div>
                            {canManageSyllabus && (
                              <button
                                type="button"
                                onClick={() => onDeleteChapter(ch.id)}
                                aria-label={`Delete chapter ${ch.title}`}
                                className="p-1.5 text-slate-400 hover:text-rose-700 rounded cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                          <ul className="space-y-1.5">
                            {ch.topics.map((topic) => (
                              <li key={topic.id} className="flex items-center justify-between text-xs py-1">
                                {canManageSyllabus ? (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleTopic(ch, topic.id)}
                                    className="flex items-center gap-2 text-left text-slate-800 hover:text-indigo-900 cursor-pointer"
                                  >
                                    {topic.completed ? (
                                      <CheckSquare className="w-4 h-4 text-indigo-700 shrink-0" aria-hidden="true" />
                                    ) : (
                                      <Square className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                                    )}
                                    <span className={topic.completed ? 'line-through text-slate-500' : ''}>
                                      {topic.title}
                                    </span>
                                  </button>
                                ) : (
                                  <div className="flex items-center gap-2 text-left text-slate-800">
                                    {topic.completed ? (
                                      <CheckSquare className="w-4 h-4 text-indigo-700 shrink-0" aria-hidden="true" />
                                    ) : (
                                      <Square className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                                    )}
                                    <span className={topic.completed ? 'line-through text-slate-500' : ''}>
                                      {topic.title}
                                    </span>
                                  </div>
                                )}
                                {topic.revisedAt && (
                                  <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                                    {topic.revisedAt}
                                  </span>
                                )}
                              </li>
                            ))}
                          </ul>
                          {canManageSyllabus && (
                            <div className="flex items-center gap-2 pt-1">
                              <input
                                type="text"
                                value={topicInputs[ch.id] || ''}
                                onChange={(e) => setTopicInputs({ ...topicInputs, [ch.id]: e.target.value })}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleAddTopic(ch);
                                  }
                                }}
                                placeholder="Add topic to this unit…"
                                className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-indigo-700 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleAddTopic(ch)}
                                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                Add topic
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
