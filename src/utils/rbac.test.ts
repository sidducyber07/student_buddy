import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hasPermission,
  isStaffRole,
  resolveEffectivePermissions,
  sanitizeRegistrationInput,
  validateRolePreferenceMatch,
} from './rbac';

test('student cannot escalate privileges via explicit permission overrides', () => {
  const perms = resolveEffectivePermissions('student', ['staff.manage', 'system.settings.manage']);
  assert.deepEqual(perms, ['syllabus.read']);
  assert.equal(isStaffRole('student'), false);
  assert.equal(hasPermission({ role: 'student', status: 'active', permissions: perms }, 'staff.manage'), false);
});

test('academic staff and examination staff receive distinct least-privilege permissions', () => {
  const acad = resolveEffectivePermissions('academic_staff');
  const exam = resolveEffectivePermissions('examination_staff');
  assert.equal(hasPermission({ role: 'academic_staff', status: 'active', permissions: acad }, 'syllabus.manage'), true);
  assert.equal(hasPermission({ role: 'academic_staff', status: 'active', permissions: acad }, 'staff.manage'), false);
  assert.equal(hasPermission({ role: 'examination_staff', status: 'active', permissions: exam }, 'exams.manage'), true);
  assert.equal(hasPermission({ role: 'examination_staff', status: 'active', permissions: exam }, 'ai.settings.manage'), false);
});

test('super admin holds all permissions unless suspended', () => {
  const perms = resolveEffectivePermissions('super_admin');
  assert.equal(hasPermission({ role: 'super_admin', status: 'active', permissions: perms }, 'system.settings.manage'), true);
  assert.equal(hasPermission({ role: 'super_admin', status: 'suspended', permissions: perms }, 'system.settings.manage'), false);
});

test('validateRolePreferenceMatch denies staff access to students and detects disabled accounts', () => {
  const studentTryingStaff = validateRolePreferenceMatch('staff', 'student', 'active');
  assert.equal(studentTryingStaff.allowed, false);
  assert.equal(studentTryingStaff.code, 'role_mismatch');

  const staffTryingStudent = validateRolePreferenceMatch('student', 'academic_staff', 'active');
  assert.equal(staffTryingStudent.allowed, true);

  const suspended = validateRolePreferenceMatch('student', 'student', 'suspended');
  assert.equal(suspended.allowed, false);
  assert.equal(suspended.code, 'account_disabled');

  assert.equal(validateRolePreferenceMatch('student', 'student', 'active').allowed, true);
  assert.equal(validateRolePreferenceMatch('staff', 'super_admin', 'active').allowed, true);
});

test('sanitizeRegistrationInput enforces strong validation rules', () => {
  assert.equal(
    sanitizeRegistrationInput({
      fullName: 'A',
      email: 'bad',
      password: '123',
      confirmPassword: '456',
      institution: '',
      course: '',
      acceptedTerms: false,
    }).valid,
    false
  );
  assert.equal(
    sanitizeRegistrationInput({
      fullName: 'Maya Raman',
      email: 'maya@example.edu',
      password: 'Password123!',
      confirmPassword: 'Password123!',
      institution: 'National University',
      course: 'B.Sc. Physics',
      acceptedTerms: true,
    }).valid,
    true
  );
});
