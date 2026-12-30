import React, { useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { CheckCircle2, Download, Loader2, LogIn, LogOut, RefreshCw, Upload } from 'lucide-react';
import type { AIModelId, PrepCardWorkspaceState, UserPreferences } from '../types/prepcard';
import { validateWorkspaceImport } from '../utils/prepcardEngine';
import { getApiHeaders } from '../lib/authHeaders';

interface SettingsViewProps {
  user: User | null;
  workspace: PrepCardWorkspaceState;
  onSignIn: () => void;
  onSignOut: () => void;
  onUpdatePreferences: (prefs: UserPreferences) => void;
  onLoadDemoWorkspace: () => void;
  onImportWorkspace: (workspace: PrepCardWorkspaceState) => void;
  onResetWorkspace: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  workspace,
  onSignIn,
  onSignOut,
  onUpdatePreferences,
  onLoadDemoWorkspace,
  onImportWorkspace,
  onResetWorkspace,
}) => {
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [importResult, setImportResult] = useState<{ ok: boolean; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleTestAI = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const headers = await getApiHeaders();
      const resp = await fetch('/api/ai/test', {
        method: 'POST',
        headers,
        body: JSON.stringify({ model: workspace.preferences.aiModel }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        setTestResult({ ok: false, text: data.error || 'Connection test failed.' });
      } else {
        setTestResult({ ok: true, text: `${data.message} (${data.latencyMs} ms)` });
      }
    } catch (err) {
      setTestResult({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to contact server endpoint.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(workspace, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `prepcard-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportResult(null);
    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText);
      const result = validateWorkspaceImport(parsed);
      if (!result.ok) {
        setImportResult({ ok: false, text: result.error });
        return;
      }
      onImportWorkspace(result.workspace);
      setImportResult({
        ok: true,
        text: `Imported ${result.workspace.subjects.length} subject(s), ${result.workspace.questions.length} question(s), and ${result.workspace.attempts.length} attempt(s).`,
      });
    } catch {
      setImportResult({ ok: false, text: 'Could not read file as valid JSON backup.' });
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Account & settings</h2>
        <p className="text-sm text-slate-500 mt-1">
          Manage your Firebase cloud sync, server-side Gemini model selection, study goals, and workspace data.
        </p>
      </div>

      {/* Account */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <img
            src={user?.photoURL || '/src/assets/images/student_avatar_default_1798022099708.jpg'}
            alt={user?.displayName || 'PrepCard student avatar'}
            referrerPolicy="no-referrer"
            className="w-12 h-12 rounded-full object-cover border border-slate-200"
          />
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              {user ? user.displayName || 'Authenticated Student' : 'Local / Demo Session'}
            </h3>
            <p className="text-xs text-slate-500">
              {user
                ? `${user.email} · Synced privately with Cloud Firestore`
                : 'Sign in with Google to save your syllabus, papers, and mock reports securely to Cloud Firestore.'}
            </p>
          </div>
        </div>
        {user ? (
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Sign out
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-900 text-white text-xs font-medium hover:bg-indigo-800 cursor-pointer whitespace-nowrap"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            Sign in with Google
          </button>
        )}
      </section>

      {/* AI Model Configuration (server-managed environment key, no client key UI) */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">AI processing model</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            All Gemini requests run server-side through the platform environment configuration. Choose the default model for paper extraction, mock generation, and descriptive grading.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Default server model</span>
            <select
              value={workspace.preferences.aiModel}
              onChange={(e) =>
                onUpdatePreferences({
                  ...workspace.preferences,
                  aiModel: e.target.value as AIModelId,
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-700 focus:outline-none"
            >
              <option value="gemini-helium">gemini-helium (Recommended balanced)</option>
              <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Fast & lightweight)</option>
            </select>
          </label>
          <button
            type="button"
            disabled={testing}
            onClick={handleTestAI}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            Run live connection test
          </button>
        </div>
        {testResult && (
          <div
            className={`text-xs rounded-lg px-3 py-2 border flex items-center gap-2 ${
              testResult.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {testResult.ok && <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />}
            <span>{testResult.text}</span>
          </div>
        )}
      </section>

      {/* Study Goals */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h3 className="text-base font-semibold text-slate-900">Study targets</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Daily question goal</span>
            <input
              type="number"
              min={1}
              max={200}
              value={workspace.preferences.dailyGoalQuestions}
              onChange={(e) =>
                onUpdatePreferences({
                  ...workspace.preferences,
                  dailyGoalQuestions: Math.max(1, Number(e.target.value)),
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Target exam score (%)</span>
            <input
              type="number"
              min={30}
              max={100}
              value={workspace.preferences.targetScorePercent}
              onChange={(e) =>
                onUpdatePreferences({
                  ...workspace.preferences,
                  targetScorePercent: Math.max(30, Math.min(100, Number(e.target.value))),
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
            />
          </label>
        </div>
      </section>

      {/* Data Management */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Workspace data</h3>
          {user && (
            <p className="text-xs text-slate-500 mt-0.5">
              Import and Clear actions only update your current view and do not delete or overwrite existing Cloud Firestore records.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportJSON}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export workspace JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Import workspace JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
            aria-label="Import workspace JSON backup"
          />
          <button
            type="button"
            onClick={onLoadDemoWorkspace}
            className="px-4 py-2 rounded-lg border border-indigo-200 bg-indigo-50 text-xs font-medium text-indigo-900 hover:bg-indigo-100 cursor-pointer"
          >
            Load Demo Workspace
          </button>
          <button
            type="button"
            onClick={onResetWorkspace}
            className="px-4 py-2 rounded-lg border border-rose-200 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
          >
            {user ? 'Clear local view' : 'Clear local workspace'}
          </button>
        </div>
        {importResult && (
          <div
            className={`text-xs rounded-lg px-3 py-2 border flex items-center gap-2 ${
              importResult.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {importResult.ok && <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />}
            <span>{importResult.text}</span>
          </div>
        )}
      </section>
    </div>
  );
};
