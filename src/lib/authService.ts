import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from './firebase';
import type {
  AccountStatus,
  AppRole,
  TrustedUserSession,
} from '../types/auth';
import { isStaffRole, resolveEffectivePermissions } from '../utils/rbac';
export { mapFirebaseAuthError, type MappedAuthError } from '../utils/authErrors';

const BOOTSTRAPPED_SUPER_ADMIN_EMAIL = 'skjsiddesh@gmail.com';

async function applyPersistence(rememberMe: boolean): Promise<void> {
  await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
}

export async function signInWithEmail(
  email: string,
  password: string,
  rememberMe: boolean
): Promise<User> {
  await applyPersistence(rememberMe);
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}

export async function signInWithGoogleAccount(rememberMe = true): Promise<User> {
  await applyPersistence(rememberMe);
  const credential = await signInWithPopup(auth, googleProvider);
  await ensureStudentProfileDoc(credential.user);
  return credential.user;
}

export interface RegisterStudentPayload {
  fullName: string;
  email: string;
  password: string;
  institution: string;
  course: string;
}

export async function registerStudentAccount(payload: RegisterStudentPayload): Promise<User> {
  await setPersistence(auth, browserLocalPersistence);
  const credential = await createUserWithEmailAndPassword(
    auth,
    payload.email.trim(),
    payload.password
  );
  const user = credential.user;

  await updateProfile(user, { displayName: payload.fullName.trim().slice(0, 120) });

  // Create Firestore user document locked strictly to role='student' and status='active'
  await setDoc(doc(db, 'users', user.uid), {
    uid: user.uid,
    displayName: payload.fullName.trim().slice(0, 120),
    email: payload.email.trim().toLowerCase().slice(0, 180),
    photoUrl: (user.photoURL || '').slice(0, 500),
    role: 'student',
    status: 'active',
    institution: payload.institution.trim().slice(0, 160),
    course: payload.course.trim().slice(0, 140),
    termsAcceptedAt: serverTimestamp(),
    streakDays: 0,
    lastActiveDate: new Date().toISOString().slice(0, 10),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Trigger real Firebase email verification
  try {
    await sendEmailVerification(user);
  } catch {
    // Allow account creation to succeed even if verification email rate-limits
  }

  return user;
}

async function ensureStudentProfileDoc(user: User): Promise<void> {
  const ref = doc(db, 'users', user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, {
      uid: user.uid,
      displayName: (user.displayName || user.email?.split('@')[0] || 'Student').slice(0, 120),
      email: (user.email || 'student@example.com').toLowerCase().slice(0, 180),
      photoUrl: (user.photoURL || '').slice(0, 500),
      role: 'student',
      status: 'active',
      institution: '',
      course: '',
      streakDays: 0,
      lastActiveDate: new Date().toISOString().slice(0, 10),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function resendVerificationEmail(targetUser?: User | null): Promise<void> {
  const activeUser = targetUser || auth.currentUser;
  if (!activeUser) {
    throw new Error('Sign in first to resend your verification email.');
  }
  await sendEmailVerification(activeUser);
}

/**
 * Verifies the active Firebase ID token against the Express backend (zero-IAM RS256 verification).
 */
export async function verifySessionWithServer(user: User): Promise<boolean> {
  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/auth/verify-token', {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Resolves the user's authoritative role, status, and permissions exclusively from trusted
 * Firestore records (users/{uid}, staff_roles/{uid}) and verified Firebase Auth token claims.
 * Never reads role preference from localStorage or URL params.
 */
export async function resolveTrustedSession(user: User): Promise<TrustedUserSession> {
  const normalizedEmail = (user.email || '').toLowerCase();
  let role: AppRole = 'student';
  let status: AccountStatus = 'active';
  let explicitPermissions: string[] = [];
  let assignedSubjects: string[] = [];
  let institution = '';
  let course = '';
  let displayName = user.displayName || normalizedEmail.split('@')[0] || 'User';

  // Ensure profile doc exists before reading (safe for students; locked by firestore.rules)
  try {
    await ensureStudentProfileDoc(user);
  } catch {
    // Non-fatal if rules restrict write for unverified session or offline cache
  }

  try {
    const profileSnap = await getDoc(doc(db, 'users', user.uid));
    if (profileSnap.exists()) {
      const d = profileSnap.data();
      if (d.status === 'suspended') status = 'suspended';
      if (typeof d.displayName === 'string' && d.displayName.trim()) displayName = d.displayName;
      if (typeof d.institution === 'string') institution = d.institution;
      if (typeof d.course === 'string') course = d.course;
    }
  } catch {
    // Continue to staff_roles check
  }

  try {
    const staffSnap = await getDoc(doc(db, 'staff_roles', user.uid));
    if (staffSnap.exists()) {
      const s = staffSnap.data();
      if (
        s.role === 'academic_staff' ||
        s.role === 'examination_staff' ||
        s.role === 'super_admin'
      ) {
        role = s.role;
      }
      if (s.status === 'suspended') {
        status = 'suspended';
      }
      if (Array.isArray(s.permissions)) {
        explicitPermissions = s.permissions.map(String);
      }
      if (Array.isArray(s.assignedSubjects)) {
        assignedSubjects = s.assignedSubjects.map(String);
      }
    }
  } catch {
    // Regular students will simply remain 'student' if no staff_roles record exists
  }

  // Bootstrapped super admin recognition (requires verified email matching server firestore.rules)
  if (user.emailVerified && normalizedEmail === BOOTSTRAPPED_SUPER_ADMIN_EMAIL) {
    role = 'super_admin';
    status = 'active';
  }

  const permissions = status === 'active' ? resolveEffectivePermissions(role, explicitPermissions) : [];

  return {
    uid: user.uid,
    email: user.email || '',
    displayName,
    photoUrl: user.photoURL || '',
    role,
    status,
    emailVerified: Boolean(user.emailVerified),
    permissions,
    assignedSubjects,
    institution,
    course,
    isStaff: status === 'active' && isStaffRole(role),
  };
}
