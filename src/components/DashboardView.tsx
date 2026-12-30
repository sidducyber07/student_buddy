import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Calendar, FileCheck2, Flame, Target, TrendingUp } from 'lucide-react';
import type {
  AppSection,
  PrepCardWorkspaceState,
  StudyRecommendation,
} from '../types/prepcard';
import {
  calculatePreparedness,
  generateStudyRecommendations,
} from '../utils/prepcardEngine';

interface DashboardViewProps {
  workspace: PrepCardWorkspaceState;
  selectedSubjectId: string;
  canManageSyllabus?: boolean;
  onSelectSubject: (id: string) => void;
  onNavigate: (section: AppSection) => void;
  onRequestNewMockExam?: () => void;
  onOpenReport: (attemptId: string) => void;
  onStartQuickPractice: (rec: StudyRecommendation) => void;
  onMarkTopicRevised: (chapterId: string | undefined, topicTitle: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  workspace,
  selectedSubjectId,
  canManageSyllabus = true,
  onSelectSubject,
  onNavigate,
  onRequestNewMockExam,
  onOpenReport,
  onStartQuickPractice,
  onMarkTopicRevised,
}) => {
  const triggerNewMockExam = () => {
    if (onRequestNewMockExam) onRequestNewMockExam();
    else onNavigate('mock-generator');
  };
  const scopeId = selectedSubjectId === 'all' ? undefined : selectedSubjectId;

  const preparedness = useMemo(
    () => calculatePreparedness(workspace.chapters, workspace.attempts, workspace.preferences.weights, scopeId),
    [workspace.chapters, workspace.attempts, workspace.preferences.weights, scopeId]
  );

  const recommendations = useMemo(
    () => generateStudyRecommendations(workspace.chapters, workspace.attempts, workspace.revisedTopicIds),
    [workspace.chapters, workspace.attempts, workspace.revisedTopicIds]
  );

  const subjectReadiness = useMemo(() => {
    return workspace.subjects.map((s) => {
      const subChapters = workspace.chapters.filter((c) => c.subjectId === s.id);
      const topics = subChapters.flatMap((c) => c.topics);
      const done = topics.filter((t) => t.completed).length;
      const syllabusPct = topics.length ? Math.round((done / topics.length) * 100) : 0;
      const subAttempts = workspace.attempts.filter((a) => a.subjectId === s.id && a.status === 'evaluated');
      const avgPct = subAttempts.length
        ? Math.round(subAttempts.reduce((acc, a) => acc + Math.max(0, a.percentage), 0) / subAttempts.length)
        : 0;
      return {
        id: s.id,
        name: s.name.length > 22 ? s.name.slice(0, 22) + '…' : s.name,
        fullName: s.name,
        code: s.code,
        syllabusPct,
        avgPct,
        attempts: subAttempts.length,
        examDate: s.examDate,
      };
    });
  }, [workspace.subjects, workspace.chapters, workspace.attempts]);

  const trendData = useMemo(() => {
    const filtered = (scopeId ? workspace.attempts.filter((a) => a.subjectId === scopeId) : workspace.attempts)
      .filter((a) => a.status === 'evaluated')
      .slice()
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    return filtered.map((a, idx) => ({
      name: `#${idx + 1}`,
      title: a.title,
      score: Math.max(0, Number(a.percentage.toFixed(1))),
      date: new Date(a.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    }));
  }, [workspace.attempts, scopeId]);

  const topicStats = useMemo(() => {
    const map = new Map<string, { topic: string; obtained: number; max: number; count: number }>();
    const list = scopeId ? workspace.attempts.filter((a) => a.subjectId === scopeId) : workspace.attempts;
    for (const att of list.filter((a) => a.status === 'evaluated')) {
      for (const ev of att.evaluations) {
        const key = ev.topic.toLowerCase();
        if (!map.has(key)) map.set(key, { topic: ev.topic, obtained: 0, max: 0, count: 0 });
        const item = map.get(key)!;
        item.obtained += Math.max(0, ev.obtainedMarks);
        item.max += Math.max(0, ev.maxMarks);
        item.count += 1;
      }
    }
    const ranked = Array.from(map.values())
      .map((x) => ({
        ...x,
        pct: x.max > 0 ? Math.round((x.obtained / x.max) * 100) : 0,
      }))
      .sort((a, b) => b.pct - a.pct);
    return {
      strongest: ranked.filter((r) => r.pct >= 70).slice(0, 4),
      weakest: ranked.slice().reverse().filter((r) => r.pct < 75).slice(0, 4),
    };
  }, [workspace.attempts, scopeId]);

  const upcomingExams = useMemo(() => {
    const today = Date.now();
    return workspace.subjects
      .filter((s) => s.examDate)
      .map((s) => {
        const diffDays = Math.ceil((new Date(s.examDate).getTime() - today) / 86_400_000);
        return { ...s, diffDays };
      })
      .sort((a, b) => a.diffDays - b.diffDays)
      .slice(0, 3);
  }, [workspace.subjects]);

  const recentAttempts = useMemo(
    () =>
      (scopeId ? workspace.attempts.filter((a) => a.subjectId === scopeId) : workspace.attempts)
        .slice()
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 5),
    [workspace.attempts, scopeId]
  );

  if (workspace.subjects.length === 0) {
    return (
      <div className="space-y-6">
        <div className="grid lg:grid-cols-12 gap-6 items-stretch bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="lg:col-span-7 p-8 md:p-10 flex flex-col justify-center">
            <p className="text-xs font-medium text-indigo-700 mb-2">Getting Started</p>
            <h2 className="text-2xl md:text-3xl font-semibold text-slate-900 tracking-tight mb-3">
              Configure your academic hierarchy to start measuring exam readiness
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed max-w-xl mb-6">
              PrepCard adapts to any university, board, course, or certification. Add your first subject and syllabus units, then upload previous papers or generate a validated mock examination.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('syllabus')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-900 text-white text-sm font-medium hover:bg-indigo-800 transition-colors cursor-pointer"
              >
                {canManageSyllabus ? 'Set up syllabus' : 'View syllabus'}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('vault')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 text-slate-800 text-sm font-medium hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Upload past papers
              </button>
            </div>
          </div>
          <div className="lg:col-span-5 relative min-h-[240px] bg-slate-100">
            <img
              src="/src/assets/images/prepcard_study_hero_1798022100715.jpg"
              alt="Sunlit university study desk with organized examination papers and indigo notebook"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover lg:absolute lg:inset-0"
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header row with subject scope filter */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 mb-1">
            {workspace.profile.institution || 'Academic Workspace'} · {workspace.profile.academicLevel || 'Current Term'}
          </p>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Preparedness overview
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => onSelectSubject('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              selectedSubjectId === 'all'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All subjects
          </button>
          {workspace.subjects.map((subj) => (
            <button
              key={subj.id}
              type="button"
              onClick={() => onSelectSubject(subj.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                selectedSubjectId === subj.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {subj.code || subj.name}
            </button>
          ))}
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-indigo-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Preparedness score</span>
            <Target className="w-4 h-4 text-indigo-700" aria-hidden="true" />
          </div>
          {preparedness.hasSufficientData && preparedness.score !== null ? (
            <>
              <div className="text-3xl font-semibold text-slate-900 font-mono tabular-nums">
                {preparedness.score}%
              </div>
              <p className="text-xs text-slate-600 mt-1.5">
                {preparedness.category} · {preparedness.confidenceLevel} confidence
              </p>
            </>
          ) : (
            <>
              <div className="text-lg font-semibold text-slate-900">Insufficient data</div>
              <p className="text-xs text-slate-500 mt-1.5">
                Need {Math.max(0, 2 - preparedness.metrics.assessmentsCompleted)} more evaluated test(s)
              </p>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-indigo-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Average mock score</span>
            <TrendingUp className="w-4 h-4 text-indigo-700" aria-hidden="true" />
          </div>
          <div className="text-3xl font-semibold text-slate-900 font-mono tabular-nums">
            {preparedness.metrics.assessmentsCompleted > 0
              ? `${preparedness.metrics.averageScorePercent}%`
              : '—'}
          </div>
          <p className="text-xs text-slate-600 mt-1.5 tabular-nums">
            Across {preparedness.metrics.assessmentsCompleted} mock exam(s) · {preparedness.metrics.questionsAttempted} answered
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('syllabus')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-indigo-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Syllabus completion</span>
            <FileCheck2 className="w-4 h-4 text-indigo-700" aria-hidden="true" />
          </div>
          <div className="text-3xl font-semibold text-slate-900 font-mono tabular-nums">
            {preparedness.metrics.syllabusCompletionPercent}%
          </div>
          <p className="text-xs text-slate-600 mt-1.5 tabular-nums">
            Topic coverage tested: {preparedness.metrics.topicCoveragePercent}%
          </p>
        </button>

        <button
          type="button"
          onClick={triggerNewMockExam}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-indigo-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Study streak</span>
            <Flame className="w-4 h-4 text-amber-600" aria-hidden="true" />
          </div>
          <div className="flex items-baseline gap-1.5 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
            <span>{workspace.streakDays}</span>
            <span className="font-sans text-sm font-normal text-slate-500">days</span>
          </div>
          <p className="text-xs text-slate-600 mt-1.5 tabular-nums">
            Goal: {workspace.preferences.dailyGoalQuestions} questions/day
          </p>
        </button>
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Progress over time</h3>
              <p className="text-xs text-slate-500">Evaluated mock examination percentage trajectory</p>
            </div>
            <button
              type="button"
              onClick={triggerNewMockExam}
              className="text-xs font-medium text-indigo-700 hover:text-indigo-900 whitespace-nowrap cursor-pointer"
            >
              New mock exam →
            </button>
          </div>
          {trendData.length >= 2 ? (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4338CA" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#4338CA" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(val: unknown) => [`${val}%`, 'Score']}
                    contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                  />
                  <Area type="monotone" dataKey="score" stroke="#3730A3" strokeWidth={2} fill="url(#scoreFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[240px] flex flex-col items-center justify-center text-center px-6 bg-slate-50 rounded-lg border border-dashed border-slate-200">
              <p className="text-sm font-medium text-slate-800 mb-1">Not enough evaluated attempts yet</p>
              <p className="text-xs text-slate-500 max-w-xs mb-4">
                Complete at least two mock exams to plot score progression and measure consistency.
              </p>
              <button
                type="button"
                onClick={triggerNewMockExam}
                className="px-4 py-2 rounded-lg bg-indigo-900 text-white text-xs font-medium hover:bg-indigo-800 cursor-pointer"
              >
                Start a mock exam
              </button>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Subject readiness</h3>
              <p className="text-xs text-slate-500">Syllabus progress vs average mock score</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('syllabus')}
              className="text-xs font-medium text-indigo-700 hover:text-indigo-900 whitespace-nowrap cursor-pointer"
            >
              {canManageSyllabus ? 'Manage →' : 'View →'}
            </button>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={subjectReadiness} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="code" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Bar dataKey="syllabusPct" name="Syllabus %" fill="#C7D2FE" radius={[4, 4, 0, 0]} />
                <Bar dataKey="avgPct" name="Mock Avg %" fill="#3730A3" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Recommendations + Upcoming Exams */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Recommended next actions</h3>
              <p className="text-xs text-slate-500">Generated directly from evaluated performance and pending syllabus topics</p>
            </div>
          </div>
          {recommendations.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              All evaluated topics are above 70% and your syllabus chapters are complete. Generate a full hybrid mock exam to stay sharp.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recommendations.map((rec) => (
                <div key={rec.id} className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                      <span className={rec.priority === 'high' ? 'text-rose-700 font-medium' : 'text-amber-700 font-medium'}>
                        {rec.priority === 'high' ? 'High priority' : rec.priority === 'medium' ? 'Medium priority' : 'Next unit'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{rec.topic}</span>
                      {rec.averageScorePercent !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{rec.averageScorePercent}% scored</span>
                        </>
                      )}
                    </div>
                    <h4 className="text-sm font-semibold text-slate-900">{rec.title}</h4>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{rec.reason}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onMarkTopicRevised(rec.chapterId, rec.topic)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      Mark revised
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartQuickPractice(rec)}
                      className="px-3 py-1.5 rounded-lg bg-indigo-900 text-white text-xs font-medium hover:bg-indigo-800 whitespace-nowrap cursor-pointer"
                    >
                      Practice {rec.suggestedQuestionCount}Q
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-4 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-slate-900">Upcoming exams</h3>
              <Calendar className="w-4 h-4 text-slate-400" aria-hidden="true" />
            </div>
            {upcomingExams.length === 0 ? (
              <p className="text-xs text-slate-500">Add target exam dates inside Syllabus Setup.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {upcomingExams.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => {
                      onSelectSubject(ex.id);
                      triggerNewMockExam();
                    }}
                    className="w-full text-left py-3 first:pt-0 last:pb-0 flex items-center justify-between hover:text-indigo-800 transition-colors cursor-pointer"
                  >
                    <div>
                      <div className="text-sm font-medium text-slate-900">{ex.name}</div>
                      <div className="text-xs text-slate-500">{ex.code} · {ex.examDate}</div>
                    </div>
                    <span className="text-xs font-mono font-medium tabular-nums text-indigo-800 shrink-0">
                      {ex.diffDays > 0 ? `${ex.diffDays}d` : ex.diffDays === 0 ? 'Today' : 'Past'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="text-base font-semibold text-slate-900 mb-3">Strongest & weakest topics</h3>
            <div className="space-y-4">
              <div>
                <div className="text-xs font-medium text-slate-500 mb-2">Strongest</div>
                {topicStats.strongest.length === 0 ? (
                  <p className="text-xs text-slate-400">No topics above 70% yet.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {topicStats.strongest.map((t) => (
                      <li key={t.topic} className="flex items-center justify-between text-xs">
                        <span className="text-slate-700 truncate pr-2">{t.topic}</span>
                        <span className="font-mono tabular-nums text-emerald-700 font-medium">{t.pct}%</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="pt-3 border-t border-slate-100">
                <div className="text-xs font-medium text-slate-500 mb-2">Needs revision</div>
                {topicStats.weakest.length === 0 ? (
                  <p className="text-xs text-slate-400">No weak topics identified yet.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {topicStats.weakest.map((t) => (
                      <li key={t.topic} className="flex items-center justify-between text-xs">
                        <span className="text-slate-700 truncate pr-2">{t.topic}</span>
                        <span className="font-mono tabular-nums text-rose-700 font-medium">{t.pct}%</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Recently attempted tests */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">Recently attempted tests</h3>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="text-xs font-medium text-indigo-700 hover:text-indigo-900 whitespace-nowrap cursor-pointer"
          >
            All reports →
          </button>
        </div>
        {recentAttempts.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">No attempts recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 text-left">
                <tr>
                  <th className="px-6 py-3 font-medium">Assessment</th>
                  <th className="px-4 py-3 font-medium">Mode</th>
                  <th className="px-4 py-3 font-medium text-right">Marks</th>
                  <th className="px-4 py-3 font-medium text-right">Score</th>
                  <th className="px-6 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentAttempts.map((att) => (
                  <tr key={att.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-6 py-3.5 font-medium text-slate-900">{att.title}</td>
                    <td className="px-4 py-3.5 text-slate-600 capitalize">{att.mode.replace('_', ' ')}</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700">
                      {att.obtainedMarks}/{att.totalMarks}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums font-medium text-slate-900">
                      {att.percentage}%
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenReport(att.id)}
                        className="text-xs font-medium text-indigo-700 hover:text-indigo-900 whitespace-nowrap cursor-pointer"
                      >
                        View report
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
