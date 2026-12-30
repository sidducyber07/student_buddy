import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AccountStatus,
  AppRole,
  AuditLogRecord,
  PlatformBoardRecord,
  StaffInvitationRecord,
  StaffPermission,
  StaffRoleRecord,
  TrustedUserSession,
} from '../types/auth';

export interface DirectoryUserRecord {
  uid: string;
  displayName: string;
  email: string;
  role: AppRole;
  status: AccountStatus;
  institution: string;
  course: string;
  createdAt: string;
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 100);
  return cleaned.length > 0 ? cleaned : `id_${Date.now()}`;
}

function toIsoDate(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate?: unknown }).toDate === 'function') {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  return typeof val === 'string' ? val : new Date().toISOString();
}

export async function listUsers(): Promise<DirectoryUserRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: d.id,
        displayName: String(data.displayName || 'User'),
        email: String(data.email || ''),
        role: (data.role as AppRole) || 'student',
        status: (data.status as AccountStatus) || 'active',
        institution: String(data.institution || ''),
        course: String(data.course || ''),
        createdAt: toIsoDate(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function updateUserAccountStatus(uid: string, status: AccountStatus): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', sanitizeId(uid)), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function listStaffRoles(): Promise<StaffRoleRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'staff_roles'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: d.id,
        email: String(data.email || ''),
        displayName: String(data.displayName || 'Staff Member'),
        role: (data.role as Exclude<AppRole, 'student'>) || 'academic_staff',
        status: (data.status as AccountStatus) || 'active',
        permissions: Array.isArray(data.permissions) ? (data.permissions as StaffPermission[]) : [],
        assignedSubjects: Array.isArray(data.assignedSubjects) ? data.assignedSubjects.map(String) : [],
        invitedBy: String(data.invitedBy || ''),
        createdAt: toIsoDate(data.createdAt),
        updatedAt: toIsoDate(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staff_roles');
  }
}

export async function upsertStaffRole(
  record: Omit<StaffRoleRecord, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const id = sanitizeId(record.uid);
  const path = `staff_roles/${id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'staff_roles', id), {
        uid: id,
        email: record.email.trim().toLowerCase().slice(0, 180),
        displayName: record.displayName.trim().slice(0, 120),
        role: record.role,
        status: record.status,
        permissions: record.permissions.slice(0, 20),
        assignedSubjects: record.assignedSubjects.slice(0, 50),
        invitedBy: record.invitedBy.slice(0, 180),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'staff_roles', id), {
        email: record.email.trim().toLowerCase().slice(0, 180),
        displayName: record.displayName.trim().slice(0, 120),
        role: record.role,
        status: record.status,
        permissions: record.permissions.slice(0, 20),
        assignedSubjects: record.assignedSubjects.slice(0, 50),
        invitedBy: record.invitedBy.slice(0, 180),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function removeStaffRole(uid: string): Promise<void> {
  const id = sanitizeId(uid);
  try {
    await deleteDoc(doc(db, 'staff_roles', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `staff_roles/${id}`);
  }
}

export async function listStaffInvitations(): Promise<StaffInvitationRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'staff_invitations'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        email: String(data.email || ''),
        role: (data.role as Exclude<AppRole, 'student'>) || 'academic_staff',
        permissions: Array.isArray(data.permissions) ? (data.permissions as StaffPermission[]) : [],
        status: (data.status as StaffInvitationRecord['status']) || 'pending',
        invitedBy: String(data.invitedBy || ''),
        createdAt: toIsoDate(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staff_invitations');
  }
}

export async function createStaffInvitation(input: {
  email: string;
  role: Exclude<AppRole, 'student'>;
  permissions: StaffPermission[];
  invitedBy: string;
}): Promise<string> {
  const id = sanitizeId(`inv_${Date.now()}`);
  try {
    await setDoc(doc(db, 'staff_invitations', id), {
      email: input.email.trim().toLowerCase().slice(0, 180),
      role: input.role,
      permissions: input.permissions.slice(0, 20),
      status: 'pending',
      invitedBy: input.invitedBy.slice(0, 180),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `staff_invitations/${id}`);
  }
}

export async function revokeStaffInvitation(inviteId: string): Promise<void> {
  const id = sanitizeId(inviteId);
  try {
    await updateDoc(doc(db, 'staff_invitations', id), {
      status: 'revoked',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `staff_invitations/${id}`);
  }
}

export async function listPlatformBoards(): Promise<PlatformBoardRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'platform_boards'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        country: String(data.country || ''),
        name: String(data.name || ''),
        course: String(data.course || ''),
        syllabusVersion: String(data.syllabusVersion || ''),
        status: (data.status as PlatformBoardRecord['status']) || 'active',
        updatedBy: String(data.updatedBy || ''),
        createdAt: toIsoDate(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'platform_boards');
  }
}

export async function savePlatformBoard(
  board: Omit<PlatformBoardRecord, 'createdAt'>
): Promise<void> {
  const id = sanitizeId(board.id || `board_${Date.now()}`);
  try {
    await setDoc(doc(db, 'platform_boards', id), {
      country: board.country.trim().slice(0, 100),
      name: board.name.trim().slice(0, 160),
      course: board.course.trim().slice(0, 140),
      syllabusVersion: board.syllabusVersion.trim().slice(0, 60),
      status: board.status,
      updatedBy: board.updatedBy.slice(0, 180),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `platform_boards/${id}`);
  }
}

export async function deletePlatformBoard(boardId: string): Promise<void> {
  const id = sanitizeId(boardId);
  try {
    await deleteDoc(doc(db, 'platform_boards', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `platform_boards/${id}`);
  }
}

export async function listAuditLogs(): Promise<AuditLogRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(50))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        actorUid: String(data.actorUid || ''),
        actorEmail: String(data.actorEmail || ''),
        actorRole: (data.actorRole as AppRole) || 'super_admin',
        action: String(data.action || ''),
        targetType: String(data.targetType || ''),
        targetId: String(data.targetId || ''),
        summary: String(data.summary || ''),
        createdAt: toIsoDate(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'audit_logs');
  }
}

export async function writeAuditLog(
  session: TrustedUserSession,
  action: string,
  targetType: string,
  targetId: string,
  summary: string
): Promise<void> {
  const id = sanitizeId(`log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  try {
    await setDoc(doc(db, 'audit_logs', id), {
      actorUid: session.uid,
      actorEmail: session.email.slice(0, 180) || 'staff@prepcard.app',
      actorRole: session.role,
      action: action.slice(0, 80),
      targetType: targetType.slice(0, 60),
      targetId: sanitizeId(targetId),
      summary: summary.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Do not interrupt primary UI flow if audit append is rejected
  }
}
