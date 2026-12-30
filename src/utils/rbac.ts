import {
  ALL_STAFF_PERMISSIONS,
  type AppRole,
  type LoginRolePreference,
  type StaffPermission,
} from '../types/auth';

export const ROLE_LABELS: Record<AppRole, string> = {
  student: 'Student',
  academic_staff: 'Academic Staff',
  examination_staff: 'Examination Staff',
  super_admin: 'Super Administrator',
};

export const ROLE_DEFAULT_PERMISSIONS: Record<AppRole, StaffPermission[]> = {
  student: ['syllabus.read'],
  academic_staff: [
    'syllabus.read',
    'syllabus.manage',
    'papers.upload',
    'questions.verify',
    'questions.manage',
    'analytics.read',
  ],
  examination_staff: [
    'syllabus.read',
    'papers.upload',
    'papers.manage',
    'questions.verify',
    'questions.manage',
    'exams.manage',
    'analytics.read',
  ],
  super_admin: [...ALL_STAFF_PERMISSIONS],
};

export const PERMISSION_LABELS: Record<StaffPermission, string> = {
  'users.read': 'View user accounts',
  'users.manage': 'Manage student accounts',
  'staff.manage': 'Manage staff & permissions',
  'syllabus.read': 'View global syllabi',
  'syllabus.manage': 'Edit boards & syllabi',
  'papers.upload': 'Upload question papers',
  'papers.manage': 'Manage official papers',
  'questions.verify': 'Verify extracted questions',
  'questions.manage': 'Edit question bank',
  'exams.manage': 'Manage exam templates',
  'analytics.read': 'View aggregate analytics',
  'ai.settings.manage': 'Manage AI settings',
  'system.settings.manage': 'Manage system settings',
};

export function isStaffRole(role: AppRole): boolean {
  return role === 'academic_staff' || role === 'examination_staff' || role === 'super_admin';
}

export function resolveEffectivePermissions(
  role: AppRole,
  explicitPermissions?: string[]
): StaffPermission[] {
  if (role === 'student') {
    return [...ROLE_DEFAULT_PERMISSIONS.student];
  }
  if (role === 'super_admin') {
    return [...ALL_STAFF_PERMISSIONS];
  }
  const allowedSet = new Set<string>(ALL_STAFF_PERMISSIONS);
  const merged = new Set<StaffPermission>(ROLE_DEFAULT_PERMISSIONS[role]);
  if (Array.isArray(explicitPermissions)) {
    for (const perm of explicitPermissions) {
      if (allowedSet.has(perm)) {
        merged.add(perm as StaffPermission);
      }
    }
  }
  return Array.from(merged);
}

export function hasPermission(
  session: { role: AppRole; status?: string; permissions: StaffPermission[] } | null,
  permission: StaffPermission
): boolean {
  if (!session) return false;
  if (session.status && session.status !== 'active') return false;
  if (session.role === 'super_admin') return true;
  return session.permissions.includes(permission);
}

/**
 * Validates whether the trusted server-resolved role satisfies the user's selected login preference.
 * Never grants elevated privileges based on the selected preference.
 */
export function validateRolePreferenceMatch(
  preference: LoginRolePreference,
  trustedRole: AppRole,
  status: 'active' | 'suspended'
): { allowed: boolean; code?: 'account_disabled' | 'role_mismatch'; message?: string } {
  if (status === 'suspended') {
    return {
      allowed: false,
      code: 'account_disabled',
      message:
        'This account has been suspended by an administrator. Contact your institution administrator to restore access.',
    };
  }
  if (preference === 'staff' && !isStaffRole(trustedRole)) {
    return {
      allowed: false,
      code: 'role_mismatch',
      message:
        'This account does not have Staff / Administrator privileges. Switch to the Student tab to sign in, or ask a Super Administrator for staff access.',
    };
  }
  return { allowed: true };
}

export function sanitizeRegistrationInput(input: {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  institution: string;
  course: string;
  acceptedTerms: boolean;
}): { valid: boolean; error?: string } {
  if (input.fullName.trim().length < 2) {
    return { valid: false, error: 'Please enter your full name (at least 2 characters).' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }
  if (input.password.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters long.' };
  }
  if (input.password !== input.confirmPassword) {
    return { valid: false, error: 'Password and confirmation password do not match.' };
  }
  if (input.institution.trim().length < 2) {
    return { valid: false, error: 'Please enter your school, college, or university.' };
  }
  if (input.course.trim().length < 2) {
    return { valid: false, error: 'Please enter your course, program, or class.' };
  }
  if (!input.acceptedTerms) {
    return { valid: false, error: 'Please accept the Terms of Service and Privacy Policy to continue.' };
  }
  return { valid: true };
}
