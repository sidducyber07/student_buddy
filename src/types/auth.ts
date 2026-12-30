export type LoginRolePreference = 'student' | 'staff';

export type AppRole = 'student' | 'academic_staff' | 'examination_staff' | 'super_admin';

export type AccountStatus = 'active' | 'suspended';

export type StaffPermission =
  | 'users.read'
  | 'users.manage'
  | 'staff.manage'
  | 'syllabus.read'
  | 'syllabus.manage'
  | 'papers.upload'
  | 'papers.manage'
  | 'questions.verify'
  | 'questions.manage'
  | 'exams.manage'
  | 'analytics.read'
  | 'ai.settings.manage'
  | 'system.settings.manage';

export const ALL_STAFF_PERMISSIONS: StaffPermission[] = [
  'users.read',
  'users.manage',
  'staff.manage',
  'syllabus.read',
  'syllabus.manage',
  'papers.upload',
  'papers.manage',
  'questions.verify',
  'questions.manage',
  'exams.manage',
  'analytics.read',
  'ai.settings.manage',
  'system.settings.manage',
];

export interface TrustedUserSession {
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string;
  role: AppRole;
  status: AccountStatus;
  emailVerified: boolean;
  permissions: StaffPermission[];
  assignedSubjects: string[];
  institution: string;
  course: string;
  isStaff: boolean;
}

export interface StaffRoleRecord {
  uid: string;
  email: string;
  displayName: string;
  role: Exclude<AppRole, 'student'>;
  status: AccountStatus;
  permissions: StaffPermission[];
  assignedSubjects: string[];
  invitedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface StaffInvitationRecord {
  id: string;
  email: string;
  role: Exclude<AppRole, 'student'>;
  permissions: StaffPermission[];
  status: 'pending' | 'accepted' | 'revoked';
  invitedBy: string;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorRole: AppRole;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt: string;
}

export interface PlatformBoardRecord {
  id: string;
  country: string;
  name: string;
  course: string;
  syllabusVersion: string;
  status: 'active' | 'draft' | 'archived';
  updatedBy: string;
  createdAt: string;
}

export type AuthScreenMode = 'login' | 'register' | 'reset';

export type AuthErrorCode =
  | 'invalid_credentials'
  | 'invalid_email'
  | 'account_not_verified'
  | 'account_disabled'
  | 'insufficient_permissions'
  | 'role_mismatch'
  | 'session_expired'
  | 'network_error'
  | 'email_in_use'
  | 'weak_password'
  | 'too_many_requests'
  | 'provider_disabled'
  | 'config_error'
  | 'unknown';
