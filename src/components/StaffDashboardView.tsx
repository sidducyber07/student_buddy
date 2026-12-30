import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  GraduationCap,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Shield,
  Sparkles,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import {
  ALL_STAFF_PERMISSIONS,
  type AppRole,
  type AuditLogRecord,
  type PlatformBoardRecord,
  type StaffInvitationRecord,
  type StaffPermission,
  type StaffRoleRecord,
  type TrustedUserSession,
} from '../types/auth';
import {
  PERMISSION_LABELS,
  ROLE_DEFAULT_PERMISSIONS,
  ROLE_LABELS,
  hasPermission,
} from '../utils/rbac';
import {
  createStaffInvitation,
  deletePlatformBoard,
  listAuditLogs,
  listPlatformBoards,
  listStaffInvitations,
  listStaffRoles,
  listUsers,
  removeStaffRole,
  revokeStaffInvitation,
  savePlatformBoard,
  updateUserAccountStatus,
  upsertStaffRole,
  writeAuditLog,
  type DirectoryUserRecord,
} from '../lib/staffStore';
import type {
  AcademicProfile,
  ChapterItem,
  PrepCardWorkspaceState,
  QuestionItem,
  SubjectItem,
} from '../types/prepcard';
import { SyllabusView } from './SyllabusView';
import { auth } from '../lib/firebase';

type StaffTab = 'overview' | 'users' | 'boards' | 'review' | 'system';

interface StaffDashboardViewProps {
  session: TrustedUserSession;
  workspace?: PrepCardWorkspaceState;
  questionsForReview: QuestionItem[];
  onVerifyQuestion: (questionId: string, updates: Partial<QuestionItem>) => void;
  onUpdateProfile?: (profile: AcademicProfile) => void;
  onAddSubject?: (subject: SubjectItem, initialChapters?: ChapterItem[]) => void;
  onAddChapter?: (chapter: ChapterItem) => void;
  onUpdateChapter?: (chapter: ChapterItem) => void;
  onDeleteChapter?: (chapterId: string) => void;
  onOpenStudentWorkspace: () => void;
  onSignOut: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const TABS: Array<{
  id: StaffTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  requiredPerm: StaffPermission;
}> = [
  { id: 'overview', label: 'Overview', icon: Activity, requiredPerm: 'analytics.read' },
  { id: 'users', label: 'Users & Staff', icon: Users, requiredPerm: 'users.read' },
  { id: 'boards', label: 'Boards & Syllabi', icon: BookOpen, requiredPerm: 'syllabus.manage' },
  {
    id: 'review',
    label: 'Paper Review',
    icon: ClipboardList,
    requiredPerm: 'questions.verify',
  },
  { id: 'system', label: 'AI & Audit Logs', icon: Sparkles, requiredPerm: 'ai.settings.manage' },
];

export const StaffDashboardView: React.FC<StaffDashboardViewProps> = ({
  session,
  workspace,
  questionsForReview,
  onVerifyQuestion,
  onUpdateProfile,
  onAddSubject,
  onAddChapter,
  onUpdateChapter,
  onDeleteChapter,
  onOpenStudentWorkspace,
  onSignOut,
  onNotify,
}) => {
  const [tab, setTab] = useState<StaffTab>('overview');
  const [boardsSubTab, setBoardsSubTab] = useState<'syllabus' | 'boards'>('syllabus');
  const [loading, setLoading] = useState(false);

  const [users, setUsers] = useState<DirectoryUserRecord[]>([]);
  const [staffRoles, setStaffRoles] = useState<StaffRoleRecord[]>([]);
  const [invitations, setInvitations] = useState<StaffInvitationRecord[]>([]);
  const [boards, setBoards] = useState<PlatformBoardRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);

  // Invite staff form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Exclude<AppRole, 'student'>>('academic_staff');
  const [invitePerms, setInvitePerms] = useState<StaffPermission[]>(
    ROLE_DEFAULT_PERMISSIONS.academic_staff
  );

  // Assign direct staff role by UID
  const [assignUid, setAssignUid] = useState('');
  const [assignEmail, setAssignEmail] = useState('');
  const [assignName, setAssignName] = useState('');

  // New platform board form
  const [boardCountry, setBoardCountry] = useState('');
  const [boardName, setBoardName] = useState('');
  const [boardCourse, setBoardCourse] = useState('');
  const [boardVersion, setBoardVersion] = useState('2025-26');

  // AI health check
  const [aiStatus, setAiStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [testingAi, setTestingAi] = useState(false);

  const canManageUsers = hasPermission(session, 'users.manage');
  const canManageStaff = hasPermission(session, 'staff.manage');
  const canManageBoards = hasPermission(session, 'syllabus.manage');
  const canVerifyQuestions = hasPermission(session, 'questions.verify');

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, sRes, iRes, bRes, aRes] = await Promise.allSettled([
        hasPermission(session, 'users.read') ? listUsers() : Promise.resolve([]),
        canManageStaff ? listStaffRoles() : Promise.resolve([]),
        canManageStaff ? listStaffInvitations() : Promise.resolve([]),
        listPlatformBoards(),
        listAuditLogs(),
      ]);
      if (uRes.status === 'fulfilled') setUsers(uRes.value);
      if (sRes.status === 'fulfilled') setStaffRoles(sRes.value);
      if (iRes.status === 'fulfilled') setInvitations(iRes.value);
      if (bRes.status === 'fulfilled') setBoards(bRes.value);
      if (aRes.status === 'fulfilled') setAuditLogs(aRes.value);
    } finally {
      setLoading(false);
    }
  }, [session, canManageStaff]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const handleToggleUserStatus = async (userRec: DirectoryUserRecord) => {
    if (!canManageUsers) {
      onNotify('Insufficient permissions to modify user accounts.');
      return;
    }
    const nextStatus = userRec.status === 'active' ? 'suspended' : 'active';
    try {
      await updateUserAccountStatus(userRec.uid, nextStatus);
      setUsers((prev) =>
        prev.map((u) => (u.uid === userRec.uid ? { ...u, status: nextStatus } : u))
      );
      await writeAuditLog(
        session,
        nextStatus === 'suspended' ? 'user.suspend' : 'user.reactivate',
        'user',
        userRec.uid,
        `${nextStatus === 'suspended' ? 'Suspended' : 'Reactivated'} account ${userRec.email}`
      );
      onNotify(`Updated ${userRec.email} to ${nextStatus}.`);
      refreshAll();
    } catch {
      onNotify('Failed to update account status. Check Firestore rules and permissions.');
    }
  };

  const handleInviteRoleChange = (role: Exclude<AppRole, 'student'>) => {
    setInviteRole(role);
    setInvitePerms([...ROLE_DEFAULT_PERMISSIONS[role]]);
  };

  const toggleInvitePerm = (perm: StaffPermission) => {
    setInvitePerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleCreateInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageStaff || !inviteEmail.trim()) return;
    try {
      const id = await createStaffInvitation({
        email: inviteEmail,
        role: inviteRole,
        permissions: invitePerms,
        invitedBy: session.email,
      });
      await writeAuditLog(
        session,
        'staff.invite',
        'staff_invitation',
        id,
        `Invited ${inviteEmail.trim()} as ${ROLE_LABELS[inviteRole]}`
      );
      setInviteEmail('');
      onNotify('Staff invitation recorded.');
      refreshAll();
    } catch {
      onNotify('Could not create staff invitation.');
    }
  };

  const handleAssignStaffDirect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageStaff || !assignUid.trim() || !assignEmail.trim()) return;
    try {
      await upsertStaffRole(
        {
          uid: assignUid.trim(),
          email: assignEmail.trim(),
          displayName: assignName.trim() || assignEmail.trim().split('@')[0],
          role: inviteRole,
          status: 'active',
          permissions: invitePerms,
          assignedSubjects: [],
          invitedBy: session.email,
        },
        true
      );
      await writeAuditLog(
        session,
        'staff.assign',
        'staff_role',
        assignUid.trim(),
        `Assigned ${ROLE_LABELS[inviteRole]} to ${assignEmail.trim()}`
      );
      setAssignUid('');
      setAssignEmail('');
      setAssignName('');
      onNotify('Staff role and permissions saved.');
      refreshAll();
    } catch {
      onNotify('Failed to save staff role. Verify UID format and permissions.');
    }
  };

  const handleRemoveStaff = async (uid: string, email: string) => {
    if (!canManageStaff) return;
    try {
      await removeStaffRole(uid);
      await writeAuditLog(session, 'staff.remove', 'staff_role', uid, `Revoked staff access for ${email}`);
      onNotify(`Removed staff role for ${email}.`);
      refreshAll();
    } catch {
      onNotify('Could not revoke staff role.');
    }
  };

  const handleRevokeInvite = async (inv: StaffInvitationRecord) => {
    if (!canManageStaff) return;
    try {
      await revokeStaffInvitation(inv.id);
      await writeAuditLog(
        session,
        'staff.invite_revoke',
        'staff_invitation',
        inv.id,
        `Revoked invitation for ${inv.email}`
      );
      onNotify(`Revoked invitation for ${inv.email}.`);
      refreshAll();
    } catch {
      onNotify('Could not revoke invitation.');
    }
  };

  const handleAddBoard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageBoards || !boardName.trim() || !boardCountry.trim() || !boardCourse.trim()) return;
    const id = `board_${Date.now()}`;
    try {
      await savePlatformBoard({
        id,
        country: boardCountry,
        name: boardName,
        course: boardCourse,
        syllabusVersion: boardVersion,
        status: 'active',
        updatedBy: session.email,
      });
      await writeAuditLog(
        session,
        'board.create',
        'platform_board',
        id,
        `Added board ${boardName} (${boardCountry})`
      );
      setBoardCountry('');
      setBoardName('');
      setBoardCourse('');
      onNotify('Platform board saved.');
      refreshAll();
    } catch {
      onNotify('Failed to save platform board.');
    }
  };

  const handleDeleteBoard = async (board: PlatformBoardRecord) => {
    if (!canManageBoards) return;
    try {
      await deletePlatformBoard(board.id);
      await writeAuditLog(
        session,
        'board.delete',
        'platform_board',
        board.id,
        `Deleted board ${board.name}`
      );
      onNotify(`Deleted "${board.name}".`);
      refreshAll();
    } catch {
      onNotify('Failed to delete board.');
    }
  };

  const handleRunAiHealthTest = async () => {
    setTestingAi(true);
    setAiStatus(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/ai/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setAiStatus({ ok: true, text: data.message || `Connected to ${data.model}.` });
      } else {
        setAiStatus({ ok: false, text: data.error || 'AI service returned an error.' });
      }
    } catch {
      setAiStatus({ ok: false, text: 'Could not reach server AI endpoint.' });
    } finally {
      setTestingAi(false);
    }
  };

  const activeTabDef = TABS.find((t) => t.id === tab)!;
  const tabAllowed = hasPermission(session, activeTabDef.requiredPerm);

  return (
    <div className="min-h-screen bg-[#F8F9FC] text-slate-900 flex flex-col">
      {/* Header */}
      <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-indigo-900 text-white flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="text-sm sm:text-base font-semibold tracking-tight text-slate-900 truncate">
              PrepCard Staff &amp; Admin Portal
            </div>
            <div className="text-xs text-slate-500 truncate">
              {ROLE_LABELS[session.role]} · {session.email}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={refreshAll}
            className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            aria-label="Refresh admin data"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onOpenStudentWorkspace}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" />
            Student View
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </header>

      {/* Horizontal Tab Bar */}
      <div className="bg-white border-b border-slate-200 px-4 sm:px-8 overflow-x-auto">
        <nav aria-label="Staff dashboard navigation" className="flex gap-1 max-w-[1280px] mx-auto">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            const permitted = hasPermission(session, t.requiredPerm);
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-2 px-4 py-3.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-indigo-900 text-indigo-950'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t.label}</span>
                {!permitted && <Lock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-8 max-w-[1280px] w-full mx-auto space-y-6">
        {!tabAllowed ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
            <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2 className="text-base font-semibold text-slate-900">Insufficient permissions</h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Your current role ({ROLE_LABELS[session.role]}) does not include the{' '}
              <span className="font-mono text-xs text-slate-800">{activeTabDef.requiredPerm}</span>{' '}
              permission required to access this section. Contact a Super Administrator if you need
              expanded access.
            </p>
          </div>
        ) : (
          <>
            {/* OVERVIEW */}
            {tab === 'overview' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    { label: 'Registered Users', value: users.length, note: 'Loaded from directory' },
                    { label: 'Active Staff Roles', value: staffRoles.filter((s) => s.status === 'active').length, note: 'Role-verified accounts' },
                    { label: 'Platform Boards', value: boards.length, note: 'Configured curricula' },
                    { label: 'Recent Audit Events', value: auditLogs.length, note: 'Append-only log' },
                  ].map((kpi) => (
                    <div
                      key={kpi.label}
                      className="bg-white border border-slate-200 rounded-xl p-5 space-y-1"
                    >
                      <div className="text-xs font-medium text-slate-500">{kpi.label}</div>
                      <div className="text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
                        {kpi.value}
                      </div>
                      <div className="text-xs text-slate-500">{kpi.note}</div>
                    </div>
                  ))}
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">
                        Your Active Permissions
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Resolved directly from trusted server/Firestore records for{' '}
                        {ROLE_LABELS[session.role]}.
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {ALL_STAFF_PERMISSIONS.map((perm) => {
                      const granted = hasPermission(session, perm);
                      return (
                        <div
                          key={perm}
                          className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-xs ${
                            granted
                              ? 'border-indigo-200 bg-indigo-50/50 text-indigo-950'
                              : 'border-slate-200 bg-slate-50 text-slate-400'
                          }`}
                        >
                          {granted ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                          ) : (
                            <Lock className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span className="font-medium truncate">{PERMISSION_LABELS[perm]}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* USERS & STAFF */}
            {tab === 'users' && (
              <div className="space-y-6">
                <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">User Directory</h2>
                      <p className="text-xs text-slate-500">
                        View accounts and manage student suspension status.
                      </p>
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums">{users.length} accounts</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-4 font-medium">Name</th>
                          <th className="py-3 px-4 font-medium">Email</th>
                          <th className="py-3 px-4 font-medium">Role</th>
                          <th className="py-3 px-4 font-medium">Status</th>
                          <th className="py-3 px-4 font-medium text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {users.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                              No user records returned yet. Newly registered accounts appear here.
                            </td>
                          </tr>
                        ) : (
                          users.map((u) => (
                            <tr key={u.uid} className="hover:bg-slate-50/70">
                              <td className="py-3 px-4 font-medium text-slate-900">
                                {u.displayName}
                              </td>
                              <td className="py-3 px-4 text-slate-600">{u.email}</td>
                              <td className="py-3 px-4 text-slate-700">{ROLE_LABELS[u.role]}</td>
                              <td className="py-3 px-4">
                                <span
                                  className={`text-xs font-medium ${
                                    u.status === 'active' ? 'text-emerald-700' : 'text-rose-700'
                                  }`}
                                >
                                  {u.status === 'active' ? 'Active' : 'Suspended'}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right">
                                {u.role === 'student' && canManageUsers ? (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleUserStatus(u)}
                                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-800 hover:text-indigo-950 cursor-pointer"
                                  >
                                    {u.status === 'active' ? (
                                      <>
                                        <UserX className="w-3.5 h-3.5" /> Suspend
                                      </>
                                    ) : (
                                      <>
                                        <UserCheck className="w-3.5 h-3.5" /> Reactivate
                                      </>
                                    )}
                                  </button>
                                ) : (
                                  <span className="text-xs text-slate-400">Protected</span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>

                {canManageStaff && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Provision Staff Form */}
                    <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                      <div>
                        <h2 className="text-base font-semibold text-slate-900">
                          Provision or Invite Staff
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Select a staff tier and fine-tune granular permissions before saving.
                        </p>
                      </div>

                      <div className="space-y-3">
                        <label className="block text-xs font-medium text-slate-700">
                          Role Tier
                        </label>
                        <select
                          value={inviteRole}
                          onChange={(e) =>
                            handleInviteRoleChange(e.target.value as Exclude<AppRole, 'student'>)
                          }
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                        >
                          <option value="academic_staff">Academic Staff</option>
                          <option value="examination_staff">Examination Staff</option>
                          {session.role === 'super_admin' && (
                            <option value="super_admin">Super Administrator</option>
                          )}
                        </select>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                          {ALL_STAFF_PERMISSIONS.map((perm) => (
                            <label
                              key={perm}
                              className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={invitePerms.includes(perm)}
                                onChange={() => toggleInvitePerm(perm)}
                                className="rounded border-slate-300 text-indigo-800"
                              />
                              <span>{PERMISSION_LABELS[perm]}</span>
                            </label>
                          ))}
                        </div>
                      </div>

                      <form onSubmit={handleCreateInvitation} className="space-y-2.5 pt-3 border-t border-slate-100">
                        <label className="block text-xs font-medium text-slate-700">
                          Record Invitation by Email
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="email"
                            required
                            value={inviteEmail}
                            onChange={(e) => setInviteEmail(e.target.value)}
                            placeholder="faculty@institution.edu"
                            className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300"
                          />
                          <button
                            type="submit"
                            className="px-3.5 py-2 rounded-lg bg-indigo-900 text-white text-xs font-medium hover:bg-indigo-800 cursor-pointer whitespace-nowrap"
                          >
                            Send invite
                          </button>
                        </div>
                      </form>

                      <form onSubmit={handleAssignStaffDirect} className="space-y-2.5 pt-3 border-t border-slate-100">
                        <label className="block text-xs font-medium text-slate-700">
                          Assign Existing User UID Directly
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            required
                            value={assignUid}
                            onChange={(e) => setAssignUid(e.target.value)}
                            placeholder="Firebase UID"
                            className="px-3 py-2 text-sm rounded-lg border border-slate-300"
                          />
                          <input
                            type="email"
                            required
                            value={assignEmail}
                            onChange={(e) => setAssignEmail(e.target.value)}
                            placeholder="staff@institution.edu"
                            className="px-3 py-2 text-sm rounded-lg border border-slate-300"
                          />
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={assignName}
                            onChange={(e) => setAssignName(e.target.value)}
                            placeholder="Display name (optional)"
                            className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300"
                          />
                          <button
                            type="submit"
                            className="px-3.5 py-2 rounded-lg border border-indigo-800 text-indigo-900 text-xs font-medium hover:bg-indigo-50 cursor-pointer whitespace-nowrap"
                          >
                            Assign role
                          </button>
                        </div>
                      </form>
                    </section>

                    {/* Active Staff & Invitations List */}
                    <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                      <div>
                        <h2 className="text-base font-semibold text-slate-900">
                          Assigned Staff Roles
                        </h2>
                        <ul className="divide-y divide-slate-100 mt-3">
                          {staffRoles.length === 0 ? (
                            <li className="py-4 text-xs text-slate-500">
                              No explicit staff role records assigned yet.
                            </li>
                          ) : (
                            staffRoles.map((sr) => (
                              <li
                                key={sr.uid}
                                className="py-3 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <div className="text-sm font-medium text-slate-900 truncate">
                                    {sr.displayName} ({ROLE_LABELS[sr.role]})
                                  </div>
                                  <div className="text-xs text-slate-500 truncate">{sr.email}</div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveStaff(sr.uid, sr.email)}
                                  className="text-xs font-medium text-rose-700 hover:text-rose-900 cursor-pointer shrink-0"
                                >
                                  Revoke
                                </button>
                              </li>
                            ))
                          )}
                        </ul>
                      </div>

                      <div className="pt-4 border-t border-slate-100">
                        <h3 className="text-sm font-semibold text-slate-900">
                          Pending Invitations
                        </h3>
                        <ul className="divide-y divide-slate-100 mt-2">
                          {invitations.length === 0 ? (
                            <li className="py-3 text-xs text-slate-500">No invitations recorded.</li>
                          ) : (
                            invitations.map((inv) => (
                              <li
                                key={inv.id}
                                className="py-2.5 flex items-center justify-between gap-3 text-xs"
                              >
                                <div className="min-w-0">
                                  <div className="font-medium text-slate-800 truncate">
                                    {inv.email}
                                  </div>
                                  <div className="text-slate-500">
                                    {ROLE_LABELS[inv.role]} · {inv.status}
                                  </div>
                                </div>
                                {inv.status === 'pending' && (
                                  <button
                                    type="button"
                                    onClick={() => handleRevokeInvite(inv)}
                                    className="font-medium text-rose-700 hover:text-rose-900 cursor-pointer shrink-0"
                                  >
                                    Revoke
                                  </button>
                                )}
                              </li>
                            ))
                          )}
                        </ul>
                      </div>
                    </section>
                  </div>
                )}
              </div>
            )}

            {/* BOARDS & SYLLABI */}
            {tab === 'boards' && (
              <div className="space-y-6">
                {workspace && onUpdateProfile && onAddSubject && onAddChapter && onUpdateChapter && onDeleteChapter && (
                  <div className="inline-flex rounded-lg bg-slate-200/70 p-1 text-xs font-medium">
                    <button
                      type="button"
                      onClick={() => setBoardsSubTab('syllabus')}
                      className={`px-3.5 py-1.5 rounded-md transition-colors cursor-pointer ${
                        boardsSubTab === 'syllabus'
                          ? 'bg-white text-indigo-950 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Subjects &amp; Syllabus
                    </button>
                    <button
                      type="button"
                      onClick={() => setBoardsSubTab('boards')}
                      className={`px-3.5 py-1.5 rounded-md transition-colors cursor-pointer ${
                        boardsSubTab === 'boards'
                          ? 'bg-white text-indigo-950 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Shared Boards
                    </button>
                  </div>
                )}

                {boardsSubTab === 'syllabus' &&
                workspace &&
                onUpdateProfile &&
                onAddSubject &&
                onAddChapter &&
                onUpdateChapter &&
                onDeleteChapter ? (
                  <SyllabusView
                    workspace={workspace}
                    canManageSyllabus={canManageBoards}
                    onUpdateProfile={onUpdateProfile}
                    onAddSubject={onAddSubject}
                    onAddChapter={onAddChapter}
                    onUpdateChapter={onUpdateChapter}
                    onDeleteChapter={onDeleteChapter}
                  />
                ) : (
                <>
                <form
                  onSubmit={handleAddBoard}
                  className="bg-white border border-slate-200 rounded-xl p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
                >
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700">Country</label>
                    <input
                      type="text"
                      required
                      value={boardCountry}
                      onChange={(e) => setBoardCountry(e.target.value)}
                      placeholder="e.g., India / UK"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700">
                      Board / University
                    </label>
                    <input
                      type="text"
                      required
                      value={boardName}
                      onChange={(e) => setBoardName(e.target.value)}
                      placeholder="e.g., CBSE / MIT"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700">Course</label>
                    <input
                      type="text"
                      required
                      value={boardCourse}
                      onChange={(e) => setBoardCourse(e.target.value)}
                      placeholder="e.g., B.Sc Computer Science"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700">Version</label>
                    <input
                      type="text"
                      required
                      value={boardVersion}
                      onChange={(e) => setBoardVersion(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-900 text-white text-sm font-medium hover:bg-indigo-800 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" /> Add board
                  </button>
                </form>

                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-4 font-medium">Board / University</th>
                        <th className="py-3 px-4 font-medium">Country</th>
                        <th className="py-3 px-4 font-medium">Course</th>
                        <th className="py-3 px-4 font-medium">Syllabus</th>
                        <th className="py-3 px-4 font-medium text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {boards.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                            No shared boards configured yet. Add one above.
                          </td>
                        </tr>
                      ) : (
                        boards.map((b) => (
                          <tr key={b.id}>
                            <td className="py-3 px-4 font-medium text-slate-900">{b.name}</td>
                            <td className="py-3 px-4 text-slate-600">{b.country}</td>
                            <td className="py-3 px-4 text-slate-600">{b.course}</td>
                            <td className="py-3 px-4 text-slate-600">{b.syllabusVersion}</td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => handleDeleteBoard(b)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 hover:text-rose-900 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> Delete
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                </>
                )}
              </div>
            )}

            {/* QUESTION & PAPER REVIEW */}
            {tab === 'review' && (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100">
                  <h2 className="text-base font-semibold text-slate-900">
                    Question &amp; Extraction Verification Queue
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Review extracted and AI-drafted questions before publishing to learners.
                  </p>
                </div>
                <ul className="divide-y divide-slate-100">
                  {questionsForReview.length === 0 ? (
                    <li className="py-10 text-center text-xs text-slate-500">
                      No questions currently queued in this session.
                    </li>
                  ) : (
                    questionsForReview.slice(0, 20).map((q) => (
                      <li
                        key={q.id}
                        className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="text-xs text-slate-500">
                            {q.topic} · {q.marks} marks · Status:{' '}
                            <span className="font-medium text-slate-800">
                              {q.verificationStatus}
                            </span>
                          </div>
                          <p className="text-sm text-slate-900 leading-relaxed">{q.text}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {canVerifyQuestions && q.verificationStatus !== 'verified' && (
                            <button
                              type="button"
                              onClick={() => {
                                onVerifyQuestion(q.id, { verificationStatus: 'verified' });
                                writeAuditLog(
                                  session,
                                  'question.verify',
                                  'question',
                                  q.id,
                                  `Approved question on ${q.topic}`
                                );
                              }}
                              className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
                            >
                              Approve
                            </button>
                          )}
                          {canVerifyQuestions && q.verificationStatus !== 'needs_review' && (
                            <button
                              type="button"
                              onClick={() => {
                                onVerifyQuestion(q.id, { verificationStatus: 'needs_review' });
                                writeAuditLog(
                                  session,
                                  'question.flag',
                                  'question',
                                  q.id,
                                  `Flagged question on ${q.topic} for review`
                                );
                              }}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                            >
                              Flag review
                            </button>
                          )}
                        </div>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            )}

            {/* AI & AUDIT LOGS */}
            {tab === 'system' && (
              <div className="space-y-6">
                <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">
                        Server-Side Gemini AI Connection
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        API credentials are stored securely on the server runtime and never exposed
                        in browser settings.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={testingAi}
                      onClick={handleRunAiHealthTest}
                      className="px-4 py-2 rounded-lg bg-indigo-900 text-white text-xs font-medium hover:bg-indigo-800 disabled:opacity-60 cursor-pointer"
                    >
                      {testingAi ? 'Testing connection…' : 'Test live AI endpoint'}
                    </button>
                  </div>
                  {aiStatus && (
                    <div
                      className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                        aiStatus.ok
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-rose-50 border-rose-200 text-rose-900'
                      }`}
                    >
                      {aiStatus.text}
                    </div>
                  )}
                </section>

                <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-100">
                    <h2 className="text-base font-semibold text-slate-900">
                      Administrative Audit Log
                    </h2>
                    <p className="text-xs text-slate-500">
                      Immutable record of staff invitations, account status updates, and board edits.
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-4 font-medium">Actor</th>
                          <th className="py-2.5 px-4 font-medium">Action</th>
                          <th className="py-2.5 px-4 font-medium">Summary</th>
                          <th className="py-2.5 px-4 font-medium">Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {auditLogs.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-8 text-center text-slate-500">
                              No administrative audit entries logged yet.
                            </td>
                          </tr>
                        ) : (
                          auditLogs.map((log) => (
                            <tr key={log.id}>
                              <td className="py-2.5 px-4 text-slate-800 font-medium">
                                {log.actorEmail}
                              </td>
                              <td className="py-2.5 px-4 font-mono text-slate-600">{log.action}</td>
                              <td className="py-2.5 px-4 text-slate-700">{log.summary}</td>
                              <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                                {new Date(log.createdAt).toLocaleString()}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
};
