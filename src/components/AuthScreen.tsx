import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Eye,
  EyeOff,
  FileSearch,
  GraduationCap,
  Loader2,
  MailCheck,
  Shield,
  Sparkles,
} from 'lucide-react';
import type {
  AuthErrorCode,
  AuthScreenMode,
  LoginRolePreference,
} from '../types/auth';
import { sanitizeRegistrationInput } from '../utils/rbac';
import {
  mapFirebaseAuthError,
  registerStudentAccount,
  resendVerificationEmail,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogleAccount,
} from '../lib/authService';
import heroStudyImg from '../assets/images/prepcard_study_hero_1798022100715.jpg';

export interface AuthScreenNotice {
  kind: 'error' | 'warning' | 'success' | 'info';
  code?: AuthErrorCode;
  message: string;
  showResendVerification?: boolean;
}

interface AuthScreenProps {
  rolePreference: LoginRolePreference;
  onChangeRolePreference: (role: LoginRolePreference) => void;
  externalNotice: AuthScreenNotice | null;
  onClearExternalNotice: () => void;
  onAuthFlowStart: () => void;
  onAuthFlowEnd: () => void;
  onAuthenticated: (preference: LoginRolePreference) => Promise<void>;
  onEnterDemoWorkspace: () => void;
}

const ROLE_META: Record<
  LoginRolePreference,
  { label: string; shortLabel: string; description: string; buttonLabel: string }
> = {
  student: {
    label: 'Student',
    shortLabel: 'Student',
    description:
      'Access your syllabus, question papers, AI mock tests, performance reports, and personalized study recommendations.',
    buttonLabel: 'Sign in as Student',
  },
  staff: {
    label: 'Staff / Administrator',
    shortLabel: 'Staff / Admin',
    description:
      'Manage students, examination papers, question banks, syllabus data, AI-generated assessments, and platform operations.',
    buttonLabel: 'Sign in as Staff',
  },
};

export const AuthScreen: React.FC<AuthScreenProps> = ({
  rolePreference,
  onChangeRolePreference,
  externalNotice,
  onClearExternalNotice,
  onAuthFlowStart,
  onAuthFlowEnd,
  onAuthenticated,
  onEnterDemoWorkspace,
}) => {
  const [mode, setMode] = useState<AuthScreenMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // Registration fields (Student only)
  const [fullName, setFullName] = useState('');
  const [institution, setInstitution] = useState('');
  const [course, setCourse] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [localNotice, setLocalNotice] = useState<AuthScreenNotice | null>(null);

  const activeNotice = localNotice || externalNotice;

  const resetNotice = () => {
    setLocalNotice(null);
    onClearExternalNotice();
  };

  const handleRoleSwitch = (nextRole: LoginRolePreference) => {
    onChangeRolePreference(nextRole);
    resetNotice();
    if (nextRole === 'staff' && mode === 'register') {
      setMode('login');
    }
  };

  const handleSwitchMode = (nextMode: AuthScreenMode) => {
    setMode(nextMode);
    resetNotice();
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetNotice();
    if (!email.trim() || !password) {
      setLocalNotice({
        kind: 'error',
        code: 'invalid_credentials',
        message: 'Enter both your email address and password to continue.',
      });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setLocalNotice({
        kind: 'error',
        code: 'invalid_email',
        message: 'Please enter a valid email address (for example, name@example.com).',
      });
      return;
    }

    setSubmitting(true);
    onAuthFlowStart();
    try {
      await signInWithEmail(email, password, rememberMe);
      await onAuthenticated(rolePreference);
    } catch (err) {
      onAuthFlowEnd();
      const mapped = mapFirebaseAuthError(err);
      setLocalNotice({
        kind: 'error',
        code: mapped.code,
        message: mapped.message,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    resetNotice();
    setSubmitting(true);
    onAuthFlowStart();
    try {
      await signInWithGoogleAccount(rememberMe);
      await onAuthenticated(rolePreference);
    } catch (err) {
      onAuthFlowEnd();
      const mapped = mapFirebaseAuthError(err);
      setLocalNotice({
        kind: 'error',
        code: mapped.code,
        message: mapped.message,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetNotice();

    const validation = sanitizeRegistrationInput({
      fullName,
      email,
      password,
      confirmPassword,
      institution,
      course,
      acceptedTerms,
    });
    if (!validation.valid) {
      setLocalNotice({
        kind: 'error',
        message: validation.error || 'Please review your registration details.',
      });
      return;
    }

    setSubmitting(true);
    onAuthFlowStart();
    try {
      await registerStudentAccount({
        fullName,
        email,
        password,
        institution,
        course,
      });
      setLocalNotice(null);
      await onAuthenticated('student');
    } catch (err) {
      onAuthFlowEnd();
      const mapped = mapFirebaseAuthError(err);
      setLocalNotice({
        kind: 'error',
        code: mapped.code,
        message: mapped.message,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetNotice();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setLocalNotice({
        kind: 'error',
        message: 'Enter a valid email address so we can send a reset link.',
      });
      return;
    }
    setSubmitting(true);
    try {
      await sendPasswordReset(email);
      setLocalNotice({
        kind: 'success',
        message: `If an account exists for ${email.trim()}, a password reset link has been sent to that inbox.`,
      });
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      setLocalNotice({
        kind: 'error',
        code: mapped.code,
        message: mapped.message,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    setResending(true);
    try {
      await resendVerificationEmail();
      setLocalNotice({
        kind: 'success',
        message: 'Verification email resent. Check your inbox and spam folder.',
      });
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      setLocalNotice({
        kind: 'error',
        code: mapped.code,
        message: mapped.message,
      });
    } finally {
      setResending(false);
    }
  };

  const roleMeta = ROLE_META[rolePreference];

  return (
    <div className="min-h-screen bg-[#F8F9FC] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Section — Branding & Visuals (below form on mobile, split-screen left on desktop) */}
      <aside className="relative order-2 lg:order-1 lg:col-span-5 bg-indigo-950 text-white flex flex-col justify-between p-8 sm:p-10 lg:p-12 overflow-hidden">
        <img
          src={heroStudyImg}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover opacity-20"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-indigo-950/95 via-indigo-950/88 to-violet-950/92"
        />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
            <GraduationCap className="w-6 h-6 text-white" aria-hidden="true" />
          </div>
          <div>
            <div className="text-xl font-semibold tracking-tight leading-none">PrepCard</div>
            <div className="text-xs text-indigo-200 mt-1">Exam Intelligence Platform</div>
          </div>
        </div>

        <div className="relative z-10 py-10 lg:py-0 space-y-6">
          <div className="space-y-3">
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight leading-tight text-white">
              Prepare Smarter. Perform Better.
            </h1>
            <p className="text-sm sm:text-base text-indigo-100/90 leading-relaxed max-w-md">
              Your intelligent examination preparation platform. Analyze past papers, practice
              smarter, and understand your exam readiness.
            </p>
          </div>

          <ul className="space-y-4 pt-2 max-w-md">
            <li className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0 mt-0.5">
                <Sparkles className="w-4 h-4 text-indigo-200" aria-hidden="true" />
              </div>
              <div>
                <div className="text-sm font-medium text-white">AI-powered mock tests</div>
                <p className="text-xs text-indigo-200/85 mt-0.5 leading-relaxed">
                  Section-balanced examinations generated from your syllabus and past papers.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0 mt-0.5">
                <FileSearch className="w-4 h-4 text-indigo-200" aria-hidden="true" />
              </div>
              <div>
                <div className="text-sm font-medium text-white">
                  Historical question paper intelligence
                </div>
                <p className="text-xs text-indigo-200/85 mt-0.5 leading-relaxed">
                  Extract PDFs and scanned papers to uncover repeated topics and mark weightage.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0 mt-0.5">
                <BarChart3 className="w-4 h-4 text-indigo-200" aria-hidden="true" />
              </div>
              <div>
                <div className="text-sm font-medium text-white">
                  Personalized preparedness analysis
                </div>
                <p className="text-xs text-indigo-200/85 mt-0.5 leading-relaxed">
                  Evidence-backed readiness scores tied directly to syllabus coverage and attempts.
                </p>
              </div>
            </li>
          </ul>
        </div>

        <div className="relative z-10 text-xs text-indigo-200/75 pt-6 border-t border-white/10">
          Role-verified access for Students, Academic Staff, and Administrators.
        </div>
      </aside>

      {/* Right Section — Authentication Panel (first above fold on mobile) */}
      <main className="order-1 lg:order-2 lg:col-span-7 flex flex-col justify-center items-center px-5 py-8 sm:px-8 lg:py-10">
        <div className="w-full max-w-[468px]">
          {/* Compact Mobile Brand Header */}
          <div className="flex lg:hidden items-center justify-center gap-2.5 mb-6">
            <div className="w-9 h-9 rounded-xl bg-indigo-900 text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <div className="text-lg font-semibold tracking-tight text-slate-900 leading-none">
                PrepCard
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Prepare Smarter. Perform Better.</div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8 space-y-6">
            {/* Heading */}
            <div className="space-y-1.5">
              {mode !== 'login' && (
                <button
                  type="button"
                  onClick={() => handleSwitchMode('login')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 hover:text-indigo-900 mb-2 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  Back to sign in
                </button>
              )}
              <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                {mode === 'login' && 'Welcome back'}
                {mode === 'register' && 'Create student account'}
                {mode === 'reset' && 'Reset your password'}
              </h2>
              <p className="text-sm text-slate-600">
                {mode === 'login' && 'Select your role and sign in to continue to PrepCard.'}
                {mode === 'register' &&
                  'Register with your email to save syllabi, past papers, and mock exams.'}
                {mode === 'reset' &&
                  'Enter your registered email address to receive a password reset link.'}
              </p>
            </div>

            {/* Role Selector (always visible on Login) */}
            {mode === 'login' && (
              <div className="space-y-2.5">
                <div
                  role="tablist"
                  aria-label="Select sign-in role"
                  className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                >
                  {(['student', 'staff'] as LoginRolePreference[]).map((r) => {
                    const selected = rolePreference === r;
                    const Icon = r === 'student' ? GraduationCap : Shield;
                    return (
                      <button
                        key={r}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        aria-label={ROLE_META[r].label}
                        onClick={() => handleRoleSwitch(r)}
                        className={`text-left px-3.5 py-3 min-h-[58px] flex items-center rounded-xl border transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                          selected
                            ? 'border-indigo-700 bg-indigo-50/70 ring-1 ring-indigo-700/20'
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                              selected
                                ? 'bg-indigo-900 text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            <Icon className="w-4 h-4" aria-hidden="true" />
                          </div>
                          <span
                            className={`text-sm font-semibold whitespace-nowrap ${
                              selected ? 'text-indigo-950' : 'text-slate-800'
                            }`}
                          >
                            {ROLE_META[r].shortLabel}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-slate-600 leading-relaxed px-0.5">
                  {roleMeta.description}
                </p>
              </div>
            )}

            {/* Status / Error Banner */}
            {activeNotice && (
              <div
                role="alert"
                className={`rounded-xl border px-3.5 py-3 text-xs leading-relaxed flex items-start gap-2.5 ${
                  activeNotice.kind === 'error'
                    ? 'bg-rose-50 border-rose-200 text-rose-900'
                    : activeNotice.kind === 'warning'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : activeNotice.kind === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-indigo-50 border-indigo-200 text-indigo-900'
                }`}
              >
                {activeNotice.kind === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" aria-hidden="true" />
                ) : activeNotice.kind === 'info' ? (
                  <MailCheck className="w-4 h-4 shrink-0 mt-0.5 text-indigo-700" aria-hidden="true" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div className="space-y-2 flex-1">
                  <p>{activeNotice.message}</p>
                  {activeNotice.code === 'provider_disabled' && (
                    <ol className="list-decimal list-inside space-y-0.5 text-[11px] opacity-90 pt-0.5">
                      <li>Open Firebase Console for this project.</li>
                      <li>Go to Authentication → Sign-in method.</li>
                      <li>Select Email/Password, enable it, and click Save.</li>
                    </ol>
                  )}
                  {activeNotice.showResendVerification && (
                    <button
                      type="button"
                      disabled={resending}
                      onClick={handleResendVerification}
                      className="font-semibold underline underline-offset-2 cursor-pointer disabled:opacity-60"
                    >
                      {resending ? 'Sending…' : 'Resend verification email'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* LOGIN FORM */}
            {mode === 'login' && (
              <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
                <div className="space-y-1.5">
                  <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700">
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={
                      rolePreference === 'staff' ? 'staff@institution.edu' : 'student@university.edu'
                    }
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="auth-password"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => handleSwitchMode('reset')}
                      className="text-xs font-medium text-indigo-700 hover:text-indigo-900 cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-800 focus:ring-indigo-600"
                  />
                  Remember me on this device
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 rounded-xl bg-indigo-900 text-white text-sm font-medium hover:bg-indigo-800 disabled:opacity-60 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  <span>{roleMeta.buttonLabel}</span>
                </button>

                <div className="relative py-1">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-slate-200" />
                  </div>
                  <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
                    <span className="bg-white px-2.5 text-slate-400 font-medium">or</span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleGoogleLogin}
                  className="w-full py-2.5 px-4 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-medium hover:bg-slate-50 disabled:opacity-60 transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </button>

                {rolePreference === 'student' ? (
                  <p className="text-center text-xs text-slate-600 pt-1">
                    New to PrepCard?{' '}
                    <button
                      type="button"
                      onClick={() => handleSwitchMode('register')}
                      className="font-semibold text-indigo-800 hover:text-indigo-950 cursor-pointer"
                    >
                      Create a student account
                    </button>
                  </p>
                ) : (
                  <p className="text-center text-xs text-slate-500 pt-1 border-t border-slate-100 mt-2 leading-relaxed">
                    Staff accounts are provisioned by a Super Administrator. Self-registration is
                    disabled for staff roles.
                  </p>
                )}
              </form>
            )}

            {/* STUDENT REGISTRATION FORM */}
            {mode === 'register' && (
              <form onSubmit={handleRegisterSubmit} className="space-y-3.5" noValidate>
                <div className="space-y-1">
                  <label htmlFor="reg-name" className="block text-xs font-medium text-slate-700">
                    Full name
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Priya Nair"
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="reg-email" className="block text-xs font-medium text-slate-700">
                    Email address
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@university.edu"
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="reg-institution"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Institution / School
                    </label>
                    <input
                      id="reg-institution"
                      type="text"
                      required
                      value={institution}
                      onChange={(e) => setInstitution(e.target.value)}
                      placeholder="University or Board"
                      className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="reg-course" className="block text-xs font-medium text-slate-700">
                      Course / Class
                    </label>
                    <input
                      id="reg-course"
                      type="text"
                      required
                      value={course}
                      onChange={(e) => setCourse(e.target.value)}
                      placeholder="e.g., B.Sc CS / Grade 12"
                      className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="reg-password"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="reg-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min 8 characters"
                        className="w-full pl-3.5 pr-9 py-2 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="reg-confirm"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Confirm password
                    </label>
                    <input
                      id="reg-confirm"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer select-none pt-1">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-indigo-800 focus:ring-indigo-600"
                  />
                  <span>
                    I accept the Terms of Service and understand my account is registered with the{' '}
                    <strong className="text-slate-800">Student</strong> role.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 rounded-xl bg-indigo-900 text-white text-sm font-medium hover:bg-indigo-800 disabled:opacity-60 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  <span>Create Student Account</span>
                </button>
              </form>
            )}

            {/* PASSWORD RESET FORM */}
            {mode === 'reset' && (
              <form onSubmit={handleResetSubmit} className="space-y-4" noValidate>
                <div className="space-y-1.5">
                  <label htmlFor="reset-email" className="block text-xs font-medium text-slate-700">
                    Registered email address
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@institution.edu"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 rounded-xl bg-indigo-900 text-white text-sm font-medium hover:bg-indigo-800 disabled:opacity-60 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  <span>Send reset link</span>
                </button>
              </form>
            )}
          </div>

          {/* Clearly labeled Demo Workspace Preview */}
          <div className="mt-5 flex flex-col sm:flex-row items-center justify-between gap-2 px-2 text-xs text-slate-500">
            <span>Want to explore student tools first?</span>
            <button
              type="button"
              onClick={onEnterDemoWorkspace}
              className="font-medium text-indigo-800 hover:text-indigo-950 underline underline-offset-2 cursor-pointer whitespace-nowrap"
            >
              Preview Demo Workspace →
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
