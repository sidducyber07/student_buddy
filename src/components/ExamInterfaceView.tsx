import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Clock,
  Flag,
  Loader2,
  Send,
} from 'lucide-react';
import type {
  ActiveExamPaper,
  DraftAnswerEntry,
  ExamAttemptRecord,
  QuestionEvaluation,
} from '../types/prepcard';
import {
  aggregateAttemptTotals,
  getQuestionPaletteStatus,
  gradeObjectiveQuestion,
  isObjectiveQuestionType,
} from '../utils/prepcardEngine';
import { getApiHeaders } from '../lib/authHeaders';

interface ExamInterfaceViewProps {
  paper: ActiveExamPaper;
  aiModel: string;
  onCancelExam: () => void;
  onSubmitted: (attempt: ExamAttemptRecord) => void;
}

const STORAGE_KEY_PREFIX = 'prepcard_exam_draft_';

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const ExamInterfaceView: React.FC<ExamInterfaceViewProps> = ({
  paper,
  aiModel,
  onCancelExam,
  onSubmitted,
}) => {
  const storageKey = `${STORAGE_KEY_PREFIX}${paper.id}`;

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, DraftAnswerEntry>>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.answers) return parsed.answers;
      }
    } catch {
      // Ignore storage error
    }
    const init: Record<string, DraftAnswerEntry> = {};
    if (paper.questions[0]) {
      init[paper.questions[0].id] = { value: '', visited: true, markedForReview: false };
    }
    return init;
  });

  const [secondsLeft, setSecondsLeft] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed?.secondsLeft === 'number' && parsed.secondsLeft > 0) {
          return parsed.secondsLeft;
        }
      }
    } catch {
      // Ignore
    }
    return paper.durationMinutes * 60;
  });

  const [showConfirmSubmit, setShowConfirmSubmit] = useState(false);
  const [showPracticeHint, setShowPracticeHint] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);

  const currentQuestion = paper.questions[currentIndex];
  const currentEntry: DraftAnswerEntry = answers[currentQuestion?.id] || {
    value: '',
    visited: true,
    markedForReview: false,
  };

  // Persist draft automatically for recovery after refresh
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ answers, secondsLeft }));
    } catch {
      // Ignore quota
    }
  }, [answers, secondsLeft, storageKey]);

  // Countdown timer
  useEffect(() => {
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const paletteCounts = useMemo(() => {
    const counts = { answered: 0, marked: 0, unanswered: 0, notVisited: 0, totalAnswered: 0 };
    for (const q of paper.questions) {
      const st = getQuestionPaletteStatus(answers[q.id]);
      if (st === 'answered' || st === 'answered_and_marked') counts.totalAnswered += 1;
      if (st === 'answered') counts.answered += 1;
      else if (st === 'marked_for_review' || st === 'answered_and_marked') counts.marked += 1;
      else if (st === 'visited_unanswered') counts.unanswered += 1;
      else counts.notVisited += 1;
    }
    return counts;
  }, [paper.questions, answers]);

  const goToIndex = (idx: number) => {
    const safeIdx = Math.max(0, Math.min(paper.questions.length - 1, idx));
    const q = paper.questions[safeIdx];
    setCurrentIndex(safeIdx);
    setShowPracticeHint(false);
    setAnswers((prev) => ({
      ...prev,
      [q.id]: {
        value: prev[q.id]?.value || '',
        visited: true,
        markedForReview: prev[q.id]?.markedForReview || false,
        savedAt: prev[q.id]?.savedAt,
      },
    }));
  };

  const setAnswerValue = (val: string) => {
    if (!currentQuestion) return;
    setAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: {
        value: val,
        visited: true,
        markedForReview: prev[currentQuestion.id]?.markedForReview || false,
        savedAt: new Date().toISOString(),
      },
    }));
  };

  const toggleMarkReview = () => {
    if (!currentQuestion) return;
    setAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: {
        value: prev[currentQuestion.id]?.value || '',
        visited: true,
        markedForReview: !prev[currentQuestion.id]?.markedForReview,
        savedAt: new Date().toISOString(),
      },
    }));
  };

  const clearAnswer = () => setAnswerValue('');

  const handleFinalizeSubmit = async () => {
    setSubmitting(true);
    setEvalError(null);
    const timeSpentSeconds = Math.max(1, paper.durationMinutes * 60 - secondsLeft);

    try {
      const objectiveEvals: QuestionEvaluation[] = [];
      const descriptiveQueue: Array<{
        questionId: string;
        questionText: string;
        topic: string;
        maxMarks: number;
        referenceAnswer: string;
        evaluationCriteria?: string;
        studentAnswer: string;
      }> = [];
      const descriptiveMeta = new Map<string, (typeof paper.questions)[number]>();

      for (const q of paper.questions) {
        const studentAns = (answers[q.id]?.value || '').trim();
        if (isObjectiveQuestionType(q.questionType)) {
          objectiveEvals.push(gradeObjectiveQuestion(q, studentAns, paper.negativeMarking));
        } else if (!studentAns) {
          objectiveEvals.push({
            id: `eval_${q.id}`,
            questionId: q.id,
            questionText: q.text,
            chapterId: q.chapterId,
            topic: q.topic,
            questionType: q.questionType,
            difficulty: q.difficulty,
            studentAnswer: '',
            referenceAnswer: q.answerKey,
            maxMarks: q.marks,
            obtainedMarks: 0,
            isCorrect: false,
            reason: 'Unanswered descriptive response — 0 marks awarded.',
            missingConcepts: [],
            suggestions: [`Review ${q.topic} and draft structured answers covering core definitions and steps.`],
            gradingSource: 'unanswered',
          });
        } else {
          descriptiveMeta.set(q.id, q);
          descriptiveQueue.push({
            questionId: q.id,
            questionText: q.text,
            topic: q.topic,
            maxMarks: q.marks,
            referenceAnswer: q.answerKey,
            evaluationCriteria: q.evaluationCriteria,
            studentAnswer: studentAns,
          });
        }
      }

      let aiEvals: QuestionEvaluation[] = [];
      if (descriptiveQueue.length > 0) {
        const headers = await getApiHeaders();
        const resp = await fetch('/api/ai/evaluate', {
          method: 'POST',
          headers,
          body: JSON.stringify({ items: descriptiveQueue, model: aiModel }),
        });
        const data = await resp.json();
        if (resp.ok && data.ok && Array.isArray(data.result?.evaluations)) {
          aiEvals = data.result.evaluations.map(
            (ev: {
              questionId: string;
              obtainedMarks: number;
              reason: string;
              missingConcepts: string[];
              suggestions: string[];
            }) => {
              const q = descriptiveMeta.get(ev.questionId)!;
              const cappedMarks = Math.max(0, Math.min(q.marks, Number(ev.obtainedMarks || 0)));
              return {
                id: `eval_${q.id}`,
                questionId: q.id,
                questionText: q.text,
                chapterId: q.chapterId,
                topic: q.topic,
                questionType: q.questionType,
                difficulty: q.difficulty,
                studentAnswer: answers[q.id]?.value || '',
                referenceAnswer: q.answerKey,
                maxMarks: q.marks,
                obtainedMarks: Number(cappedMarks.toFixed(2)),
                isCorrect: cappedMarks >= q.marks * 0.6,
                reason: ev.reason,
                missingConcepts: ev.missingConcepts || [],
                suggestions: ev.suggestions || [],
                gradingSource: 'ai_estimated',
              } as QuestionEvaluation;
            }
          );
        } else {
          // Transparent pending manual review when AI grading is unavailable (never fake AI grading)
          setEvalError(
            data.error ||
              'Server AI evaluation is unavailable for descriptive items; they were recorded with 0 pending manual review.'
          );
          aiEvals = descriptiveQueue.map((item) => {
            const q = descriptiveMeta.get(item.questionId)!;
            return {
              id: `eval_${q.id}`,
              questionId: q.id,
              questionText: q.text,
              chapterId: q.chapterId,
              topic: q.topic,
              questionType: q.questionType,
              difficulty: q.difficulty,
              studentAnswer: item.studentAnswer,
              referenceAnswer: q.answerKey,
              maxMarks: q.marks,
              obtainedMarks: 0,
              isCorrect: false,
              reason: `AI evaluation unavailable (${data.error || 'network/key error'}). Flagged for manual comparison against reference answer.`,
              missingConcepts: [],
              suggestions: ['Compare your response directly with the reference answer below.'],
              gradingSource: 'ai_estimated',
            };
          });
        }
      }

      const combined = [...objectiveEvals, ...aiEvals];
      // Keep original paper order
      const ordered = paper.questions
        .map((q) => combined.find((e) => e.questionId === q.id))
        .filter((e): e is QuestionEvaluation => Boolean(e));

      const totals = aggregateAttemptTotals(ordered, paper.totalMarks);
      const attempt: ExamAttemptRecord = {
        id: `att_${Date.now()}`,
        subjectId: paper.subjectId,
        title: paper.title,
        mode: paper.mode,
        status: 'evaluated',
        totalMarks: paper.totalMarks,
        obtainedMarks: totals.obtainedMarks,
        percentage: totals.percentage,
        durationMinutes: paper.durationMinutes,
        timeSpentSeconds,
        negativeMarking: paper.negativeMarking,
        questionCount: paper.questions.length,
        correctCount: totals.correctCount,
        incorrectCount: totals.incorrectCount,
        unansweredCount: totals.unansweredCount,
        createdAt: new Date().toISOString(),
        evaluations: ordered,
      };

      try {
        localStorage.removeItem(storageKey);
      } catch {
        // Ignore
      }
      setShowConfirmSubmit(false);
      onSubmitted(attempt);
    } finally {
      setSubmitting(false);
    }
  };

  if (!currentQuestion) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <p className="text-sm text-slate-600 mb-4">This exam paper has no questions.</p>
        <button onClick={onCancelExam} className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm">
          Return
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Exam Bar */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-xs text-slate-500">
            {paper.mode.replace('_', ' ')} · {paper.totalMarks} marks
            {paper.negativeMarking > 0 ? ` · -${paper.negativeMarking} negative` : ''}
          </div>
          <h2 className="text-base font-semibold text-slate-900 truncate">{paper.title}</h2>
        </div>
        <div className="flex items-center gap-4 shrink-0">
          <div
            className={`inline-flex items-center gap-2 font-mono tabular-nums text-sm font-semibold px-3 py-1.5 rounded-lg border ${
              secondsLeft < 180
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-slate-50 border-slate-200 text-slate-900'
            }`}
          >
            <Clock className="w-4 h-4" aria-hidden="true" />
            {formatClock(secondsLeft)}
          </div>
          <button
            type="button"
            onClick={() => setShowConfirmSubmit(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-900 text-white text-xs font-medium hover:bg-indigo-800 cursor-pointer whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            Submit exam
          </button>
        </div>
      </div>

      {evalError && (
        <div className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{evalError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Question Area */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div className="text-xs text-slate-600 tabular-nums">
              <span className="font-semibold text-slate-900">
                Question {currentIndex + 1} of {paper.questions.length}
              </span>
              {currentQuestion.section ? ` · ${currentQuestion.section}` : ''}
              {` · ${currentQuestion.topic}`}
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-700">
              {currentQuestion.marks} mark(s) · {currentQuestion.questionType.replace('_', ' ')}
            </div>
          </div>

          <p className="text-base text-slate-900 leading-relaxed whitespace-pre-wrap">
            {currentQuestion.text}
          </p>

          {/* Answer Input */}
          {currentQuestion.questionType === 'mcq' || currentQuestion.questionType === 'true_false' ? (
            <div className="space-y-2.5">
              {(currentQuestion.options || (currentQuestion.questionType === 'true_false' ? ['True', 'False'] : [])).map(
                (opt, oi) => {
                  const cleanOpt = opt.replace(/^\s*(?:\(?[A-Ha-h][).:\]]|\d+[).:\]])\s+/, '').trim();
                  const selected = currentEntry.value === cleanOpt || currentEntry.value === opt;
                  return (
                    <button
                      key={oi}
                      type="button"
                      onClick={() => setAnswerValue(cleanOpt)}
                      className={`w-full text-left px-4 py-3 rounded-lg border text-sm transition-colors flex items-center gap-3 cursor-pointer ${
                        selected
                          ? 'bg-indigo-50 border-indigo-700 text-indigo-950 font-medium'
                          : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <span className="w-6 h-6 rounded-full border flex items-center justify-center text-xs font-mono shrink-0 border-current/30">
                        {String.fromCharCode(65 + oi)}
                      </span>
                      <span>{cleanOpt}</span>
                    </button>
                  );
                }
              )}
            </div>
          ) : currentQuestion.questionType === 'fill_blank' || currentQuestion.questionType === 'numerical' ? (
            <label className="block">
              <span className="text-xs font-medium text-slate-600">
                Your answer {currentQuestion.questionType === 'numerical' ? '(include value, units, and optional steps)' : ''}
              </span>
              <textarea
                rows={currentQuestion.questionType === 'numerical' ? 4 : 2}
                value={currentEntry.value}
                onChange={(e) => setAnswerValue(e.target.value)}
                placeholder="Type your answer here…"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:border-indigo-700 focus:outline-none"
              />
            </label>
          ) : (
            <label className="block">
              <span className="text-xs font-medium text-slate-600">Structured response</span>
              <textarea
                rows={8}
                value={currentEntry.value}
                onChange={(e) => setAnswerValue(e.target.value)}
                placeholder="Write your complete answer with definitions, formulas, and reasoning…"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm leading-relaxed focus:border-indigo-700 focus:outline-none"
              />
            </label>
          )}

          {paper.practiceMode && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowPracticeHint((v) => !v)}
                className="text-xs font-medium text-indigo-700 hover:text-indigo-900 cursor-pointer"
              >
                {showPracticeHint ? 'Hide practice hint' : 'Reveal answer key (Practice mode)'}
              </button>
              {showPracticeHint && (
                <div className="mt-2 rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 space-y-1">
                  <p><strong>Reference answer:</strong> {currentQuestion.answerKey}</p>
                  {currentQuestion.explanation && <p>{currentQuestion.explanation}</p>}
                </div>
              )}
            </div>
          )}

          {/* Footer Controls */}
          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleMarkReview}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                  currentEntry.markedForReview
                    ? 'bg-amber-50 border-amber-400 text-amber-900'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                {currentEntry.markedForReview ? 'Marked for review' : 'Mark for review'}
              </button>
              <button
                type="button"
                onClick={clearAnswer}
                className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Clear
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => goToIndex(currentIndex - 1)}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                Previous
              </button>
              <button
                type="button"
                disabled={currentIndex >= paper.questions.length - 1}
                onClick={() => goToIndex(currentIndex + 1)}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                Next
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>

        {/* Question Palette */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Question palette</h3>
            <span className="text-[11px] text-slate-500">Auto-saved locally</span>
          </div>
          <div className="grid grid-cols-5 gap-2">
            {paper.questions.map((q, idx) => {
              const st = getQuestionPaletteStatus(answers[q.id]);
              const isCurrent = idx === currentIndex;
              let tone = 'bg-slate-100 text-slate-600 border-slate-200';
              if (st === 'answered') tone = 'bg-emerald-600 text-white border-emerald-600';
              else if (st === 'answered_and_marked') tone = 'bg-indigo-700 text-white border-indigo-700 ring-2 ring-amber-400';
              else if (st === 'marked_for_review') tone = 'bg-amber-400 text-slate-900 border-amber-500';
              else if (st === 'visited_unanswered') tone = 'bg-rose-50 text-rose-800 border-rose-300';
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => goToIndex(idx)}
                  aria-label={`Go to question ${idx + 1} (${st.replace(/_/g, ' ')})`}
                  className={`h-10 rounded-lg border text-xs font-mono font-semibold tabular-nums cursor-pointer ${tone} ${
                    isCurrent ? 'ring-2 ring-offset-1 ring-indigo-900' : ''
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
          <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs text-slate-600 tabular-nums">
            <div>Answered: <strong className="text-slate-900">{paletteCounts.totalAnswered}</strong></div>
            <div>Marked: <strong className="text-slate-900">{paletteCounts.marked}</strong></div>
            <div>Unanswered: <strong className="text-slate-900">{paletteCounts.unanswered}</strong></div>
            <div>Not visited: <strong className="text-slate-900">{paletteCounts.notVisited}</strong></div>
          </div>
          <button
            type="button"
            onClick={onCancelExam}
            className="w-full py-2 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            Exit simulation
          </button>
        </aside>
      </div>

      {/* Confirmation Modal */}
      {showConfirmSubmit && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="text-lg font-semibold text-slate-900">Submit examination?</h3>
            <p className="text-sm text-slate-600 tabular-nums">
              You have answered <strong>{paletteCounts.totalAnswered}</strong> of <strong>{paper.questions.length}</strong> questions. Objective questions are graded deterministically; descriptive answers are evaluated via Gemini AI with transparent criteria.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowConfirmSubmit(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Continue exam
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleFinalizeSubmit}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-indigo-900 text-white text-sm font-medium hover:bg-indigo-800 disabled:opacity-60 cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {submitting ? 'Evaluating…' : 'Confirm & evaluate'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
