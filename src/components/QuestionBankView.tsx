import React, { useMemo, useState } from 'react';
import { Bookmark, Layers, Search } from 'lucide-react';
import type { PrepCardWorkspaceState, QuestionItem } from '../types/prepcard';
import { stripOptionPrefix } from '../utils/prepcardEngine';

interface QuestionBankViewProps {
  workspace: PrepCardWorkspaceState;
  onToggleBookmark: (questionId: string) => void;
  onPracticeSelected: (questions: QuestionItem[], title: string) => void;
}

const PROVENANCE_LABEL: Record<QuestionItem['provenance'], string> = {
  official_source: 'Official source',
  verified_extracted: 'Verified extracted',
  ai_generated: 'AI-generated',
  ai_modified_historical: 'AI-modified historical',
};

export const QuestionBankView: React.FC<QuestionBankViewProps> = ({
  workspace,
  onToggleBookmark,
  onPracticeSelected,
}) => {
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState('all');
  const [provenanceFilter, setProvenanceFilter] = useState('all');
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());
  const [flashcardMode, setFlashcardMode] = useState(false);
  const [flashIdx, setFlashIdx] = useState(0);
  const [flashFlipped, setFlashFlipped] = useState(false);

  const filtered = useMemo(() => {
    return workspace.questions
      .filter((q) => (subjectFilter === 'all' ? true : q.subjectId === subjectFilter))
      .filter((q) => (typeFilter === 'all' ? true : q.questionType === typeFilter))
      .filter((q) => (difficultyFilter === 'all' ? true : q.difficulty === difficultyFilter))
      .filter((q) => (provenanceFilter === 'all' ? true : q.provenance === provenanceFilter))
      .filter((q) => (onlyBookmarked ? q.bookmarked : true))
      .filter((q) =>
        search.trim()
          ? `${q.text} ${q.topic} ${q.answerKey}`.toLowerCase().includes(search.toLowerCase())
          : true
      );
  }, [workspace.questions, subjectFilter, typeFilter, difficultyFilter, provenanceFilter, onlyBookmarked, search]);

  const hasActiveFilters =
    search.trim().length > 0 ||
    subjectFilter !== 'all' ||
    typeFilter !== 'all' ||
    difficultyFilter !== 'all' ||
    provenanceFilter !== 'all' ||
    onlyBookmarked;

  const resetFilters = () => {
    setSearch('');
    setSubjectFilter('all');
    setTypeFilter('all');
    setDifficultyFilter('all');
    setProvenanceFilter('all');
    setOnlyBookmarked(false);
    setFlashIdx(0);
    setFlashFlipped(false);
  };

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const currentFlash = filtered[Math.min(flashIdx, Math.max(0, filtered.length - 1))];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Question bank</h2>
          <p className="text-sm text-slate-500 mt-1">
            Search verified extracted and AI-generated questions with explicit provenance labels and flashcard review.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setFlashcardMode((v) => !v);
              setFlashIdx(0);
              setFlashFlipped(false);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            {flashcardMode ? 'List view' : 'Flashcard mode'}
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => onPracticeSelected(filtered.slice(0, 10), `Filtered Practice (${Math.min(10, filtered.length)}Q)`)}
            className="px-4 py-2 rounded-lg bg-indigo-900 text-white text-xs font-medium hover:bg-indigo-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            Practice filtered ({Math.min(10, filtered.length)})
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search question text or topic…"
            className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-1.5 text-xs focus:border-indigo-700 focus:outline-none"
          />
        </div>
        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          aria-label="Filter by subject"
          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
        >
          <option value="all">All subjects</option>
          {workspace.subjects.map((s) => (
            <option key={s.id} value={s.id}>{s.code}</option>
          ))}
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          aria-label="Filter by question type"
          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
        >
          <option value="all">All formats</option>
          <option value="mcq">MCQ</option>
          <option value="multi_select">Multi-select</option>
          <option value="true_false">True / False</option>
          <option value="fill_blank">Fill blank</option>
          <option value="match">Match</option>
          <option value="short_answer">Short answer</option>
          <option value="long_answer">Long answer</option>
          <option value="numerical">Numerical</option>
          <option value="case_based">Case-based</option>
          <option value="application">Application</option>
          <option value="coding">Coding</option>
        </select>
        <select
          value={difficultyFilter}
          onChange={(e) => setDifficultyFilter(e.target.value)}
          aria-label="Filter by difficulty"
          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
        >
          <option value="all">All difficulty</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>
        <div className="flex items-center gap-2">
          <select
            value={provenanceFilter}
            onChange={(e) => setProvenanceFilter(e.target.value)}
            aria-label="Filter by provenance"
            className="flex-1 min-w-0 rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
          >
            <option value="all">All sources</option>
            <option value="official_source">Official</option>
            <option value="verified_extracted">Extracted</option>
            <option value="ai_generated">AI-generated</option>
            <option value="ai_modified_historical">AI-modified</option>
          </select>
          <button
            type="button"
            onClick={() => setOnlyBookmarked((v) => !v)}
            aria-label="Show bookmarked only"
            className={`p-1.5 rounded-lg border cursor-pointer ${
              onlyBookmarked
                ? 'bg-indigo-900 border-indigo-900 text-white'
                : 'border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Bookmark className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm text-slate-500">No questions match the current filters.</p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>
      ) : flashcardMode && currentFlash ? (
        <div className="max-w-2xl mx-auto space-y-4">
          <div className="text-xs text-slate-500 flex justify-between tabular-nums">
            <span>Card {Math.min(flashIdx + 1, filtered.length)} of {filtered.length}</span>
            <span>{currentFlash.topic} · {PROVENANCE_LABEL[currentFlash.provenance]}</span>
          </div>
          <button
            type="button"
            onClick={() => setFlashFlipped((v) => !v)}
            className="w-full min-h-[260px] bg-white border border-slate-200 rounded-xl p-8 text-left flex flex-col justify-between hover:border-indigo-300 transition-colors cursor-pointer"
          >
            <div>
              <div className="text-xs font-medium text-indigo-700 mb-3">
                {flashFlipped ? 'Reference Answer & Explanation' : `Question (${currentFlash.marks} marks)`}
              </div>
              <p className="text-base text-slate-900 leading-relaxed whitespace-pre-wrap">
                {flashFlipped ? currentFlash.answerKey : currentFlash.text}
              </p>
              {flashFlipped && currentFlash.explanation && (
                <p className="text-xs text-slate-600 mt-4 pt-3 border-t border-slate-100">
                  {currentFlash.explanation}
                </p>
              )}
            </div>
            <span className="text-xs text-slate-400 mt-6">Click card to {flashFlipped ? 'show question' : 'reveal answer'}</span>
          </button>
          <div className="flex justify-between">
            <button
              type="button"
              disabled={flashIdx === 0}
              onClick={() => {
                setFlashIdx((i) => Math.max(0, i - 1));
                setFlashFlipped(false);
              }}
              className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium disabled:opacity-40 cursor-pointer"
            >
              Previous card
            </button>
            <button
              type="button"
              disabled={flashIdx >= filtered.length - 1}
              onClick={() => {
                setFlashIdx((i) => Math.min(filtered.length - 1, i + 1));
                setFlashFlipped(false);
              }}
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium disabled:opacity-40 cursor-pointer"
            >
              Next card
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {filtered.map((q) => {
            const revealed = revealedIds.has(q.id);
            const subj = workspace.subjects.find((s) => s.id === q.subjectId);
            return (
              <article key={q.id} className="p-5 space-y-2.5">
                <div className="flex items-start justify-between gap-4">
                  <div className="text-xs text-slate-500 tabular-nums">
                    {subj?.code || 'Subj'} · {q.topic} · {q.marks}m · {q.difficulty} · {q.questionType.replace('_', ' ')}
                    {q.year ? ` · ${q.year}` : ''} ·{' '}
                    <span className="font-medium text-indigo-800">{PROVENANCE_LABEL[q.provenance]}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleBookmark(q.id)}
                    aria-label={q.bookmarked ? 'Remove bookmark' : 'Bookmark question'}
                    className={`shrink-0 p-1 rounded cursor-pointer ${
                      q.bookmarked ? 'text-indigo-700' : 'text-slate-300 hover:text-slate-600'
                    }`}
                  >
                    <Bookmark className="w-4 h-4" fill={q.bookmarked ? 'currentColor' : 'none'} aria-hidden="true" />
                  </button>
                </div>
                <p className="text-sm text-slate-900 leading-relaxed">{q.text}</p>
                {q.options && q.options.length > 0 && (
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs text-slate-600">
                    {q.options.map((opt, idx) => (
                      <li key={idx}>
                        {String.fromCharCode(65 + idx)}. {stripOptionPrefix(opt)}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="pt-1 flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => toggleReveal(q.id)}
                    className="text-xs font-medium text-indigo-700 hover:text-indigo-900 cursor-pointer"
                  >
                    {revealed ? 'Hide answer' : 'View answer & explanation'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onPracticeSelected([q], `Single Question Drill — ${q.topic}`)}
                    className="text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Attempt now
                  </button>
                </div>
                {revealed && (
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 space-y-1">
                    <p><strong className="text-slate-900">Answer:</strong> {q.answerKey}</p>
                    {q.explanation && <p>{q.explanation}</p>}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
