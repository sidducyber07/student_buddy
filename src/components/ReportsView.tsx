import React, { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import type {
  PrepCardWorkspaceState,
  PreparednessWeights,
} from '../types/prepcard';
import { calculatePreparedness } from '../utils/prepcardEngine';

interface ReportsViewProps {
  workspace: PrepCardWorkspaceState;
  selectedAttemptId: string | null;
  onSelectAttempt: (id: string) => void;
  onUpdateWeights: (weights: PreparednessWeights) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  workspace,
  selectedAttemptId,
  onSelectAttempt,
  onUpdateWeights,
}) => {
  const [weightsDraft, setWeightsDraft] = useState<PreparednessWeights>(workspace.preferences.weights);

  const preparedness = useMemo(
    () => calculatePreparedness(workspace.chapters, workspace.attempts, workspace.preferences.weights),
    [workspace.chapters, workspace.attempts, workspace.preferences.weights]
  );

  const attempts = useMemo(
    () => workspace.attempts.slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [workspace.attempts]
  );

  const activeAttempt = attempts.find((a) => a.id === selectedAttemptId) || attempts[0] || null;
  const weightSum =
    weightsDraft.syllabus +
    weightsDraft.assessment +
    weightsDraft.coverage +
    weightsDraft.consistency +
    weightsDraft.timeManagement;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Preparedness & performance reports</h2>
          <p className="text-sm text-slate-500 mt-1">
            Evidence-backed readiness scoring with transparent question-level grading and printable PDF export.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
        >
          <Printer className="w-4 h-4" aria-hidden="true" />
          Export printable PDF
        </button>
      </div>

      {/* Preparedness Framework Summary */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500 mb-1">Overall preparedness framework</p>
            {preparedness.hasSufficientData && preparedness.score !== null ? (
              <h3 className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
                {preparedness.score}% · <span className="font-sans text-lg">{preparedness.category}</span>
              </h3>
            ) : (
              <h3 className="text-lg font-semibold text-slate-900">{preparedness.message}</h3>
            )}
            <p className="text-xs text-slate-600 mt-1 max-w-2xl">{preparedness.rationale}</p>
          </div>
          <div className="text-right shrink-0">
            <div className="text-xs text-slate-500">Confidence level</div>
            <div className="text-sm font-semibold text-indigo-900">{preparedness.confidenceLevel}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-3 border-t border-slate-100">
          {[
            { label: 'Syllabus mastery', val: preparedness.components.syllabusMastery, w: workspace.preferences.weights.syllabus },
            { label: 'Assessment score', val: preparedness.components.assessmentPerformance, w: workspace.preferences.weights.assessment },
            { label: 'Topic coverage', val: preparedness.components.topicCoverage, w: workspace.preferences.weights.coverage },
            { label: 'Consistency', val: preparedness.components.consistency, w: workspace.preferences.weights.consistency },
            { label: 'Time management', val: preparedness.components.timeManagement, w: workspace.preferences.weights.timeManagement },
          ].map((c) => (
            <div key={c.label}>
              <div className="text-xs text-slate-500 truncate">{c.label}</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">{c.val}%</div>
              <div className="text-[11px] text-slate-400 tabular-nums">Weight: {c.w}%</div>
            </div>
          ))}
        </div>

        {/* Configurable Weights */}
        <details className="no-print pt-2">
          <summary className="text-xs font-medium text-indigo-700 hover:text-indigo-900 cursor-pointer">
            Customize preparedness weights
          </summary>
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
            {(
              [
                ['syllabus', 'Syllabus %'],
                ['assessment', 'Assessment %'],
                ['coverage', 'Coverage %'],
                ['consistency', 'Consistency %'],
                ['timeManagement', 'Time %'],
              ] as Array<[keyof PreparednessWeights, string]>
            ).map(([key, label]) => (
              <label key={key} className="block">
                <span className="text-xs text-slate-600">{label}</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={weightsDraft[key]}
                  onChange={(e) => setWeightsDraft({ ...weightsDraft, [key]: Math.max(0, Number(e.target.value)) })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono tabular-nums"
                />
              </label>
            ))}
          </div>
          <div className="flex items-center justify-between mt-3">
            <span className="text-xs text-slate-500 tabular-nums">
              Total: {weightSum}% (normalized automatically during calculation)
            </span>
            <button
              type="button"
              onClick={() => onUpdateWeights(weightsDraft)}
              className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
            >
              Apply weights
            </button>
          </div>
        </details>
      </section>

      {/* Attempt History + Report Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
          <div className="px-4 py-3 border-b border-slate-100 text-sm font-semibold text-slate-900">
            Assessment history ({attempts.length})
          </div>
          {attempts.length === 0 ? (
            <p className="p-6 text-xs text-slate-500 text-center">No mock attempts completed yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {attempts.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => onSelectAttempt(a.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    activeAttempt?.id === a.id ? 'bg-indigo-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900 truncate">{a.title}</span>
                    <span className="text-sm font-mono font-semibold tabular-nums text-indigo-900 shrink-0">
                      {a.percentage}%
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1 tabular-nums">
                    {a.obtainedMarks}/{a.totalMarks} marks · {new Date(a.createdAt).toLocaleDateString()}
                  </div>
                </button>
              ))}
            </div>
          )}
        </aside>

        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          {!activeAttempt ? (
            <p className="text-sm text-slate-500 text-center py-12">
              Complete a mock examination to inspect a detailed question-by-question evaluation report.
            </p>
          ) : (
            <>
              <div className="pb-4 border-b border-slate-100 flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-500 mb-1">
                    {activeAttempt.mode.replace('_', ' ')} · {new Date(activeAttempt.createdAt).toLocaleString()}
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900">{activeAttempt.title}</h3>
                </div>
                <div className="text-right tabular-nums">
                  <div className="text-2xl font-semibold font-mono text-slate-900">
                    {activeAttempt.obtainedMarks}/{activeAttempt.totalMarks}
                  </div>
                  <div className="text-xs text-slate-500">
                    {activeAttempt.percentage}% · {Math.round(activeAttempt.timeSpentSeconds / 60)} min spent
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center text-xs tabular-nums">
                <div className="bg-slate-50 rounded-lg p-3">
                  <div className="text-slate-500">Correct / strong</div>
                  <div className="text-lg font-mono font-semibold text-emerald-700 mt-0.5">{activeAttempt.correctCount}</div>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <div className="text-slate-500">Needs review</div>
                  <div className="text-lg font-mono font-semibold text-rose-700 mt-0.5">{activeAttempt.incorrectCount}</div>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <div className="text-slate-500">Unanswered</div>
                  <div className="text-lg font-mono font-semibold text-slate-700 mt-0.5">{activeAttempt.unansweredCount}</div>
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {activeAttempt.evaluations.map((ev, idx) => (
                  <div key={ev.id} className="py-4 first:pt-2 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500">
                        Q{idx + 1} · {ev.topic} ·{' '}
                        <span className="font-medium text-slate-700">
                          {ev.gradingSource === 'ai_estimated'
                            ? 'AI-estimated (verify manually for high stakes)'
                            : ev.gradingSource === 'deterministic'
                              ? 'Deterministic key check'
                              : 'Unanswered'}
                        </span>
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        {ev.obtainedMarks}/{ev.maxMarks}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-900">{ev.questionText}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3">
                        <div className="font-medium text-slate-700 mb-1">Your answer</div>
                        <p className="text-slate-600 whitespace-pre-wrap">{ev.studentAnswer || '—'}</p>
                      </div>
                      <div className="rounded-lg bg-indigo-50/50 border border-indigo-100 p-3">
                        <div className="font-medium text-indigo-950 mb-1">Reference answer</div>
                        <p className="text-slate-700 whitespace-pre-wrap">{ev.referenceAnswer || '—'}</p>
                      </div>
                    </div>
                    <p className="text-xs text-slate-600">
                      <strong className="text-slate-800">Evaluation note:</strong> {ev.reason}
                    </p>
                    {ev.missingConcepts.length > 0 && (
                      <p className="text-xs text-amber-800">
                        <strong>Missing concepts:</strong> {ev.missingConcepts.join(', ')}
                      </p>
                    )}
                    {ev.suggestions.length > 0 && (
                      <p className="text-xs text-indigo-900">
                        <strong>Next step:</strong> {ev.suggestions.join(' ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
