import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FolderArchive,
  GraduationCap,
  LayoutDashboard,
  Library,
  LogOut,
  MailWarning,
  Menu,
  PenTool,
  Settings,
  Shield,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  AcademicProfile,
  ActiveExamPaper,
  AppSection,
  ChapterItem,
  ExamAttemptRecord,
  MockBuildFlow,
  PrepCardWorkspaceState,
  PreparednessWeights,
  QuestionItem,
  QuestionPaperItem,
  StudyRecommendation,
  SubjectItem,
  UserPreferences,
} from './types/prepcard';
import type { LoginRolePreference, TrustedUserSession } from './types/auth';
import { ROLE_LABELS, hasPermission, validateRolePreferenceMatch } from './utils/rbac';
import {
  resendVerificationEmail,
  resolveTrustedSession,
  signInWithGoogleAccount,
  verifySessionWithServer,
} from './lib/authService';
import { createBlankWorkspace, createDemoWorkspace } from './data/demoWorkspace';
import {
  auth,
  signOutAccount,
  testFirestoreConnection,
} from './lib/firebase';
import {
  deleteCloudChapter,
  deleteCloudPaper,
  deleteCloudQuestion,
  loadCloudWorkspace,
  saveCloudAcademicProfile,
  saveCloudAttempt,
  saveCloudChapter,
  saveCloudPaper,
  saveCloudPreferences,
  saveCloudQuestion,
  saveCloudSubject,
  toggleCloudQuestionBookmark,
  updateCloudRevisedTopics,
  updateCloudStudyStreak,
} from './lib/firestoreStore';
import { calculateNextStreak } from './utils/prepcardEngine';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen, type AuthScreenNotice } from './components/AuthScreen';
import { StaffDashboardView } from './components/StaffDashboardView';
import { DashboardView } from './components/DashboardView';
import { SyllabusView } from './components/SyllabusView';
import { PaperVaultView } from './components/PaperVaultView';
import { IntelligenceView } from './components/IntelligenceView';
import { MockGeneratorView } from './components/MockGeneratorView';
import { MockExamModeModal } from './components/MockExamModeModal';
import { ExamInterfaceView } from './components/ExamInterfaceView';
import { QuestionBankView } from './components/QuestionBankView';
import { ReportsView } from './components/ReportsView';
import { DownloadsView } from './components/DownloadsView';
import { SettingsView } from './components/SettingsView';

const LOCAL_STORE_KEY = 'prepcard_workspace_v1';
const ROLE_PREF_SESSION_KEY = 'prepcard_login_pref_ui';

function readInitialLoginPreference(): LoginRolePreference {
  try {
    const val = sessionStorage.getItem(ROLE_PREF_SESSION_KEY);
    return val === 'staff' ? 'staff' : 'student';
  } catch {
    return 'student';
  }
}

function shouldAutoStartDemo(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  } catch {
    return false;
  }
}

const NAV_ITEMS: Array<{ id: AppSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'syllabus', label: 'Syllabus Setup', icon: BookOpen },
  { id: 'vault', label: 'Paper Vault', icon: FolderArchive },
  { id: 'intelligence', label: 'Intelligence', icon: BarChart3 },
  { id: 'mock-generator', label: 'Mock Builder', icon: PenTool },
  { id: 'question-bank', label: 'Question Bank', icon: Library },
  { id: 'reports', label: 'Reports', icon: FileSpreadsheet },
  { id: 'downloads', label: 'Apps & Install', icon: Download },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const SECTION_TITLES: Record<AppSection, string> = {
  dashboard: 'Dashboard',
  syllabus: 'Academic Profile & Syllabus',
  vault: 'Question Paper Vault',
  intelligence: 'Historical Question Intelligence',
  'mock-generator': 'Mock Examination Generator',
  exam: 'Examination Simulation',
  'question-bank': 'Question Bank',
  reports: 'Preparedness & Reports',
  downloads: 'Android, iOS, macOS & Linux',
  settings: 'Account & Settings',
};

function loadInitialLocalWorkspace(): PrepCardWorkspaceState {
  try {
    const raw = localStorage.getItem(LOCAL_STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PrepCardWorkspaceState;
      if (parsed && Array.isArray(parsed.subjects)) {
        return parsed;
      }
    }
  } catch {
    // Fall back to demo workspace
  }
  return createDemoWorkspace();
}

function PrepCardAppShell() {
  const [section, setSection] = useState<AppSection>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<TrustedUserSession | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // UI-only role tab preference (never used for authorization!)
  const [loginPreference, setLoginPreference] = useState<LoginRolePreference>(readInitialLoginPreference);
  const [authNotice, setAuthNotice] = useState<AuthScreenNotice | null>(null);
  const [demoModeActive, setDemoModeActive] = useState<boolean>(shouldAutoStartDemo);
  const [staffViewingStudentMode, setStaffViewingStudentMode] = useState(false);
  const explicitAuthInProgressRef = useRef(false);
  const loginPreferenceRef = useRef<LoginRolePreference>(loginPreference);

  const [workspace, setWorkspace] = useState<PrepCardWorkspaceState>(loadInitialLocalWorkspace);
  const workspaceRef = useRef<PrepCardWorkspaceState>(workspace);
  const toastTimerRef = useRef<number | null>(null);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all');
  const [selectedAttemptId, setSelectedAttemptId] = useState<string | null>(null);
  const [activeExam, setActiveExam] = useState<ActiveExamPaper | null>(null);
  const [mockModeModalOpen, setMockModeModalOpen] = useState(false);
  const [mockBuildFlow, setMockBuildFlow] = useState<MockBuildFlow>('uploaded_only');

  const canManageSyllabus = Boolean(session?.isStaff && hasPermission(session, 'syllabus.manage'));

  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, install } = usePWAInstall();

  useEffect(() => {
    workspaceRef.current = workspace;
  }, [workspace]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const notify = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  };

  const handleChangeRolePreference = (role: LoginRolePreference) => {
    setLoginPreference(role);
    loginPreferenceRef.current = role;
    try {
      sessionStorage.setItem(ROLE_PREF_SESSION_KEY, role);
    } catch {
      // Ignore sessionStorage errors
    }
  };

  const finalizeTrustedSession = useCallback(
    async (firebaseUser: User, preference: LoginRolePreference, enforceMatch: boolean) => {
      setCloudLoading(true);
      try {
        const trusted = await resolveTrustedSession(firebaseUser);
        const match = enforceMatch
          ? validateRolePreferenceMatch(preference, trusted.role, trusted.status)
          : trusted.status === 'suspended'
            ? {
                allowed: false,
                code: 'account_disabled' as const,
                message:
                  'This account has been suspended by an administrator. Contact your institution administrator to restore access.',
              }
            : { allowed: true };

        if (!match.allowed) {
          await signOutAccount();
          setUser(null);
          setSession(null);
          setDemoModeActive(false);
          setStaffViewingStudentMode(false);
          setAuthNotice({
            kind: 'error',
            code: match.code,
            message: match.message || 'Access denied for this role selection.',
          });
          return;
        }

        // Best-effort cryptographic server token check
        verifySessionWithServer(firebaseUser).catch(() => {});

        setUser(firebaseUser);
        setSession(trusted);
        setDemoModeActive(false);
        setAuthNotice(null);

        if (trusted.isStaff) {
          setStaffViewingStudentMode(preference === 'student');
          try {
            const cloudData = await loadCloudWorkspace(firebaseUser);
            setWorkspace(cloudData);
          } catch {
            // Staff dashboard functions independently of personal student workspace
          }
        } else {
          try {
            const cloudData = await loadCloudWorkspace(firebaseUser);
            setWorkspace(cloudData);
          } catch (err) {
            console.error(err);
            notify('Could not load cloud workspace; check connection or rules.');
          }
        }
      } finally {
        setCloudLoading(false);
        explicitAuthInProgressRef.current = false;
      }
    },
    []
  );

  // Startup Firestore connectivity test
  useEffect(() => {
    testFirestoreConnection();
  }, []);

  // Auth listener (single subscription; reads UI role preference from ref)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setAuthReady(true);
      if (explicitAuthInProgressRef.current) return;
      if (!nextUser) {
        setUser(null);
        setSession(null);
        setStaffViewingStudentMode(false);
        return;
      }
      await finalizeTrustedSession(nextUser, loginPreferenceRef.current, false);
    });
    return unsub;
  }, [finalizeTrustedSession]);

  // Persist local/demo workspace changes
  useEffect(() => {
    if (!user) {
      try {
        localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(workspace));
      } catch {
        // Ignore storage quota
      }
    }
  }, [workspace, user]);

  const handleNavigate = (target: AppSection) => {
    setSection(target);
    setMobileMenuOpen(false);
  };

  const handleUpdateProfile = (profile: AcademicProfile) => {
    if (!canManageSyllabus) {
      notify('Only staff or administrators can update the academic profile.');
      return;
    }
    setWorkspace((prev) => ({ ...prev, profile }));
    if (user) {
      saveCloudAcademicProfile(user.uid, profile).catch(() => notify('Failed to sync profile to cloud.'));
    }
    notify('Academic profile updated.');
  };

  const handleAddSubject = (subject: SubjectItem, initialChapters: ChapterItem[] = []) => {
    if (!canManageSyllabus) {
      notify('Only staff or administrators can create or modify subjects.');
      return;
    }
    setWorkspace((prev) => ({
      ...prev,
      subjects: [...prev.subjects, subject],
      chapters: initialChapters.length > 0 ? [...prev.chapters, ...initialChapters] : prev.chapters,
    }));
    if (user) {
      saveCloudSubject(user.uid, subject)
        .then(async () => {
          // Persist chapters sequentially after subject doc exists (required by firestore.rules)
          for (const ch of initialChapters) {
            await saveCloudChapter(user.uid, ch);
          }
        })
        .catch(() => notify('Failed to save subject to cloud.'));
    }
    notify(
      initialChapters.length > 0
        ? `Added "${subject.name}" with ${initialChapters.length} starter unit(s).`
        : `Added subject "${subject.name}".`
    );
  };

  const handleAddChapter = (chapter: ChapterItem) => {
    if (!canManageSyllabus) {
      notify('Only staff or administrators can modify syllabus units.');
      return;
    }
    setWorkspace((prev) => ({ ...prev, chapters: [...prev.chapters, chapter] }));
    if (user) {
      saveCloudChapter(user.uid, chapter).catch(() => notify('Failed to save chapter to cloud.'));
    }
  };

  const handleUpdateChapter = (chapter: ChapterItem) => {
    if (!canManageSyllabus) {
      notify('Only staff or administrators can modify syllabus units.');
      return;
    }
    setWorkspace((prev) => ({
      ...prev,
      chapters: prev.chapters.map((c) => (c.id === chapter.id ? chapter : c)),
    }));
    if (user) {
      saveCloudChapter(user.uid, chapter).catch(() => notify('Failed to update chapter in cloud.'));
    }
  };

  const handleDeleteChapter = (chapterId: string) => {
    if (!canManageSyllabus) {
      notify('Only staff or administrators can remove syllabus units.');
      return;
    }
    setWorkspace((prev) => ({
      ...prev,
      chapters: prev.chapters.filter((c) => c.id !== chapterId),
    }));
    if (user) {
      deleteCloudChapter(user.uid, chapterId).catch(() =>
        notify('Removed locally, but failed to delete unit from cloud.')
      );
    }
    notify('Removed unit from syllabus.');
  };

  const handleAddPaperWithQuestions = (paper: QuestionPaperItem, extracted: QuestionItem[]) => {
    setWorkspace((prev) => ({
      ...prev,
      papers: [paper, ...prev.papers],
      questions: [...extracted, ...prev.questions],
    }));
    if (user) {
      saveCloudPaper(user.uid, paper).catch(() =>
        notify('Paper saved locally; cloud sync failed.')
      );
      if (extracted.length > 0) {
        Promise.allSettled(extracted.map((q) => saveCloudQuestion(user.uid, q))).then((results) => {
          const failed = results.filter((r) => r.status === 'rejected').length;
          if (failed > 0) {
            notify(`${failed} of ${extracted.length} extracted question(s) failed to sync to cloud.`);
          }
        });
      }
    }
    notify(`Saved "${paper.title}" with ${extracted.length} extracted question(s).`);
  };

  const handleDeletePaper = (paperId: string) => {
    const linkedQuestionIds = workspaceRef.current.questions
      .filter((q) => q.paperId === paperId)
      .map((q) => q.id);
    setWorkspace((prev) => ({
      ...prev,
      papers: prev.papers.filter((p) => p.id !== paperId),
      questions: prev.questions.filter((q) => q.paperId !== paperId),
    }));
    if (user) {
      Promise.allSettled([
        deleteCloudPaper(user.uid, paperId),
        ...linkedQuestionIds.map((qId) => deleteCloudQuestion(user.uid, qId)),
      ]).then((results) => {
        const failed = results.filter((r) => r.status === 'rejected').length;
        if (failed > 0) {
          notify(`Removed locally, but ${failed} cloud record(s) failed to delete.`);
        }
      });
    }
    notify(`Deleted paper and ${linkedQuestionIds.length} linked question(s).`);
  };

  const handleVerifyQuestion = (questionId: string, updates: Partial<QuestionItem>) => {
    const existing = workspaceRef.current.questions.find((q) => q.id === questionId);
    const merged = existing ? { ...existing, ...updates } : null;
    setWorkspace((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => (q.id === questionId ? { ...q, ...updates } : q)),
    }));
    if (user && merged) {
      saveCloudQuestion(user.uid, merged).catch(() =>
        notify('Question updated locally; cloud sync failed.')
      );
    }
    notify('Question marked as verified.');
  };

  const handleToggleBookmark = (questionId: string) => {
    const existing = workspaceRef.current.questions.find((q) => q.id === questionId);
    const nextVal = existing ? !existing.bookmarked : true;
    setWorkspace((prev) => ({
      ...prev,
      questions: prev.questions.map((q) =>
        q.id === questionId ? { ...q, bookmarked: nextVal } : q
      ),
    }));
    if (user) {
      toggleCloudQuestionBookmark(user.uid, questionId, nextVal).catch(() =>
        notify('Bookmark updated locally; cloud sync failed.')
      );
    }
  };

  const handleStartExam = (paper: ActiveExamPaper) => {
    setActiveExam(paper);
    setSection('exam');
  };

  const handlePracticeSelected = (questions: QuestionItem[], title: string) => {
    if (questions.length === 0) return;
    const totalMarks = questions.reduce((s, q) => s + q.marks, 0);
    handleStartExam({
      id: `practice_${Date.now()}`,
      title,
      subjectId: questions[0].subjectId,
      mode: 'targeted_practice',
      totalMarks,
      durationMinutes: Math.max(10, Math.round(totalMarks * 2)),
      negativeMarking: 0,
      practiceMode: true,
      instructions: ['Targeted practice session — answer hints may be toggled on demand.'],
      questions,
      validationWarnings: [],
      startedAt: new Date().toISOString(),
    });
  };

  const handleStartQuickPractice = (rec: StudyRecommendation) => {
    const matched = workspace.questions.filter(
      (q) =>
        q.subjectId === rec.subjectId &&
        (q.topic.toLowerCase().includes(rec.topic.toLowerCase()) ||
          (rec.chapterId && q.chapterId === rec.chapterId))
    );
    const pool = matched.length > 0 ? matched : workspace.questions.filter((q) => q.subjectId === rec.subjectId);
    if (pool.length === 0) {
      setSelectedSubjectId(rec.subjectId);
      setSection('mock-generator');
      return;
    }
    handlePracticeSelected(pool.slice(0, rec.suggestedQuestionCount), `Targeted Practice — ${rec.topic}`);
  };

  const handleMarkTopicRevised = (chapterId: string | undefined, topicTitle: string) => {
    if (chapterId && canManageSyllabus) {
      const ch = workspace.chapters.find((c) => c.id === chapterId);
      if (ch) {
        const updatedTopics = ch.topics.map((t) =>
          t.title.toLowerCase() === topicTitle.toLowerCase()
            ? { ...t, completed: true, revisedAt: new Date().toISOString().slice(0, 10) }
            : t
        );
        handleUpdateChapter({ ...ch, topics: updatedTopics });
      }
    }
    const nextRevised = Array.from(new Set([...workspaceRef.current.revisedTopicIds, topicTitle]));
    setWorkspace((prev) => ({
      ...prev,
      revisedTopicIds: nextRevised,
    }));
    if (user) {
      updateCloudRevisedTopics(user.uid, nextRevised).catch(() =>
        notify('Marked revised locally; cloud sync failed.')
      );
    }
    notify(`Marked "${topicTitle}" as revised.`);
  };

  const handleExamSubmitted = (attempt: ExamAttemptRecord) => {
    const today = new Date().toISOString().slice(0, 10);
    const nextStreak = calculateNextStreak(
      workspaceRef.current.lastStudyDate,
      workspaceRef.current.streakDays,
      today
    );
    setWorkspace((prev) => ({
      ...prev,
      attempts: [attempt, ...prev.attempts],
      streakDays: nextStreak.streakDays,
      lastStudyDate: nextStreak.lastStudyDate,
    }));
    if (user) {
      saveCloudAttempt(user.uid, attempt).catch(() =>
        notify('Attempt saved locally; cloud sync failed.')
      );
      updateCloudStudyStreak(user.uid, nextStreak.streakDays, nextStreak.lastStudyDate).catch(
        () => notify('Attempt saved; streak sync failed.')
      );
    }
    setActiveExam(null);
    setSelectedAttemptId(attempt.id);
    setSection('reports');
    notify(`Exam evaluated: ${attempt.obtainedMarks}/${attempt.totalMarks} (${attempt.percentage}%).`);
  };

  const handleUpdatePreferences = (prefs: UserPreferences) => {
    setWorkspace((prev) => ({ ...prev, preferences: prefs }));
    if (user) {
      saveCloudPreferences(user.uid, prefs).catch(() =>
        notify('Preferences saved locally; cloud sync failed.')
      );
    }
  };

  const handleUpdateWeights = (weights: PreparednessWeights) => {
    handleUpdatePreferences({ ...workspace.preferences, weights });
    notify('Preparedness scoring weights updated.');
  };

  const handleSignIn = async () => {
    explicitAuthInProgressRef.current = true;
    try {
      const signedInUser = await signInWithGoogleAccount(true);
      await finalizeTrustedSession(signedInUser, loginPreference, true);
    } catch (err) {
      explicitAuthInProgressRef.current = false;
      console.error(err);
      notify('Google sign-in was cancelled or blocked.');
    }
  };

  const handleSignOut = async () => {
    await signOutAccount();
    setUser(null);
    setSession(null);
    setDemoModeActive(false);
    setStaffViewingStudentMode(false);
    setAuthNotice(null);
    setSection('dashboard');
    setWorkspace(loadInitialLocalWorkspace());
    notify('Signed out safely.');
  };

  const handleAuthenticatedFromScreen = async (preference: LoginRolePreference) => {
    const current = auth.currentUser;
    if (!current) {
      explicitAuthInProgressRef.current = false;
      return;
    }
    await finalizeTrustedSession(current, preference, true);
  };

  const handleEnterDemoWorkspace = () => {
    setWorkspace(createDemoWorkspace());
    setSelectedSubjectId('all');
    setSection('dashboard');
    setDemoModeActive(true);
  };

  const handleLoadDemo = () => {
    setWorkspace(createDemoWorkspace());
    setSelectedSubjectId('all');
    notify('Loaded labeled Demo Workspace.');
  };

  const handleImportWorkspace = (imported: PrepCardWorkspaceState) => {
    setWorkspace(imported);
    setSelectedSubjectId('all');
    setSelectedAttemptId(null);
    notify(
      user
        ? 'Imported backup into current view (does not overwrite existing cloud records).'
        : 'Workspace backup imported successfully.'
    );
  };

  const handleResetWorkspace = () => {
    setWorkspace(createBlankWorkspace());
    setSelectedSubjectId('all');
    try {
      localStorage.removeItem(LOCAL_STORE_KEY);
    } catch {
      // Ignore
    }
    notify(user ? 'Cleared local view (cloud records remain intact).' : 'Cleared local workspace.');
  };

  // Loading gate while initial Firebase auth state restores
  if (!authReady || (cloudLoading && !demoModeActive && !session)) {
    return (
      <div className="min-h-screen bg-[#F8F9FC] flex items-center justify-center text-sm text-slate-600">
        Verifying session…
      </div>
    );
  }

  // Protected Auth Gate: show split-screen AuthScreen when unauthenticated & not in demo preview
  if (!session && !demoModeActive) {
    return (
      <>
        <AuthScreen
          rolePreference={loginPreference}
          onChangeRolePreference={handleChangeRolePreference}
          externalNotice={authNotice}
          onClearExternalNotice={() => setAuthNotice(null)}
          onAuthFlowStart={() => {
            explicitAuthInProgressRef.current = true;
          }}
          onAuthFlowEnd={() => {
            explicitAuthInProgressRef.current = false;
          }}
          onAuthenticated={handleAuthenticatedFromScreen}
          onEnterDemoWorkspace={handleEnterDemoWorkspace}
        />
        {toast && (
          <div
            role="status"
            className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg"
          >
            {toast}
          </div>
        )}
      </>
    );
  }

  // Dedicated Role-Based Staff / Administrator Portal
  if (session?.isStaff && !staffViewingStudentMode) {
    return (
      <>
        <StaffDashboardView
          session={session}
          workspace={workspace}
          questionsForReview={workspace.questions}
          onVerifyQuestion={handleVerifyQuestion}
          onUpdateProfile={handleUpdateProfile}
          onAddSubject={handleAddSubject}
          onAddChapter={handleAddChapter}
          onUpdateChapter={handleUpdateChapter}
          onDeleteChapter={handleDeleteChapter}
          onOpenStudentWorkspace={() => setStaffViewingStudentMode(true)}
          onSignOut={handleSignOut}
          onNotify={notify}
        />
        {toast && (
          <div
            role="status"
            className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg"
          >
            {toast}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F9FC] text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex flex-col bg-white border-r border-slate-200 transition-all duration-150 shrink-0 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[248px]'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-100">
          <button
            type="button"
            onClick={() => handleNavigate('dashboard')}
            className="flex items-center gap-2.5 overflow-hidden cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-indigo-900 text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" aria-hidden="true" />
            </div>
            {!sidebarCollapsed && (
              <span className="font-semibold text-base tracking-tight text-slate-900 whitespace-nowrap">
                PrepCard
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand navigation sidebar' : 'Collapse navigation sidebar'}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            const navLabel =
              item.id === 'syllabus' && !canManageSyllabus ? 'Syllabus' : item.label;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-indigo-50 text-indigo-950'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                {!sidebarCollapsed && <span>{navLabel}</span>}
              </button>
            );
          })}
        </nav>

        {!sidebarCollapsed && (
          <div className="p-4 border-t border-slate-100 text-xs text-slate-500 space-y-2">
            <div>
              <div className="font-medium text-slate-800 truncate">
                {session ? session.displayName : 'Demo Workspace'}
              </div>
              <div className="truncate text-slate-500">
                {session ? ROLE_LABELS[session.role] : 'Sample data labeled'}
              </div>
            </div>
            {session ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                Sign out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setDemoModeActive(false)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 text-xs font-medium text-indigo-800 hover:bg-indigo-50 cursor-pointer"
              >
                Sign in
              </button>
            )}
          </div>
        )}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col border-r border-slate-200 z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-900 text-white flex items-center justify-center">
                  <GraduationCap className="w-5 h-5" aria-hidden="true" />
                </div>
                <span className="font-semibold text-base text-slate-900">PrepCard</span>
              </div>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav aria-label="Mobile navigation" className="p-3 space-y-1 flex-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                const navLabel =
                  item.id === 'syllabus' && !canManageSyllabus ? 'Syllabus' : item.label;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium cursor-pointer ${
                      active ? 'bg-indigo-50 text-indigo-950' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{navLabel}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden p-2 -ml-2 text-slate-600 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm sm:text-base font-semibold text-slate-900 truncate whitespace-nowrap">
              {SECTION_TITLES[section]}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {session?.isStaff && staffViewingStudentMode && (
              <button
                type="button"
                onClick={() => setStaffViewingStudentMode(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-300 bg-indigo-50 text-xs font-medium text-indigo-900 hover:bg-indigo-100 whitespace-nowrap cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                Staff Portal
              </button>
            )}
            {isInstallable && !isInstalled && (
              <button
                type="button"
                onClick={install}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Install App
              </button>
            )}
            <button
              type="button"
              onClick={() => setMockModeModalOpen(true)}
              className="px-3.5 py-2 rounded-lg bg-indigo-900 text-white text-xs font-medium hover:bg-indigo-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              New mock exam
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1280px] w-full mx-auto">
          {!isOnline && (
            <div className="mb-4 flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 px-4 py-2 text-xs text-amber-900">
              <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Offline mode — cached views and exam drafts remain available locally.</span>
            </div>
          )}

          {session && !session.emailVerified && section !== 'exam' && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900">
              <span className="inline-flex items-center gap-2">
                <MailWarning className="w-4 h-4 shrink-0 text-amber-700" aria-hidden="true" />
                <span>
                  Your email address <strong>{session.email}</strong> is not verified yet. Verify it
                  to unlock full cloud sync.
                </span>
              </span>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await resendVerificationEmail(user);
                    notify('Verification email sent. Check your inbox.');
                  } catch {
                    notify('Could not resend verification email right now.');
                  }
                }}
                className="font-semibold underline underline-offset-2 whitespace-nowrap cursor-pointer"
              >
                Resend verification link
              </button>
            </div>
          )}

          {workspace.isDemoMode && !session && section !== 'exam' && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 border-b border-slate-200 pb-3">
              <span>
                Viewing clearly labeled <strong>Demo Workspace</strong> data. Sign in to sync your
                real syllabus &amp; past papers privately.
              </span>
              <button
                type="button"
                onClick={() => setDemoModeActive(false)}
                className="font-medium text-indigo-700 hover:text-indigo-900 whitespace-nowrap cursor-pointer"
              >
                Go to Sign in →
              </button>
            </div>
          )}

          {cloudLoading ? (
            <div className="py-20 text-center text-sm text-slate-500">Loading workspace…</div>
          ) : (
            <>
              {section === 'dashboard' && (
                <DashboardView
                  workspace={workspace}
                  selectedSubjectId={selectedSubjectId}
                  canManageSyllabus={canManageSyllabus}
                  onSelectSubject={setSelectedSubjectId}
                  onNavigate={handleNavigate}
                  onRequestNewMockExam={() => setMockModeModalOpen(true)}
                  onOpenReport={(id) => {
                    setSelectedAttemptId(id);
                    setSection('reports');
                  }}
                  onStartQuickPractice={handleStartQuickPractice}
                  onMarkTopicRevised={handleMarkTopicRevised}
                />
              )}

              {section === 'syllabus' && (
                <SyllabusView
                  workspace={workspace}
                  canManageSyllabus={canManageSyllabus}
                  onUpdateProfile={handleUpdateProfile}
                  onAddSubject={handleAddSubject}
                  onAddChapter={handleAddChapter}
                  onUpdateChapter={handleUpdateChapter}
                  onDeleteChapter={handleDeleteChapter}
                />
              )}

              {section === 'vault' && (
                <PaperVaultView
                  workspace={workspace}
                  onAddPaperWithQuestions={handleAddPaperWithQuestions}
                  onVerifyQuestion={handleVerifyQuestion}
                  onDeletePaper={handleDeletePaper}
                />
              )}

              {section === 'intelligence' && <IntelligenceView workspace={workspace} />}

              {section === 'mock-generator' && (
                <MockGeneratorView
                  workspace={workspace}
                  initialSubjectId={selectedSubjectId === 'all' ? undefined : selectedSubjectId}
                  buildFlow={mockBuildFlow}
                  onOpenModePrompt={() => setMockModeModalOpen(true)}
                  onNavigate={handleNavigate}
                  onStartExam={handleStartExam}
                />
              )}

              {section === 'exam' && activeExam && (
                <ExamInterfaceView
                  paper={activeExam}
                  aiModel={workspace.preferences.aiModel}
                  onCancelExam={() => {
                    setActiveExam(null);
                    setSection('mock-generator');
                  }}
                  onSubmitted={handleExamSubmitted}
                />
              )}

              {section === 'question-bank' && (
                <QuestionBankView
                  workspace={workspace}
                  onToggleBookmark={handleToggleBookmark}
                  onPracticeSelected={handlePracticeSelected}
                />
              )}

              {section === 'reports' && (
                <ReportsView
                  workspace={workspace}
                  selectedAttemptId={selectedAttemptId}
                  onSelectAttempt={setSelectedAttemptId}
                  onUpdateWeights={handleUpdateWeights}
                />
              )}

              {section === 'downloads' && <DownloadsView />}

              {section === 'settings' && (
                <SettingsView
                  user={user}
                  workspace={workspace}
                  onSignIn={handleSignIn}
                  onSignOut={handleSignOut}
                  onUpdatePreferences={handleUpdatePreferences}
                  onLoadDemoWorkspace={handleLoadDemo}
                  onImportWorkspace={handleImportWorkspace}
                  onResetWorkspace={handleResetWorkspace}
                />
              )}
            </>
          )}
        </main>
      </div>

      <MockExamModeModal
        open={mockModeModalOpen}
        onClose={() => setMockModeModalOpen(false)}
        totalUploadedQuestions={workspace.questions.length}
        onSelectFlow={(flow) => {
          setMockBuildFlow(flow);
          setMockModeModalOpen(false);
          handleNavigate('mock-generator');
        }}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PrepCardAppShell />
    </ErrorBoundary>
  );
}
