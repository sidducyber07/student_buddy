import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Info } from 'lucide-react';
import type { PrepCardWorkspaceState } from '../types/prepcard';
import { analyzeTopicFrequency } from '../utils/prepcardEngine';

interface IntelligenceViewProps {
  workspace: PrepCardWorkspaceState;
}

const CHART_COLORS = ['#312E81', '#4338CA', '#6366F1', '#818CF8', '#A5B4FC', '#C7D2FE'];

export const IntelligenceView: React.FC<IntelligenceViewProps> = ({ workspace }) => {
  const [subjectFilter, setSubjectFilter] = useState<string>('all');

  const scopedQuestions = useMemo(() => {
    return subjectFilter === 'all'
      ? workspace.questions
      : workspace.questions.filter((q) => q.subjectId === subjectFilter);
  }, [workspace.questions, subjectFilter]);

  const frequency = useMemo(() => analyzeTopicFrequency(scopedQuestions), [scopedQuestions]);

  const formatTypeLabel = (raw: string): string => {
    const map: Record<string, string> = {
      mcq: 'MCQ',
      multi_select: 'Multi-select',
      true_false: 'True / False',
      fill_blank: 'Fill in blank',
      match: 'Match following',
      short_answer: 'Short answer',
      long_answer: 'Long answer',
      numerical: 'Numerical',
      case_based: 'Case-based',
      application: 'Application',
      coding: 'Coding',
    };
    return map[raw] || raw.replace(/_/g, ' ');
  };

  const marksByType = useMemo(() => {
    const map = new Map<string, number>();
    for (const q of scopedQuestions) {
      const key = formatTypeLabel(q.questionType);
      map.set(key, (map.get(key) || 0) + q.marks);
    }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value: Number(value.toFixed(1)) }));
  }, [scopedQuestions]);

  const allYears = useMemo(
    () =>
      Array.from(new Set(scopedQuestions.map((q) => q.year).filter((y): y is number => typeof y === 'number'))).sort(
        (a, b) => a - b
      ),
    [scopedQuestions]
  );

  const difficultyBreakdown = useMemo(() => {
    const counts = { easy: 0, medium: 0, hard: 0 };
    scopedQuestions.forEach((q) => {
      counts[q.difficulty] += 1;
    });
    return [
      { level: 'Easy', count: counts.easy },
      { level: 'Medium', count: counts.medium },
      { level: 'Hard', count: counts.hard },
    ];
  }, [scopedQuestions]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Historical question intelligence</h2>
          <p className="text-sm text-slate-500 mt-1">
            Topic recurrence, marks allocation, and format trends derived strictly from your paper repository.
          </p>
        </div>
        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          aria-label="Filter intelligence by subject"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
        >
          <option value="all">All subjects</option>
          {workspace.subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {/* Explicit epistemic disclaimer required by brief */}
      <div className="flex items-start gap-3 bg-indigo-50/70 border border-indigo-100 rounded-xl px-4 py-3 text-xs text-indigo-950">
        <Info className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" aria-hidden="true" />
        <p className="leading-relaxed">
          Historical recurrence shows how often topics appeared in past papers stored in your vault. It does <strong>not</strong> represent a guarantee or future probability that any specific question will appear on an upcoming exam.
        </p>
      </div>

      {scopedQuestions.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
          Upload and process question papers in the Paper Vault to unlock historical frequency charts.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="text-base font-semibold text-slate-900 mb-1">Topic frequency (total marks)</h3>
              <p className="text-xs text-slate-500 mb-4">Cumulative marks across indexed papers</p>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={frequency.slice(0, 7).map((f) => ({
                      topic: f.topic.length > 24 ? f.topic.slice(0, 23) + '…' : f.topic,
                      marks: f.totalMarks,
                      appearances: f.appearances,
                    }))}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis
                      type="category"
                      dataKey="topic"
                      width={175}
                      tick={{ fontSize: 11, fill: '#334155' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }} />
                    <Bar dataKey="marks" name="Total marks" fill="#3730A3" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
              <h3 className="text-base font-semibold text-slate-900 mb-1">Marks by question format</h3>
              <p className="text-xs text-slate-500 mb-4">Weightage across objective and descriptive types</p>
              <div className="h-[210px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={marksByType}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={80}
                      paddingAngle={2}
                    >
                      {marksByType.map((entry, idx) => (
                        <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val: unknown) => [`${val} marks`, 'Weight']} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 mt-2 text-xs">
                {marksByType.map((m, idx) => (
                  <div key={m.name} className="flex items-center justify-between text-slate-600">
                    <span className="truncate pr-2 flex items-center gap-1.5">
                      <span
                        className="inline-block w-2 h-2 rounded-xs shrink-0"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      {m.name}
                    </span>
                    <span className="font-mono tabular-nums text-slate-900">{m.value}m</span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100">
                <h3 className="text-base font-semibold text-slate-900">Year-wise topic recurrence matrix</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500 text-left">
                    <tr>
                      <th className="px-6 py-3 font-medium">Topic</th>
                      <th className="px-3 py-3 font-medium text-right">Count</th>
                      <th className="px-3 py-3 font-medium text-right">Marks</th>
                      {allYears.map((y) => (
                        <th key={y} className="px-3 py-3 font-medium text-center font-mono tabular-nums">
                          {y}
                        </th>
                      ))}
                      <th className="px-4 py-3 font-medium">Avg difficulty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {frequency.map((row) => (
                      <tr key={row.topic}>
                        <td className="px-6 py-3 font-medium text-slate-900">{row.topic}</td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700">{row.appearances}</td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700">{row.totalMarks}</td>
                        {allYears.map((y) => (
                          <td key={y} className="px-3 py-3 text-center font-mono">
                            {row.years.includes(y) ? (
                              <span className="text-indigo-800 font-semibold">Yes</span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                        ))}
                        <td className="px-4 py-3 capitalize text-slate-600">{row.averageDifficulty}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="text-base font-semibold text-slate-900 mb-1">Difficulty distribution</h3>
              <p className="text-xs text-slate-500 mb-4">Question count across difficulty tiers</p>
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={difficultyBreakdown} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="level" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#4F46E5" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
};
