import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, DEFAULT_SCHOOL_ID, handleFirestoreError, OperationType } from '../lib/firebase';
import { buildDefaultNotificationPreference, DEFAULT_SUBJECTS } from '../data/defaultSchoolSeed';
import {
  AssignmentAttachment,
  AttendanceRecord,
  FeePayment,
  FeeReceipt,
  FeeReminder,
  HomeworkAssignment,
  Notice,
  NotificationDeliveryLog,
  NotificationPreference,
  ParentAccount,
  ParentQuery,
  ParentQueryCategory,
  ParentQueryStatus,
  ParentRecord,
  ParentVerificationRecord,
  PaymentGatewayOrder,
  QueryAssignment,
  QueryMessage,
  SchoolEvent,
  SchoolSection,
  StudentConcession,
  StudentEnrollment,
  StudentFeeAssignment,
  StudentFeeInstallment,
  StudentRecord,
  SubjectItem,
  TeacherClassAssignment,
  TeacherProfile,
  TeacherSubjectAssignment,
  UserNotification,
} from '../types/cms';
import { makeSafeId, writeAuditLog } from './cmsService';
import { makeBusinessCode as makePhase2BusinessCode } from './phase2Service';

function generateAlphaNum(length = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function makeTeacherCode(): string {
  return `TCH-${new Date().getFullYear()}-${generateAlphaNum(5)}`;
}

export function makeQueryCode(): string {
  return `QRY-${new Date().getFullYear()}-${generateAlphaNum(5)}`;
}

function chunkArray<T>(items: T[], size = 10): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function sortByTimestampDesc<T extends { createdAt?: unknown }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
    const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
    return bSec - aSec;
  });
}

function sortByTimestampAsc<T extends { createdAt?: unknown }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
    const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
    return aSec - bSec;
  });
}

// =========================================================================
// PHASE 4 SCHEMA MIGRATION RUNNER (Idempotent)
// =========================================================================

export async function runPhase4Migrations(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.email) return false;
  try {
    const migRef = doc(db, 'schemaMigrations', '004_phase4_teacher_parent_portal');
    const migSnap = await getDoc(migRef);
    if (migSnap.exists()) return false;

    const batch = writeBatch(db);

    const existingSubjects = await getDocs(
      query(collection(db, 'subjects'), where('schoolId', '==', DEFAULT_SCHOOL_ID), limit(3)),
    );
    if (existingSubjects.empty) {
      for (const subj of DEFAULT_SUBJECTS) {
        batch.set(doc(db, 'subjects', subj.id), {
          ...subj,
          createdAt: serverTimestamp(),
        });
      }
    }

    const attSettingsRef = doc(db, 'attendanceSettings', DEFAULT_SCHOOL_ID);
    const attSnap = await getDoc(attSettingsRef);
    if (attSnap.exists()) {
      const data = attSnap.data();
      if (data.lockTeacherEditAfterCutoff === undefined || !data.teacherEditCutoffTime) {
        batch.update(attSettingsRef, {
          lockTeacherEditAfterCutoff: Boolean(data.lockTeacherEditAfterCutoff),
          teacherEditCutoffTime: data.teacherEditCutoffTime || '17:00',
          updatedAt: serverTimestamp(),
        });
      }
    }

    batch.set(migRef, {
      schoolId: DEFAULT_SCHOOL_ID,
      version: '004',
      name: 'phase4_teacher_parent_portal',
      appliedByEmail: user.email,
      appliedAt: serverTimestamp(),
    });

    await batch.commit();
    return true;
  } catch {
    return false;
  }
}

// =========================================================================
// PROTECTED PORTAL UPLOADS & AUTHENTICATED DOWNLOADS
// =========================================================================

export type PortalUploadKind =
  | 'teacher-photo'
  | 'parent-photo'
  | 'academic-attachment'
  | 'query-attachment';

export async function uploadPortalFile(
  kind: PortalUploadKind,
  file: File,
): Promise<{
  docKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  secureUrl: string;
}> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required to upload files.');
  const token = await user.getIdToken();
  const form = new FormData();
  form.append('file', file);

  const resp = await fetch(`/api/portal-uploads/${kind}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || 'File upload rejected.');
  }
  return data;
}

export async function fetchPortalFileBlobUrl(secureUrl: string): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  const token = await user.getIdToken();
  const resp = await fetch(secureUrl, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!resp.ok) {
    throw new Error('Unable to load protected portal file.');
  }
  const blob = await resp.blob();
  return URL.createObjectURL(blob);
}

export async function deletePortalFileOnServer(docKey: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !docKey) return;
  const token = await user.getIdToken();
  await fetch(`/api/portal-files/${encodeURIComponent(docKey)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => undefined);
}

// =========================================================================
// SUBJECTS & ACADEMIC MAPPINGS
// =========================================================================

export async function listSubjects(): Promise<SubjectItem[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'subjects'), where('schoolId', '==', DEFAULT_SCHOOL_ID), limit(200)),
    );
    return snap.docs
      .map((d) => ({ ...(d.data() as Omit<SubjectItem, 'id'>), id: d.id }))
      .sort((a, b) => a.displayOrder - b.displayOrder);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'subjects');
  }
}

export async function saveSubject(subject: SubjectItem): Promise<void> {
  try {
    await setDoc(doc(db, 'subjects', subject.id), {
      schoolId: DEFAULT_SCHOOL_ID,
      name: subject.name.trim().slice(0, 120),
      code: subject.code.trim().toUpperCase().slice(0, 32),
      department: (subject.department || '').trim().slice(0, 80),
      applicableClasses: (subject.applicableClasses || []).slice(0, 30),
      description: (subject.description || '').trim().slice(0, 400),
      active: Boolean(subject.active),
      displayOrder: Number(subject.displayOrder) || 1,
      createdAt: subject.createdAt || serverTimestamp(),
    });
    await writeAuditLog('SAVE_SUBJECT', 'subjects', subject.id, `Saved subject ${subject.name} (${subject.code})`);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `subjects/${subject.id}`);
  }
}

export async function deleteSubject(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'subjects', id));
    await writeAuditLog('DELETE_SUBJECT', 'subjects', id, `Deleted subject ${id}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `subjects/${id}`);
  }
}

// =========================================================================
// TEACHER MANAGEMENT & RBAC SYNC
// =========================================================================

export async function listTeachers(): Promise<TeacherProfile[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'teachers'), where('schoolId', '==', DEFAULT_SCHOOL_ID), limit(300)),
    );
    return sortByTimestampDesc(
      snap.docs.map((d) => ({ ...(d.data() as Omit<TeacherProfile, 'id'>), id: d.id })),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'teachers');
  }
}

export async function listTeacherClassAssignments(teacherEmail?: string): Promise<TeacherClassAssignment[]> {
  try {
    const constraints = [where('schoolId', '==', DEFAULT_SCHOOL_ID)];
    if (teacherEmail) {
      constraints.push(where('teacherEmail', '==', teacherEmail.trim().toLowerCase()));
    }
    const snap = await getDocs(query(collection(db, 'teacherClassAssignments'), ...constraints, limit(500)));
    return snap.docs.map((d) => ({ ...(d.data() as Omit<TeacherClassAssignment, 'id'>), id: d.id }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'teacherClassAssignments');
  }
}

export async function listTeacherSubjectAssignments(teacherEmail?: string): Promise<TeacherSubjectAssignment[]> {
  try {
    const constraints = [where('schoolId', '==', DEFAULT_SCHOOL_ID)];
    if (teacherEmail) {
      constraints.push(where('teacherEmail', '==', teacherEmail.trim().toLowerCase()));
    }
    const snap = await getDocs(query(collection(db, 'teacherSubjectAssignments'), ...constraints, limit(500)));
    return snap.docs.map((d) => ({ ...(d.data() as Omit<TeacherSubjectAssignment, 'id'>), id: d.id }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'teacherSubjectAssignments');
  }
}

export async function syncTeacherToExpressServer(email: string, active: boolean): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const token = await user.getIdToken();
  const resp = await fetch('/api/staff-registry/sync-teacher', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      email: email.trim().toLowerCase(),
      schoolId: DEFAULT_SCHOOL_ID,
      active,
    }),
  });
  if (!resp.ok) {
    const data = await resp.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to sync teacher access with server RBAC.');
  }
}

export async function saveTeacherWithSync(params: {
  teacher: TeacherProfile;
  existingTeachers: TeacherProfile[];
  allSubjects: SubjectItem[];
  academicSession: string;
  isNew: boolean;
}): Promise<TeacherProfile> {
  const actorEmail = auth.currentUser?.email?.toLowerCase() || 'admin';
  const normalizedEmail = params.teacher.email.trim().toLowerCase();
  const normalizedCode = params.teacher.teacherCode.trim().toUpperCase();

  const duplicateEmail = params.existingTeachers.find(
    (t) => t.id !== params.teacher.id && t.email.toLowerCase() === normalizedEmail,
  );
  if (duplicateEmail) {
    throw new Error(`A teacher account with email ${normalizedEmail} already exists (${duplicateEmail.teacherCode}).`);
  }

  const duplicateCode = params.existingTeachers.find(
    (t) => t.id !== params.teacher.id && t.teacherCode.toUpperCase() === normalizedCode,
  );
  if (duplicateCode) {
    throw new Error(`Teacher ID ${normalizedCode} is already assigned to ${duplicateCode.fullName}.`);
  }

  const isActive = params.teacher.accountStatus === 'active';
  const cleanedClasses = Array.from(new Set(params.teacher.assignedClasses.map((c) => c.trim()).filter(Boolean))).slice(0, 30);
  const cleanedSections = Array.from(new Set(params.teacher.assignedSections.map((s) => s.trim()).filter(Boolean))).slice(0, 30);
  const cleanedSubjects = Array.from(new Set(params.teacher.assignedSubjects.map((s) => s.trim()).filter(Boolean))).slice(0, 40);
  const cleanedPerms = (params.teacher.permissions && params.teacher.permissions.length > 0
    ? params.teacher.permissions
    : ['teacher.portal', 'attendance.mark', 'homework.manage', 'queries.reply']
  ).slice(0, 30);

  // Check staffInvites collision with non-teacher roles
  const inviteSnap = await getDoc(doc(db, 'staffInvites', normalizedEmail));
  if (inviteSnap.exists()) {
    const invRole = inviteSnap.data()?.role;
    if (invRole && invRole !== 'teacher') {
      throw new Error(`Email ${normalizedEmail} is already registered as ${invRole} in Staff & Roles. Use a distinct email or update their role there.`);
    }
  }

  const payload: Record<string, unknown> = {
    schoolId: DEFAULT_SCHOOL_ID,
    teacherCode: normalizedCode,
    fullName: params.teacher.fullName.trim().slice(0, 120),
    photoUrl: (params.teacher.photoUrl || '').trim().slice(0, 500),
    email: normalizedEmail,
    mobileNumber: params.teacher.mobileNumber.trim().slice(0, 30),
    qualification: params.teacher.qualification.trim().slice(0, 160),
    designation: params.teacher.designation.trim().slice(0, 120),
    assignedSubjects: cleanedSubjects,
    assignedClasses: cleanedClasses,
    assignedSections: cleanedSections,
    joiningDate: params.teacher.joiningDate.trim().slice(0, 32),
    accountStatus: params.teacher.accountStatus,
    permissions: cleanedPerms,
    bio: (params.teacher.bio || '').trim().slice(0, 1000),
    updatedAt: serverTimestamp(),
  };
  if (params.isNew || !params.teacher.createdAt) {
    payload.createdAt = serverTimestamp();
  } else {
    payload.createdAt = params.teacher.createdAt;
  }

  try {
    await setDoc(doc(db, 'teachers', params.teacher.id), payload);

    await setDoc(doc(db, 'staffInvites', normalizedEmail), {
      email: normalizedEmail,
      name: params.teacher.fullName.trim().slice(0, 120),
      schoolId: DEFAULT_SCHOOL_ID,
      role: 'teacher',
      permissions: cleanedPerms,
      assignedClasses: cleanedClasses,
      taskPermissions: [],
      active: isActive,
      updatedBy: actorEmail,
      createdAt: inviteSnap.exists() ? inviteSnap.data().createdAt || serverTimestamp() : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Rebuild class & subject assignment links cleanly for this teacher
    const existingClassLinks = await listTeacherClassAssignments(normalizedEmail);
    const existingSubjLinks = await listTeacherSubjectAssignments(normalizedEmail);
    const batch = writeBatch(db);
    for (const link of existingClassLinks) {
      batch.delete(doc(db, 'teacherClassAssignments', link.id));
    }
    for (const link of existingSubjLinks) {
      batch.delete(doc(db, 'teacherSubjectAssignments', link.id));
    }

    const sectionsToLink = cleanedSections.length > 0 ? cleanedSections : ['A'];
    for (const clsName of cleanedClasses) {
      for (const secName of sectionsToLink) {
        const clsLinkId = makeSafeId('tccls');
        batch.set(doc(db, 'teacherClassAssignments', clsLinkId), {
          schoolId: DEFAULT_SCHOOL_ID,
          teacherDocId: params.teacher.id,
          teacherEmail: normalizedEmail,
          teacherName: params.teacher.fullName.trim().slice(0, 120),
          className: clsName,
          sectionName: secName,
          academicSession: params.academicSession,
          isClassTeacher: secName === 'A',
          active: isActive,
          createdAt: serverTimestamp(),
        });
      }
      for (const subjName of cleanedSubjects) {
        const matchedSubj = params.allSubjects.find((s) => s.name === subjName || s.code === subjName);
        const subjLinkId = makeSafeId('tcsub');
        batch.set(doc(db, 'teacherSubjectAssignments', subjLinkId), {
          schoolId: DEFAULT_SCHOOL_ID,
          teacherDocId: params.teacher.id,
          teacherEmail: normalizedEmail,
          teacherName: params.teacher.fullName.trim().slice(0, 120),
          subjectId: matchedSubj?.id || makeSafeId('subref'),
          subjectName: subjName.slice(0, 120),
          className: clsName,
          sectionName: sectionsToLink.join(', ').slice(0, 40),
          academicSession: params.academicSession,
          active: isActive,
          createdAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
    await syncTeacherToExpressServer(normalizedEmail, isActive);
    await writeAuditLog(
      params.isNew ? 'CREATE_TEACHER' : 'UPDATE_TEACHER',
      'teachers',
      params.teacher.id,
      `${params.isNew ? 'Created' : 'Updated'} teacher ${params.teacher.fullName} (${normalizedCode}, ${params.teacher.accountStatus})`,
    );

    return {
      ...params.teacher,
      email: normalizedEmail,
      teacherCode: normalizedCode,
      assignedClasses: cleanedClasses,
      assignedSections: cleanedSections,
      assignedSubjects: cleanedSubjects,
      permissions: cleanedPerms,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `teachers/${params.teacher.id}`);
  }
}

export async function toggleTeacherAccountStatus(teacher: TeacherProfile): Promise<'active' | 'inactive'> {
  const nextStatus = teacher.accountStatus === 'active' ? 'inactive' : 'active';
  const nextActive = nextStatus === 'active';
  const email = teacher.email.trim().toLowerCase();
  try {
    await updateDoc(doc(db, 'teachers', teacher.id), {
      accountStatus: nextStatus,
      updatedAt: serverTimestamp(),
    });
    const invSnap = await getDoc(doc(db, 'staffInvites', email));
    if (invSnap.exists() && invSnap.data()?.role === 'teacher') {
      await updateDoc(doc(db, 'staffInvites', email), {
        active: nextActive,
        updatedAt: serverTimestamp(),
      });
    }
    await syncTeacherToExpressServer(email, nextActive);
    await writeAuditLog(
      'TOGGLE_TEACHER_STATUS',
      'teachers',
      teacher.id,
      `Set teacher ${teacher.fullName} (${teacher.teacherCode}) account status to ${nextStatus}`,
    );
    return nextStatus;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `teachers/${teacher.id}`);
  }
}

export async function updateMyTeacherProfile(
  teacherDocId: string,
  patch: { mobileNumber: string; qualification: string; photoUrl?: string; bio?: string },
): Promise<void> {
  try {
    await updateDoc(doc(db, 'teachers', teacherDocId), {
      mobileNumber: patch.mobileNumber.trim().slice(0, 30),
      qualification: patch.qualification.trim().slice(0, 160),
      photoUrl: (patch.photoUrl || '').trim().slice(0, 500),
      bio: (patch.bio || '').trim().slice(0, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `teachers/${teacherDocId}`);
  }
}

// =========================================================================
// PARENT PORTAL ACCOUNT MANAGEMENT & REGISTRY SYNC
// =========================================================================

export async function listParentAccounts(): Promise<ParentAccount[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'parentAccounts'), where('schoolId', '==', DEFAULT_SCHOOL_ID), limit(500)),
    );
    return snap.docs.map((d) => ({ ...(d.data() as ParentAccount), id: d.id }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'parentAccounts');
  }
}

export async function listParentVerificationRecords(parentEmail?: string): Promise<ParentVerificationRecord[]> {
  try {
    const constraints = [where('schoolId', '==', DEFAULT_SCHOOL_ID)];
    if (parentEmail) {
      constraints.push(where('parentEmail', '==', parentEmail.trim().toLowerCase()));
    }
    const snap = await getDocs(query(collection(db, 'parentVerificationRecords'), ...constraints, limit(300)));
    return sortByTimestampDesc(
      snap.docs.map((d) => ({ ...(d.data() as Omit<ParentVerificationRecord, 'id'>), id: d.id })),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'parentVerificationRecords');
  }
}

export async function syncAllParentsToServer(
  parents: ParentRecord[],
  students: StudentRecord[],
): Promise<void> {
  const user = auth.currentUser;
  if (!user || parents.length === 0) return;
  const token = await user.getIdToken();
  const payload = parents.map((p) => {
    const matchedStudentIds = p.linkedStudentDocIds || [];
    return {
      email: p.email.trim().toLowerCase(),
      schoolId: DEFAULT_SCHOOL_ID,
      linkedStudentDocIds: matchedStudentIds,
      active: p.accountStatus === 'active',
    };
  });

  // Also ensure parentAccounts docs exist for active parents (best-effort)
  const existingAccs = await listParentAccounts().catch(() => [] as ParentAccount[]);
  const accMap = new Map(existingAccs.map((a) => [a.email.toLowerCase(), a]));
  const studentMap = new Map(students.map((s) => [s.id, s]));

  for (const p of parents) {
    const email = p.email.trim().toLowerCase();
    if (!email) continue;
    const linkedClasses = Array.from(
      new Set(
        (p.linkedStudentDocIds || [])
          .map((sid) => studentMap.get(sid)?.className)
          .filter((c): c is string => Boolean(c)),
      ),
    );
    const existing = accMap.get(email);
    if (!existing) {
      await setDoc(doc(db, 'parentAccounts', email), {
        schoolId: DEFAULT_SCHOOL_ID,
        parentDocId: p.id,
        email,
        fullName: p.fullName.slice(0, 120),
        contactNumber: p.contactNumber.slice(0, 30),
        alternateNumber: (p.alternateNumber || '').slice(0, 30),
        address: (p.address || '').slice(0, 500),
        contactVerified: Boolean(p.contactVerified),
        accountStatus: p.accountStatus,
        linkedStudentDocIds: (p.linkedStudentDocIds || []).slice(0, 20),
        linkedClassNames: linkedClasses.slice(0, 20),
        portalPermissions: ['parent.portal', 'attendance.view', 'fees.pay', 'homework.view', 'queries.submit'],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }
  }

  await fetch('/api/parent-registry/sync', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ parents: payload }),
  }).catch(() => undefined);
}

export async function syncSingleParentAccountAndServer(params: {
  parent: ParentRecord;
  students: StudentRecord[];
  verificationEvent?: {
    verificationType: ParentVerificationRecord['verificationType'];
    verified: boolean;
    notes?: string;
  };
}): Promise<void> {
  const actorEmail = auth.currentUser?.email?.toLowerCase() || 'admin';
  const email = params.parent.email.trim().toLowerCase();
  const studentMap = new Map(params.students.map((s) => [s.id, s]));
  const linkedClassNames = Array.from(
    new Set(
      (params.parent.linkedStudentDocIds || [])
        .map((sid) => studentMap.get(sid)?.className)
        .filter((c): c is string => Boolean(c)),
    ),
  ).slice(0, 20);

  const accRef = doc(db, 'parentAccounts', email);
  const existingAcc = await getDoc(accRef);

  await setDoc(accRef, {
    schoolId: DEFAULT_SCHOOL_ID,
    parentDocId: params.parent.id,
    email,
    fullName: params.parent.fullName.trim().slice(0, 120),
    contactNumber: params.parent.contactNumber.trim().slice(0, 30),
    alternateNumber: (params.parent.alternateNumber || '').trim().slice(0, 30),
    address: (params.parent.address || '').trim().slice(0, 500),
    ...(existingAcc.exists() && existingAcc.data()?.photoUrl ? { photoUrl: existingAcc.data().photoUrl } : {}),
    contactVerified: Boolean(params.parent.contactVerified),
    accountStatus: params.parent.accountStatus,
    linkedStudentDocIds: (params.parent.linkedStudentDocIds || []).slice(0, 20),
    linkedClassNames,
    portalPermissions: ['parent.portal', 'attendance.view', 'fees.pay', 'homework.view', 'queries.submit'],
    updatedByEmail: actorEmail,
    createdAt: existingAcc.exists() ? existingAcc.data()?.createdAt || serverTimestamp() : serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (params.verificationEvent) {
    await setDoc(doc(db, 'parentVerificationRecords', makeSafeId('pver')), {
      schoolId: DEFAULT_SCHOOL_ID,
      parentDocId: params.parent.id,
      parentEmail: email,
      verificationType: params.verificationEvent.verificationType,
      verified: params.verificationEvent.verified,
      notes: (params.verificationEvent.notes || '').slice(0, 400),
      verifiedByEmail: actorEmail,
      createdAt: serverTimestamp(),
    });
  }

  const user = auth.currentUser;
  if (user) {
    const token = await user.getIdToken();
    await fetch('/api/parent-registry/upsert', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        email,
        schoolId: DEFAULT_SCHOOL_ID,
        linkedStudentDocIds: params.parent.linkedStudentDocIds || [],
        active: params.parent.accountStatus === 'active',
      }),
    });
  }
}

export async function createNewParentWithAccount(params: {
  fullName: string;
  email: string;
  contactNumber: string;
  alternateNumber?: string;
  address: string;
  relationship: 'Father' | 'Mother' | 'Guardian';
  occupation?: string;
  accountStatus: 'active' | 'inactive' | 'pending_portal';
  contactVerified: boolean;
  linkedStudents: StudentRecord[];
  allStudents: StudentRecord[];
  existingParents: ParentRecord[];
}): Promise<ParentRecord> {
  const email = params.email.trim().toLowerCase();
  if (params.existingParents.some((p) => p.email.toLowerCase() === email)) {
    throw new Error(`A parent record already exists for ${email}. Edit or link students to the existing record instead.`);
  }

  const parentDocId = makeSafeId('par');
  const parentCode = makePhase2BusinessCode('PAR');
  const linkedStudentDocIds = params.linkedStudents.map((s) => s.id).slice(0, 20);

  const parentDoc: ParentRecord = {
    id: parentDocId,
    schoolId: DEFAULT_SCHOOL_ID,
    parentCode,
    fullName: params.fullName.trim().slice(0, 120),
    contactNumber: params.contactNumber.trim().slice(0, 30),
    alternateNumber: (params.alternateNumber || '').trim().slice(0, 30),
    email,
    address: params.address.trim().slice(0, 500),
    relationship: params.relationship,
    occupation: (params.occupation || '').trim().slice(0, 120),
    contactVerified: params.contactVerified,
    accountStatus: params.accountStatus,
    linkedStudentDocIds,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'parents', parentDocId), {
      ...parentDoc,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    for (const stu of params.linkedStudents) {
      batch.set(doc(db, 'studentGuardians', makeSafeId('sguard')), {
        schoolId: DEFAULT_SCHOOL_ID,
        studentDocId: stu.id,
        parentDocId,
        relationship: params.relationship,
        isPrimary: false,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();

    await syncSingleParentAccountAndServer({
      parent: parentDoc,
      students: params.allStudents,
      verificationEvent: {
        verificationType: params.accountStatus === 'active' ? 'portal_activated' : 'student_linked',
        verified: params.accountStatus === 'active' || params.contactVerified,
        notes: `Created parent account ${parentCode} linked to ${linkedStudentDocIds.length} student(s).`,
      },
    });

    await writeAuditLog(
      'CREATE_PARENT_ACCOUNT',
      'parents',
      parentDocId,
      `Created parent ${parentDoc.fullName} (${parentCode}, ${parentDoc.accountStatus})`,
    );

    return parentDoc;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `parents/${parentDocId}`);
  }
}

export async function updateMyParentProfile(params: {
  parentAccount: ParentAccount;
  fullName: string;
  contactNumber: string;
  alternateNumber?: string;
  address: string;
  occupation?: string;
  photoUrl?: string;
}): Promise<void> {
  const email = params.parentAccount.email.trim().toLowerCase();
  try {
    await updateDoc(doc(db, 'parentAccounts', email), {
      fullName: params.fullName.trim().slice(0, 120),
      contactNumber: params.contactNumber.trim().slice(0, 30),
      alternateNumber: (params.alternateNumber || '').trim().slice(0, 30),
      address: params.address.trim().slice(0, 500),
      photoUrl: (params.photoUrl || '').trim().slice(0, 500),
      updatedByEmail: email,
      updatedAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'parents', params.parentAccount.parentDocId), {
      fullName: params.fullName.trim().slice(0, 120),
      contactNumber: params.contactNumber.trim().slice(0, 30),
      alternateNumber: (params.alternateNumber || '').trim().slice(0, 30),
      address: params.address.trim().slice(0, 500),
      occupation: (params.occupation || '').trim().slice(0, 120),
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `parentAccounts/${email}`);
  }
}

// =========================================================================
// HOMEWORK & CLASS ASSIGNMENTS
// =========================================================================

export async function listHomeworkAllAdmin(): Promise<HomeworkAssignment[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'homeworkAssignments'), where('schoolId', '==', DEFAULT_SCHOOL_ID), limit(400)),
    );
    return sortByTimestampDesc(
      snap.docs.map((d) => ({ ...(d.data() as Omit<HomeworkAssignment, 'id'>), id: d.id })),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'homeworkAssignments');
  }
}

export async function listHomeworkForClasses(
  classNames: string[],
  publishedOnly: boolean,
): Promise<HomeworkAssignment[]> {
  const cleanClasses = Array.from(new Set(classNames.filter(Boolean)));
  if (cleanClasses.length === 0) return [];
  try {
    const all: HomeworkAssignment[] = [];
    for (const chunk of chunkArray(cleanClasses, 10)) {
      const constraints = [
        where('schoolId', '==', DEFAULT_SCHOOL_ID),
        where('className', 'in', chunk),
      ];
      if (publishedOnly) {
        constraints.push(where('status', '==', 'published'));
      }
      const snap = await getDocs(query(collection(db, 'homeworkAssignments'), ...constraints, limit(200)));
      snap.docs.forEach((d) => {
        all.push({ ...(d.data() as Omit<HomeworkAssignment, 'id'>), id: d.id });
      });
    }
    return sortByTimestampDesc(all);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'homeworkAssignments');
  }
}

export async function listAttachmentsForClasses(classNames: string[]): Promise<AssignmentAttachment[]> {
  const cleanClasses = Array.from(new Set(classNames.filter(Boolean)));
  if (cleanClasses.length === 0) return [];
  try {
    const all: AssignmentAttachment[] = [];
    for (const chunk of chunkArray(cleanClasses, 10)) {
      const snap = await getDocs(
        query(
          collection(db, 'assignmentAttachments'),
          where('schoolId', '==', DEFAULT_SCHOOL_ID),
          where('className', 'in', chunk),
          limit(300),
        ),
      );
      snap.docs.forEach((d) => {
        all.push({ ...(d.data() as Omit<AssignmentAttachment, 'id'>), id: d.id });
      });
    }
    return all;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'assignmentAttachments');
  }
}

export async function saveHomeworkAssignment(params: {
  item: Omit<HomeworkAssignment, 'createdByEmail' | 'createdByName' | 'createdAt' | 'updatedAt'> & {
    createdByEmail?: string;
    createdByName?: string;
    createdAt?: unknown;
  };
  isNew: boolean;
}): Promise<HomeworkAssignment> {
  const actorEmail = auth.currentUser?.email?.toLowerCase() || 'teacher';
  const actorName = auth.currentUser?.displayName || actorEmail.split('@')[0];
  const payload: Record<string, unknown> = {
    schoolId: DEFAULT_SCHOOL_ID,
    title: params.item.title.trim().slice(0, 180),
    itemType: params.item.itemType,
    academicSession: params.item.academicSession.trim().slice(0, 32),
    className: params.item.className.trim().slice(0, 80),
    sectionName: params.item.sectionName.trim().slice(0, 40) || 'All',
    subjectId: (params.item.subjectId || '').slice(0, 128),
    subjectName: params.item.subjectName.trim().slice(0, 120),
    description: params.item.description.trim().slice(0, 5000),
    instructions: (params.item.instructions || '').trim().slice(0, 3000),
    dueDate: params.item.dueDate.trim().slice(0, 32),
    status: params.item.status,
    attachmentCount: Number(params.item.attachmentCount) || 0,
    createdByEmail: params.item.createdByEmail || actorEmail,
    createdByName: (params.item.createdByName || actorName).slice(0, 120),
    createdAt: params.isNew || !params.item.createdAt ? serverTimestamp() : params.item.createdAt,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'homeworkAssignments', params.item.id), payload);
    if (params.item.status === 'published') {
      await setDoc(doc(db, 'notificationLogs', makeSafeId('notif')), {
        schoolId: DEFAULT_SCHOOL_ID,
        eventType: 'homework_published',
        title: `${params.item.itemType === 'homework' ? 'Homework' : 'Assignment'}: ${params.item.title.slice(0, 90)}`,
        message: `${params.item.className} (${params.item.sectionName}) · ${params.item.subjectName} · Due ${params.item.dueDate}`,
        targetRoles: ['super_admin', 'school_admin', 'teacher', 'parent'],
        entityType: 'homeworkAssignments',
        entityId: params.item.id,
        deliveryChannel: 'in_app',
        externalDelivered: false,
        readByUids: [],
        createdAt: serverTimestamp(),
      }).catch(() => undefined);
    }
    return {
      ...(payload as Omit<HomeworkAssignment, 'id'>),
      id: params.item.id,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `homeworkAssignments/${params.item.id}`);
  }
}

export async function addHomeworkAttachment(params: {
  homework: HomeworkAssignment;
  file: File;
}): Promise<AssignmentAttachment> {
  const actorEmail = auth.currentUser?.email?.toLowerCase() || 'teacher';
  const uploaded = await uploadPortalFile('academic-attachment', params.file);
  const id = makeSafeId('hwatt');
  const record: Omit<AssignmentAttachment, 'id'> = {
    schoolId: DEFAULT_SCHOOL_ID,
    homeworkId: params.homework.id,
    className: params.homework.className,
    fileName: uploaded.fileName,
    docKey: uploaded.docKey,
    secureUrl: uploaded.secureUrl,
    mimeType: uploaded.mimeType,
    sizeBytes: uploaded.sizeBytes,
    uploadedByEmail: actorEmail,
  };
  try {
    await setDoc(doc(db, 'assignmentAttachments', id), {
      ...record,
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'homeworkAssignments', params.homework.id), {
      attachmentCount: (params.homework.attachmentCount || 0) + 1,
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
    return { id, ...record };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `assignmentAttachments/${id}`);
  }
}

export async function deleteHomeworkAttachment(att: AssignmentAttachment): Promise<void> {
  try {
    await deleteDoc(doc(db, 'assignmentAttachments', att.id));
    await deletePortalFileOnServer(att.docKey);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `assignmentAttachments/${att.id}`);
  }
}

export async function deleteHomeworkAssignment(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'homeworkAssignments', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `homeworkAssignments/${id}`);
  }
}

// =========================================================================
// PARENT QUERIES & COMMUNICATION THREADS
// =========================================================================

export async function listQueriesForAdmin(): Promise<ParentQuery[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'parentQueries'), where('schoolId', '==', DEFAULT_SCHOOL_ID), limit(400)),
    );
    return sortByTimestampDesc(
      snap.docs.map((d) => ({ ...(d.data() as Omit<ParentQuery, 'id'>), id: d.id })),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'parentQueries');
  }
}

export async function listQueriesForTeacher(teacherEmail: string): Promise<ParentQuery[]> {
  const email = teacherEmail.trim().toLowerCase();
  try {
    const snap = await getDocs(
      query(
        collection(db, 'parentQueries'),
        where('schoolId', '==', DEFAULT_SCHOOL_ID),
        where('assignedToEmail', '==', email),
        limit(300),
      ),
    );
    return sortByTimestampDesc(
      snap.docs.map((d) => ({ ...(d.data() as Omit<ParentQuery, 'id'>), id: d.id })),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'parentQueries');
  }
}

export async function listQueriesForParent(parentEmail: string): Promise<ParentQuery[]> {
  const email = parentEmail.trim().toLowerCase();
  try {
    const snap = await getDocs(
      query(
        collection(db, 'parentQueries'),
        where('schoolId', '==', DEFAULT_SCHOOL_ID),
        where('parentEmail', '==', email),
        limit(200),
      ),
    );
    return sortByTimestampDesc(
      snap.docs.map((d) => ({ ...(d.data() as Omit<ParentQuery, 'id'>), id: d.id })),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'parentQueries');
  }
}

export async function listQueryMessages(params: {
  queryId: string;
  viewerRole: 'admin' | 'teacher' | 'parent';
  viewerEmail: string;
}): Promise<QueryMessage[]> {
  const email = params.viewerEmail.trim().toLowerCase();
  try {
    const constraints = [
      where('schoolId', '==', DEFAULT_SCHOOL_ID),
      where('queryId', '==', params.queryId),
    ];
    if (params.viewerRole === 'parent') {
      constraints.push(where('parentEmail', '==', email));
    } else if (params.viewerRole === 'teacher') {
      constraints.push(where('assignedTeacherEmail', '==', email));
    }
    const snap = await getDocs(query(collection(db, 'queryMessages'), ...constraints, limit(200)));
    return sortByTimestampAsc(
      snap.docs.map((d) => ({ ...(d.data() as Omit<QueryMessage, 'id'>), id: d.id })),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'queryMessages');
  }
}

export async function listQueryAssignments(queryId: string): Promise<QueryAssignment[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'queryAssignments'),
        where('schoolId', '==', DEFAULT_SCHOOL_ID),
        where('queryId', '==', queryId),
        limit(50),
      ),
    );
    return sortByTimestampDesc(
      snap.docs.map((d) => ({ ...(d.data() as Omit<QueryAssignment, 'id'>), id: d.id })),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'queryAssignments');
  }
}

export async function createParentQuery(params: {
  parentAccount: ParentAccount;
  student: StudentRecord;
  category: ParentQueryCategory;
  subject: string;
  description: string;
  attachmentFile?: File | null;
}): Promise<ParentQuery> {
  const email = params.parentAccount.email.trim().toLowerCase();
  const id = makeSafeId('pqry');
  const queryCode = makeQueryCode();

  let attachmentMeta:
    | { docKey: string; fileName: string; secureUrl: string }
    | undefined;
  if (params.attachmentFile) {
    attachmentMeta = await uploadPortalFile('query-attachment', params.attachmentFile);
  }

  const record: Record<string, unknown> = {
    schoolId: DEFAULT_SCHOOL_ID,
    queryCode,
    parentDocId: params.parentAccount.parentDocId,
    parentEmail: email,
    parentName: params.parentAccount.fullName.slice(0, 120),
    studentDocId: params.student.id,
    studentId: params.student.studentId,
    studentName: params.student.fullName.slice(0, 120),
    className: params.student.className.slice(0, 80),
    sectionName: params.student.sectionName.slice(0, 40),
    category: params.category,
    subject: params.subject.trim().slice(0, 200),
    description: params.description.trim().slice(0, 4000),
    status: 'submitted',
    ...(attachmentMeta
      ? {
          attachmentDocKey: attachmentMeta.docKey,
          attachmentFileName: attachmentMeta.fileName,
          attachmentSecureUrl: attachmentMeta.secureUrl,
        }
      : {}),
    lastMessageAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'parentQueries', id), record);

    await setDoc(doc(db, 'notificationLogs', makeSafeId('notif')), {
      schoolId: DEFAULT_SCHOOL_ID,
      eventType: 'parent_query_created',
      title: `New Parent Query (${params.category}): ${queryCode}`,
      message: `${params.parentAccount.fullName} regarding ${params.student.fullName} (${params.student.className}): ${params.subject.trim().slice(0, 140)}`,
      targetRoles: ['super_admin', 'school_admin', 'admission_officer'],
      entityType: 'parentQueries',
      entityId: id,
      deliveryChannel: 'in_app',
      externalDelivered: false,
      readByUids: [],
      createdAt: serverTimestamp(),
    }).catch(() => undefined);

    return {
      ...(record as Omit<ParentQuery, 'id'>),
      id,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `parentQueries/${id}`);
  }
}

export async function assignParentQuery(params: {
  queryItem: ParentQuery;
  assignedToEmail: string;
  assignedToName: string;
  note?: string;
}): Promise<void> {
  const actorEmail = auth.currentUser?.email?.toLowerCase() || 'admin';
  const targetEmail = params.assignedToEmail.trim().toLowerCase();
  const targetName = params.assignedToName.trim().slice(0, 120);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'parentQueries', params.queryItem.id), {
      assignedToEmail: targetEmail,
      assignedToName: targetName,
      status: params.queryItem.status === 'submitted' ? 'under_review' : params.queryItem.status,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'queryAssignments', makeSafeId('qasg')), {
      schoolId: DEFAULT_SCHOOL_ID,
      queryId: params.queryItem.id,
      queryCode: params.queryItem.queryCode,
      assignedToEmail: targetEmail,
      assignedToName: targetName,
      assignedByEmail: actorEmail,
      note: (params.note || '').trim().slice(0, 400),
      createdAt: serverTimestamp(),
    });

    const existingMsgs = await getDocs(
      query(
        collection(db, 'queryMessages'),
        where('schoolId', '==', DEFAULT_SCHOOL_ID),
        where('queryId', '==', params.queryItem.id),
        limit(200),
      ),
    );
    existingMsgs.docs.forEach((mDoc) => {
      batch.update(mDoc.ref, { assignedTeacherEmail: targetEmail });
    });

    batch.set(doc(db, 'userNotifications', makeSafeId('unotif')), {
      schoolId: DEFAULT_SCHOOL_ID,
      recipientEmail: targetEmail,
      recipientRole: 'teacher',
      eventType: 'parent_query_assigned',
      title: `Query Assigned: ${params.queryItem.queryCode}`,
      message: `${params.queryItem.category} query for ${params.queryItem.studentName} (${params.queryItem.className}) was assigned to you.`,
      entityType: 'parentQueries',
      entityId: params.queryItem.id,
      linkTab: 'queries',
      isRead: false,
      deliveryChannel: 'in_app',
      externalDelivered: false,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `parentQueries/${params.queryItem.id}`);
  }
}

export async function updateParentQueryStatus(
  queryItem: ParentQuery,
  status: ParentQueryStatus,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'parentQueries', queryItem.id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `parentQueries/${queryItem.id}`);
  }
}

export async function addQueryReply(params: {
  queryItem: ParentQuery;
  senderRole: 'parent' | 'teacher' | 'admin';
  senderName: string;
  message: string;
  nextStatus?: ParentQueryStatus;
  attachmentFile?: File | null;
}): Promise<void> {
  const actorEmail = auth.currentUser?.email?.toLowerCase() || '';
  if (!actorEmail) throw new Error('Authentication required.');

  let attachmentMeta:
    | { docKey: string; fileName: string; secureUrl: string }
    | undefined;
  if (params.attachmentFile) {
    attachmentMeta = await uploadPortalFile('query-attachment', params.attachmentFile);
  }

  const msgId = makeSafeId('qmsg');
  const nextStatus: ParentQueryStatus =
    params.nextStatus ||
    (params.senderRole === 'parent'
      ? 'under_review'
      : params.queryItem.status === 'submitted' || params.queryItem.status === 'under_review'
        ? 'responded'
        : params.queryItem.status);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'queryMessages', msgId), {
      schoolId: DEFAULT_SCHOOL_ID,
      queryId: params.queryItem.id,
      parentEmail: params.queryItem.parentEmail.toLowerCase(),
      assignedTeacherEmail: params.queryItem.assignedToEmail
        ? params.queryItem.assignedToEmail.toLowerCase()
        : '',
      senderRole: params.senderRole,
      senderEmail: actorEmail,
      senderName: params.senderName.trim().slice(0, 120),
      message: params.message.trim().slice(0, 3000),
      ...(attachmentMeta
        ? {
            attachmentDocKey: attachmentMeta.docKey,
            attachmentFileName: attachmentMeta.fileName,
            attachmentSecureUrl: attachmentMeta.secureUrl,
          }
        : {}),
      createdAt: serverTimestamp(),
    });

    batch.update(doc(db, 'parentQueries', params.queryItem.id), {
      status: nextStatus,
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (params.senderRole === 'admin' || params.senderRole === 'teacher') {
      batch.set(doc(db, 'userNotifications', makeSafeId('unotif')), {
        schoolId: DEFAULT_SCHOOL_ID,
        recipientEmail: params.queryItem.parentEmail.toLowerCase(),
        recipientRole: 'parent',
        eventType: 'parent_query_replied',
        title: `Reply on Query ${params.queryItem.queryCode}`,
        message: `${params.senderName}: ${params.message.trim().slice(0, 180)}`,
        entityType: 'parentQueries',
        entityId: params.queryItem.id,
        linkTab: 'communication',
        isRead: false,
        deliveryChannel: 'in_app',
        externalDelivered: false,
        createdAt: serverTimestamp(),
      });
    } else if (params.queryItem.assignedToEmail) {
      batch.set(doc(db, 'userNotifications', makeSafeId('unotif')), {
        schoolId: DEFAULT_SCHOOL_ID,
        recipientEmail: params.queryItem.assignedToEmail.toLowerCase(),
        recipientRole: 'teacher',
        eventType: 'parent_query_replied',
        title: `Parent Reply: ${params.queryItem.queryCode}`,
        message: `${params.senderName}: ${params.message.trim().slice(0, 180)}`,
        entityType: 'parentQueries',
        entityId: params.queryItem.id,
        linkTab: 'queries',
        isRead: false,
        deliveryChannel: 'in_app',
        externalDelivered: false,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `queryMessages/${msgId}`);
  }
}

// =========================================================================
// USER NOTIFICATION CENTER & PREFERENCES
// =========================================================================

export async function listMyUserNotifications(email: string): Promise<UserNotification[]> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'userNotifications'),
        where('schoolId', '==', DEFAULT_SCHOOL_ID),
        where('recipientEmail', '==', cleanEmail),
        limit(120),
      ),
    );
    return sortByTimestampDesc(
      snap.docs.map((d) => ({ ...(d.data() as Omit<UserNotification, 'id'>), id: d.id })),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'userNotifications');
  }
}

export async function markUserNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'userNotifications', notificationId), { isRead: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `userNotifications/${notificationId}`);
  }
}

export async function loadMyNotificationPreferences(email: string): Promise<NotificationPreference> {
  const cleanEmail = email.trim().toLowerCase();
  try {
    const snap = await getDoc(doc(db, 'notificationPreferences', cleanEmail));
    if (snap.exists()) {
      return snap.data() as NotificationPreference;
    }
    return buildDefaultNotificationPreference(cleanEmail);
  } catch {
    return buildDefaultNotificationPreference(cleanEmail);
  }
}

export async function saveMyNotificationPreferences(prefs: NotificationPreference): Promise<void> {
  const cleanEmail = prefs.email.trim().toLowerCase();
  try {
    await setDoc(doc(db, 'notificationPreferences', cleanEmail), {
      ...prefs,
      schoolId: DEFAULT_SCHOOL_ID,
      email: cleanEmail,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `notificationPreferences/${cleanEmail}`);
  }
}

export async function listMyNotificationDeliveryLogs(email: string): Promise<NotificationDeliveryLog[]> {
  const cleanEmail = email.trim().toLowerCase();
  try {
    const snap = await getDocs(
      query(
        collection(db, 'notificationDeliveryLogs'),
        where('schoolId', '==', DEFAULT_SCHOOL_ID),
        where('recipientEmail', '==', cleanEmail),
        limit(50),
      ),
    );
    return sortByTimestampDesc(
      snap.docs.map((d) => ({ ...(d.data() as Omit<NotificationDeliveryLog, 'id'>), id: d.id })),
    );
  } catch {
    return [];
  }
}

// =========================================================================
// PARENT PORTAL SCOPED DATA LOADERS (Zero Cross-Family Access)
// =========================================================================

export async function listLinkedStudentsByIds(studentDocIds: string[]): Promise<StudentRecord[]> {
  const cleanIds = Array.from(new Set(studentDocIds.filter(Boolean))).slice(0, 20);
  if (cleanIds.length === 0) return [];
  try {
    const snaps = await Promise.all(cleanIds.map((sid) => getDoc(doc(db, 'students', sid))));
    return snaps
      .filter((s) => s.exists())
      .map((s) => ({ ...(s.data() as Omit<StudentRecord, 'id'>), id: s.id }));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'students');
  }
}

async function listByStudentIds<T>(colName: string, studentDocIds: string[], maxPerChunk = 300): Promise<T[]> {
  const cleanIds = Array.from(new Set(studentDocIds.filter(Boolean))).slice(0, 20);
  if (cleanIds.length === 0) return [];
  try {
    const all: T[] = [];
    for (const chunk of chunkArray(cleanIds, 10)) {
      const snap = await getDocs(
        query(
          collection(db, colName),
          where('schoolId', '==', DEFAULT_SCHOOL_ID),
          where('studentDocId', 'in', chunk),
          limit(maxPerChunk),
        ),
      );
      snap.docs.forEach((d) => all.push({ ...(d.data() as T), id: d.id }));
    }
    return all;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colName);
  }
}

export async function listParentEnrollments(studentDocIds: string[]): Promise<StudentEnrollment[]> {
  return listByStudentIds<StudentEnrollment>('studentEnrollments', studentDocIds, 150);
}

export async function listParentAttendanceRecords(studentDocIds: string[]): Promise<AttendanceRecord[]> {
  const rows = await listByStudentIds<AttendanceRecord>('attendanceRecords', studentDocIds, 500);
  return [...rows].sort((a, b) => b.attendanceDate.localeCompare(a.attendanceDate));
}

export async function listParentFeeBundle(studentDocIds: string[]): Promise<{
  assignments: StudentFeeAssignment[];
  installments: StudentFeeInstallment[];
  payments: FeePayment[];
  receipts: FeeReceipt[];
  concessions: StudentConcession[];
  reminders: FeeReminder[];
  gatewayOrders: PaymentGatewayOrder[];
}> {
  const [assignments, installments, payments, receipts, concessions, reminders] = await Promise.all([
    listByStudentIds<StudentFeeAssignment>('studentFeeAssignments', studentDocIds, 100),
    listByStudentIds<StudentFeeInstallment>('studentFeeInstallments', studentDocIds, 300),
    listByStudentIds<FeePayment>('feePayments', studentDocIds, 200),
    listByStudentIds<FeeReceipt>('feeReceipts', studentDocIds, 200),
    listByStudentIds<StudentConcession>('studentConcessions', studentDocIds, 100),
    listByStudentIds<FeeReminder>('feeReminders', studentDocIds, 100),
  ]);

  let gatewayOrders: PaymentGatewayOrder[] = [];
  const email = auth.currentUser?.email?.toLowerCase();
  if (email && studentDocIds.length > 0) {
    try {
      const cleanIds = Array.from(new Set(studentDocIds.filter(Boolean))).slice(0, 20);
      for (const chunk of chunkArray(cleanIds, 10)) {
        const snap = await getDocs(
          query(
            collection(db, 'paymentGatewayOrders'),
            where('schoolId', '==', DEFAULT_SCHOOL_ID),
            where('createdByEmail', '==', email),
            where('studentDocId', 'in', chunk),
            limit(100),
          ),
        );
        snap.docs.forEach((d) =>
          gatewayOrders.push({ ...(d.data() as Omit<PaymentGatewayOrder, 'id'>), id: d.id }),
        );
      }
      gatewayOrders = sortByTimestampDesc(gatewayOrders);
    } catch {
      gatewayOrders = [];
    }
  }

  return {
    assignments,
    installments: [...installments].sort((a, b) => a.installmentNumber - b.installmentNumber),
    payments: sortByTimestampDesc(payments),
    receipts: sortByTimestampDesc(receipts),
    concessions: sortByTimestampDesc(concessions),
    reminders: sortByTimestampDesc(reminders),
    gatewayOrders,
  };
}

export async function listPublishedNotices(): Promise<Notice[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'notices'),
        where('schoolId', '==', DEFAULT_SCHOOL_ID),
        where('status', '==', 'published'),
        limit(100),
      ),
    );
    return snap.docs
      .map((d) => ({ ...(d.data() as Omit<Notice, 'id'>), id: d.id }))
      .sort((a, b) => b.noticeDate.localeCompare(a.noticeDate));
  } catch {
    return [];
  }
}

export async function listPublishedEvents(): Promise<SchoolEvent[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'events'),
        where('schoolId', '==', DEFAULT_SCHOOL_ID),
        where('published', '==', true),
        limit(100),
      ),
    );
    return snap.docs
      .map((d) => ({ ...(d.data() as Omit<SchoolEvent, 'id'>), id: d.id }))
      .sort((a, b) => b.eventDate.localeCompare(a.eventDate));
  } catch {
    return [];
  }
}

export async function listSchoolSectionsForPortal(): Promise<SchoolSection[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'schoolSections'), where('schoolId', '==', DEFAULT_SCHOOL_ID), limit(200)),
    );
    return snap.docs.map((d) => ({ ...(d.data() as Omit<SchoolSection, 'id'>), id: d.id }));
  } catch {
    return [];
  }
}
