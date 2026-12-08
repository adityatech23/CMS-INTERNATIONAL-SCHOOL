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
import {
  DEFAULT_ATTENDANCE_SETTINGS,
  DEFAULT_FEE_CATEGORIES,
  DEFAULT_FEE_DISCOUNTS,
  DEFAULT_PAYMENT_SETTINGS,
} from '../data/defaultSchoolSeed';
import { calculatePercentPaise, formatPaise, sumPaise } from '../lib/moneyUtils';
import {
  AttendanceAuditLog,
  AttendanceCorrection,
  AttendanceRecord,
  AttendanceSettings,
  AttendanceStatus,
  FeeAdjustment,
  FeeAssignmentStatus,
  FeeCategory,
  FeeDiscount,
  FeePayment,
  FeePaymentMethod,
  FeeReceipt,
  FeeRefund,
  FeeReminder,
  FeeStructure,
  FeeStructureItem,
  FinancialAuditLog,
  InstallmentStatus,
  PaymentAllocation,
  PaymentGatewayEvent,
  PaymentGatewayOrder,
  PaymentSettings,
  StudentConcession,
  StudentFeeAssignment,
  StudentFeeInstallment,
  StudentRecord,
  UserRole,
} from '../types/cms';
import { makeSafeId, writeAuditLog } from './cmsService';

function makeBusinessCode(prefix: 'PAY' | 'RCPT' | 'ORD' | 'CAT'): string {
  const year = new Date().getFullYear();
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${year}-${suffix}`;
}

export function sanitizeIdSegment(val: string): string {
  return val.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48) || 'x';
}

export function makeAttendanceRecordId(
  academicSession: string,
  attendanceDate: string,
  studentDocId: string,
): string {
  return `${DEFAULT_SCHOOL_ID}__${sanitizeIdSegment(academicSession)}__${sanitizeIdSegment(attendanceDate)}__${sanitizeIdSegment(studentDocId)}`;
}

export function makeAssignmentId(
  academicSession: string,
  studentDocId: string,
  feeStructureId: string,
): string {
  return `${DEFAULT_SCHOOL_ID}__${sanitizeIdSegment(academicSession)}__${sanitizeIdSegment(studentDocId)}__${sanitizeIdSegment(feeStructureId)}`;
}

async function listSchoolCollection<T>(colName: string, maxItems = 500): Promise<T[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, colName),
        where('schoolId', '==', DEFAULT_SCHOOL_ID),
        limit(maxItems),
      ),
    );
    return snap.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colName);
  }
}

function sortByTimestampDesc<T extends { createdAt?: unknown }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
    const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
    return bSec - aSec;
  });
}

async function writeFinancialAudit(
  action: string,
  entityType: string,
  entityId: string,
  amountPaise: number,
  summary: string,
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const id = makeSafeId('faud');
  await setDoc(doc(db, 'financialAuditLogs', id), {
    schoolId: DEFAULT_SCHOOL_ID,
    actorUid: user.uid,
    actorEmail: (user.email || user.uid).toLowerCase(),
    action: action.slice(0, 80),
    entityType: entityType.slice(0, 80),
    entityId: entityId.slice(0, 240),
    amountPaise: Math.max(0, Math.round(amountPaise)),
    summary: summary.slice(0, 400),
    createdAt: serverTimestamp(),
  });
}

async function dispatchPlatformNotification(payload: {
  eventType:
    | 'attendance_absent'
    | 'attendance_late'
    | 'attendance_pending'
    | 'attendance_correction'
    | 'fee_payment_received'
    | 'fee_overdue_reminder'
    | 'concession_requested'
    | 'concession_approved';
  title: string;
  message: string;
  targetRoles: string[];
  entityType: string;
  entityId: string;
  tryExternalDispatch?: boolean;
}): Promise<boolean> {
  let externalDelivered = false;
  let deliveryChannel: 'in_app' | 'email_webhook' = 'in_app';

  if (payload.tryExternalDispatch && auth.currentUser) {
    try {
      const token = await auth.currentUser.getIdToken();
      const resp = await fetch('/api/notifications/dispatch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          eventType: payload.eventType,
          title: payload.title,
          message: payload.message,
        }),
      });
      if (resp.ok) {
        const resJson = (await resp.json()) as { externalDelivered?: boolean };
        if (resJson.externalDelivered) {
          externalDelivered = true;
          deliveryChannel = 'email_webhook';
        }
      }
    } catch {
      externalDelivered = false;
    }
  }

  try {
    await setDoc(doc(db, 'notificationLogs', makeSafeId('notif')), {
      schoolId: DEFAULT_SCHOOL_ID,
      eventType: payload.eventType,
      title: payload.title.slice(0, 160),
      message: payload.message.slice(0, 600),
      targetRoles: payload.targetRoles.slice(0, 10),
      entityType: payload.entityType,
      entityId: payload.entityId,
      deliveryChannel,
      externalDelivered,
      readByUids: [],
      createdAt: serverTimestamp(),
    });
  } catch {
    // non-fatal
  }

  return externalDelivered;
}

// --- Idempotent Phase 3 Migration Runner ---
export async function runPhase3Migrations(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.email) return false;
  try {
    const mig3Ref = doc(db, 'schemaMigrations', '003_phase3_attendance_fees');
    const mig3Snap = await getDoc(mig3Ref);
    if (mig3Snap.exists()) {
      return false;
    }

    const batch = writeBatch(db);

    const attSettingsRef = doc(db, 'attendanceSettings', DEFAULT_SCHOOL_ID);
    const attSettingsSnap = await getDoc(attSettingsRef);
    if (!attSettingsSnap.exists()) {
      batch.set(attSettingsRef, {
        ...DEFAULT_ATTENDANCE_SETTINGS,
        updatedAt: serverTimestamp(),
      });
    }

    const paySettingsRef = doc(db, 'paymentSettings', DEFAULT_SCHOOL_ID);
    const paySettingsSnap = await getDoc(paySettingsRef);
    if (!paySettingsSnap.exists()) {
      batch.set(paySettingsRef, {
        ...DEFAULT_PAYMENT_SETTINGS,
        updatedAt: serverTimestamp(),
      });
    }

    const existingCats = await getDocs(
      query(collection(db, 'feeCategories'), where('schoolId', '==', DEFAULT_SCHOOL_ID), limit(3)),
    );
    if (existingCats.empty) {
      for (const cat of DEFAULT_FEE_CATEGORIES) {
        batch.set(doc(db, 'feeCategories', cat.id), { ...cat, createdAt: serverTimestamp() });
      }
    }

    const existingDiscounts = await getDocs(
      query(collection(db, 'feeDiscounts'), where('schoolId', '==', DEFAULT_SCHOOL_ID), limit(3)),
    );
    if (existingDiscounts.empty) {
      for (const d of DEFAULT_FEE_DISCOUNTS) {
        batch.set(doc(db, 'feeDiscounts', d.id), { ...d, createdAt: serverTimestamp() });
      }
    }

    batch.set(mig3Ref, {
      schoolId: DEFAULT_SCHOOL_ID,
      version: '003',
      name: 'phase3_attendance_fees',
      appliedByEmail: user.email,
      appliedAt: serverTimestamp(),
    });

    await batch.commit();
    await writeAuditLog(
      'MIGRATION',
      'schemaMigrations',
      '003_phase3_attendance_fees',
      'Applied Phase 3 Attendance & Fees Management schema migration and default configurations.',
    );
    return true;
  } catch (err) {
    console.warn('Phase 3 migration skipped or deferred:', err);
    return false;
  }
}

// =========================================================================
// MODULE 1: ATTENDANCE MANAGEMENT SYSTEM SERVICES
// =========================================================================

export async function loadAttendanceSettings(): Promise<AttendanceSettings> {
  try {
    const snap = await getDoc(doc(db, 'attendanceSettings', DEFAULT_SCHOOL_ID));
    if (snap.exists()) return snap.data() as AttendanceSettings;
    return DEFAULT_ATTENDANCE_SETTINGS;
  } catch {
    return DEFAULT_ATTENDANCE_SETTINGS;
  }
}

export async function saveAttendanceSettings(settings: AttendanceSettings): Promise<void> {
  try {
    await setDoc(doc(db, 'attendanceSettings', DEFAULT_SCHOOL_ID), {
      ...settings,
      schoolId: DEFAULT_SCHOOL_ID,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      'SAVE_SETTINGS',
      'attendanceSettings',
      DEFAULT_SCHOOL_ID,
      'Updated attendance cutoff and notification preferences.',
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `attendanceSettings/${DEFAULT_SCHOOL_ID}`);
  }
}

export async function listAttendanceRecordsForRole(
  role: UserRole,
  assignedClasses: string[],
  maxItems = 800,
): Promise<AttendanceRecord[]> {
  if (role === 'teacher') {
    const cleanClasses = assignedClasses.filter(Boolean);
    if (cleanClasses.length === 0) return [];
    const results: AttendanceRecord[] = [];
    for (let i = 0; i < cleanClasses.length; i += 10) {
      const chunk = cleanClasses.slice(i, i + 10);
      try {
        const snap = await getDocs(
          query(
            collection(db, 'attendanceRecords'),
            where('schoolId', '==', DEFAULT_SCHOOL_ID),
            where('className', 'in', chunk),
            limit(maxItems),
          ),
        );
        results.push(...snap.docs.map((d) => ({ ...(d.data() as AttendanceRecord), id: d.id })));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'attendanceRecords');
      }
    }
    return results.sort((a, b) => b.attendanceDate.localeCompare(a.attendanceDate));
  }
  const all = await listSchoolCollection<AttendanceRecord>('attendanceRecords', maxItems);
  return all.sort((a, b) => b.attendanceDate.localeCompare(a.attendanceDate));
}

export async function listAttendanceCorrectionsForRole(
  role: UserRole,
  assignedClasses: string[],
): Promise<AttendanceCorrection[]> {
  if (role === 'teacher') {
    const cleanClasses = assignedClasses.filter(Boolean);
    if (cleanClasses.length === 0) return [];
    const results: AttendanceCorrection[] = [];
    for (let i = 0; i < cleanClasses.length; i += 10) {
      const chunk = cleanClasses.slice(i, i + 10);
      try {
        const snap = await getDocs(
          query(
            collection(db, 'attendanceCorrections'),
            where('schoolId', '==', DEFAULT_SCHOOL_ID),
            where('className', 'in', chunk),
            limit(300),
          ),
        );
        results.push(...snap.docs.map((d) => ({ ...(d.data() as AttendanceCorrection), id: d.id })));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'attendanceCorrections');
      }
    }
    return sortByTimestampDesc(results);
  }
  return sortByTimestampDesc(await listSchoolCollection<AttendanceCorrection>('attendanceCorrections', 400));
}

export async function listAttendanceAuditLogsForRole(
  role: UserRole,
  assignedClasses: string[],
): Promise<AttendanceAuditLog[]> {
  if (role === 'teacher') {
    const cleanClasses = assignedClasses.filter(Boolean);
    if (cleanClasses.length === 0) return [];
    const results: AttendanceAuditLog[] = [];
    for (let i = 0; i < cleanClasses.length; i += 10) {
      const chunk = cleanClasses.slice(i, i + 10);
      try {
        const snap = await getDocs(
          query(
            collection(db, 'attendanceAuditLogs'),
            where('schoolId', '==', DEFAULT_SCHOOL_ID),
            where('className', 'in', chunk),
            limit(200),
          ),
        );
        results.push(...snap.docs.map((d) => ({ ...(d.data() as AttendanceAuditLog), id: d.id })));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'attendanceAuditLogs');
      }
    }
    return sortByTimestampDesc(results);
  }
  return sortByTimestampDesc(await listSchoolCollection<AttendanceAuditLog>('attendanceAuditLogs', 300));
}

export async function saveDailyAttendanceBatch(params: {
  academicSession: string;
  attendanceDate: string;
  className: string;
  sectionName: string;
  entries: Array<{
    student: StudentRecord;
    status: AttendanceStatus;
    remarks: string;
  }>;
  settings: AttendanceSettings;
}): Promise<{ savedCount: number; skippedDuplicates: number }> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Authentication required to save attendance.');
  }
  const actorEmail = user.email.toLowerCase();

  let savedCount = 0;
  let skippedDuplicates = 0;
  const absentNames: string[] = [];
  const lateNames: string[] = [];

  const batch = writeBatch(db);

  for (const item of params.entries) {
    const recId = makeAttendanceRecordId(
      params.academicSession,
      params.attendanceDate,
      item.student.id,
    );
    const ref = doc(db, 'attendanceRecords', recId);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      skippedDuplicates++;
      continue;
    }

    batch.set(ref, {
      schoolId: DEFAULT_SCHOOL_ID,
      academicSession: params.academicSession,
      attendanceDate: params.attendanceDate,
      className: params.className,
      sectionName: params.sectionName,
      studentDocId: item.student.id,
      studentId: item.student.studentId,
      studentName: item.student.fullName.slice(0, 120),
      status: item.status,
      remarks: item.remarks.trim().slice(0, 400),
      markedByEmail: actorEmail,
      correctionCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    savedCount++;

    if (item.status === 'absent') absentNames.push(item.student.fullName);
    if (item.status === 'late') lateNames.push(item.student.fullName);
  }

  if (savedCount === 0) {
    return { savedCount: 0, skippedDuplicates };
  }

  const auditId = makeSafeId('aaud');
  batch.set(doc(db, 'attendanceAuditLogs', auditId), {
    schoolId: DEFAULT_SCHOOL_ID,
    action: 'DAILY_ATTENDANCE_MARKED',
    entityId: `${sanitizeIdSegment(params.attendanceDate)}_${sanitizeIdSegment(params.className)}_${sanitizeIdSegment(params.sectionName)}`,
    className: params.className,
    sectionName: params.sectionName,
    attendanceDate: params.attendanceDate,
    summary: `Marked attendance for ${savedCount} students in ${params.className} - Sec ${params.sectionName} (${params.attendanceDate}).`,
    actorEmail,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'attendanceRecords');
  }

  const tryExt = params.settings.emailEnabled || params.settings.smsEnabled || params.settings.whatsappEnabled;
  if (params.settings.inAppEnabled) {
    if (params.settings.notifyAbsent && absentNames.length > 0) {
      await dispatchPlatformNotification({
        eventType: 'attendance_absent',
        title: `Absentee Alert: ${params.className} Sec ${params.sectionName} (${params.attendanceDate})`,
        message: `${absentNames.length} student(s) marked absent: ${absentNames.slice(0, 6).join(', ')}${absentNames.length > 6 ? '...' : ''}.`,
        targetRoles: ['super_admin', 'school_admin', 'attendance_officer'],
        entityType: 'attendanceRecords',
        entityId: params.attendanceDate,
        tryExternalDispatch: tryExt,
      });
    }
    if (params.settings.notifyLate && lateNames.length > 0) {
      await dispatchPlatformNotification({
        eventType: 'attendance_late',
        title: `Late Arrival Alert: ${params.className} Sec ${params.sectionName} (${params.attendanceDate})`,
        message: `${lateNames.length} student(s) marked late: ${lateNames.slice(0, 6).join(', ')}${lateNames.length > 6 ? '...' : ''}.`,
        targetRoles: ['super_admin', 'school_admin', 'attendance_officer'],
        entityType: 'attendanceRecords',
        entityId: params.attendanceDate,
        tryExternalDispatch: tryExt,
      });
    }
  }

  return { savedCount, skippedDuplicates };
}

export async function correctAttendanceRecord(params: {
  record: AttendanceRecord;
  newStatus: AttendanceStatus;
  newRemarks: string;
  reason: string;
  settings: AttendanceSettings;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Authentication required.');
  }
  const actorEmail = user.email.toLowerCase();
  if (!params.reason.trim()) {
    throw new Error('A correction reason is mandatory for audit history.');
  }

  const batch = writeBatch(db);
  const recRef = doc(db, 'attendanceRecords', params.record.id);
  batch.update(recRef, {
    status: params.newStatus,
    remarks: params.newRemarks.trim().slice(0, 400),
    correctedByEmail: actorEmail,
    correctionCount: (params.record.correctionCount || 0) + 1,
    updatedAt: serverTimestamp(),
  });

  const corrId = makeSafeId('acorr');
  batch.set(doc(db, 'attendanceCorrections', corrId), {
    schoolId: DEFAULT_SCHOOL_ID,
    attendanceRecordId: params.record.id,
    studentDocId: params.record.studentDocId,
    studentId: params.record.studentId,
    studentName: params.record.studentName,
    attendanceDate: params.record.attendanceDate,
    className: params.record.className,
    sectionName: params.record.sectionName,
    academicSession: params.record.academicSession,
    previousStatus: params.record.status,
    newStatus: params.newStatus,
    previousRemarks: params.record.remarks || '',
    newRemarks: params.newRemarks.trim().slice(0, 400),
    reason: params.reason.trim().slice(0, 400),
    correctedByEmail: actorEmail,
    createdAt: serverTimestamp(),
  });

  const auditId = makeSafeId('aaud');
  batch.set(doc(db, 'attendanceAuditLogs', auditId), {
    schoolId: DEFAULT_SCHOOL_ID,
    action: 'ATTENDANCE_CORRECTED',
    entityId: params.record.id,
    className: params.record.className,
    sectionName: params.record.sectionName,
    attendanceDate: params.record.attendanceDate,
    summary: `Corrected ${params.record.studentName} (${params.record.attendanceDate}) from ${params.record.status} to ${params.newStatus}. Reason: ${params.reason.trim().slice(0, 140)}`,
    actorEmail,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `attendanceRecords/${params.record.id}`);
  }

  if (params.settings.notifyCorrection && params.settings.inAppEnabled) {
    await dispatchPlatformNotification({
      eventType: 'attendance_correction',
      title: `Attendance Corrected: ${params.record.studentName}`,
      message: `${params.record.className} Sec ${params.record.sectionName} (${params.record.attendanceDate}): ${params.record.status} → ${params.newStatus} by ${actorEmail}.`,
      targetRoles: ['super_admin', 'school_admin', 'attendance_officer'],
      entityType: 'attendanceRecords',
      entityId: params.record.id,
      tryExternalDispatch: false,
    });
  }
}

export async function notifyPendingAttendanceClasses(params: {
  academicSession: string;
  attendanceDate: string;
  pendingPairs: Array<{ className: string; sectionName: string; studentCount: number }>;
}): Promise<void> {
  if (params.pendingPairs.length === 0) return;
  const label = params.pendingPairs
    .slice(0, 6)
    .map((p) => `${p.className} (${p.sectionName})`)
    .join(', ');
  await dispatchPlatformNotification({
    eventType: 'attendance_pending',
    title: `Pending Attendance (${params.attendanceDate})`,
    message: `${params.pendingPairs.length} class section(s) in session ${params.academicSession} have not marked attendance yet: ${label}${params.pendingPairs.length > 6 ? '...' : ''}.`,
    targetRoles: ['super_admin', 'school_admin', 'attendance_officer', 'teacher'],
    entityType: 'attendanceRecords',
    entityId: params.attendanceDate,
    tryExternalDispatch: false,
  });
}

// =========================================================================
// MODULE 2 & 3: FEES, INSTALLMENTS, PAYMENTS, CONCESSIONS, RECEIPTS, REPORTS
// =========================================================================

export async function listFeeCategories(): Promise<FeeCategory[]> {
  const items = await listSchoolCollection<FeeCategory>('feeCategories', 150);
  return items.sort((a, b) => a.displayOrder - b.displayOrder);
}

export async function saveFeeCategory(cat: FeeCategory): Promise<void> {
  try {
    await setDoc(doc(db, 'feeCategories', cat.id), {
      ...cat,
      schoolId: DEFAULT_SCHOOL_ID,
      createdAt: cat.createdAt || serverTimestamp(),
    });
    await writeFinancialAudit(
      'SAVE_FEE_CATEGORY',
      'feeCategories',
      cat.id,
      0,
      `Saved fee category ${cat.name} (${cat.code}).`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `feeCategories/${cat.id}`);
  }
}

export async function deleteFeeCategory(categoryId: string, name: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'feeCategories', categoryId));
    await writeFinancialAudit(
      'DELETE_FEE_CATEGORY',
      'feeCategories',
      categoryId,
      0,
      `Deleted fee category ${name}.`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `feeCategories/${categoryId}`);
  }
}

export async function listFeeStructures(): Promise<FeeStructure[]> {
  return sortByTimestampDesc(await listSchoolCollection<FeeStructure>('feeStructures', 200));
}

export async function listFeeStructureItems(): Promise<FeeStructureItem[]> {
  const items = await listSchoolCollection<FeeStructureItem>('feeStructureItems', 600);
  return items.sort((a, b) => a.displayOrder - b.displayOrder);
}

export async function saveFeeStructureWithItems(
  structure: FeeStructure,
  items: FeeStructureItem[],
  removedItemIds: string[] = [],
): Promise<void> {
  const totalAmountPaise = sumPaise(items.map((i) => i.amountPaise));
  const batch = writeBatch(db);
  batch.set(doc(db, 'feeStructures', structure.id), {
    ...structure,
    schoolId: DEFAULT_SCHOOL_ID,
    totalAmountPaise,
    createdAt: structure.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  for (const item of items) {
    batch.set(doc(db, 'feeStructureItems', item.id), {
      ...item,
      schoolId: DEFAULT_SCHOOL_ID,
      feeStructureId: structure.id,
    });
  }
  for (const remId of removedItemIds) {
    batch.delete(doc(db, 'feeStructureItems', remId));
  }

  try {
    await batch.commit();
    await writeFinancialAudit(
      'SAVE_FEE_STRUCTURE',
      'feeStructures',
      structure.id,
      totalAmountPaise,
      `Saved fee structure "${structure.name}" for ${structure.className} (${structure.academicSession}) totaling ${formatPaise(totalAmountPaise)}. Existing student assignments remain untouched.`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `feeStructures/${structure.id}`);
  }
}

export async function deleteFeeStructure(structureId: string, name: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'feeStructures', structureId));
    await writeFinancialAudit(
      'DELETE_FEE_STRUCTURE',
      'feeStructures',
      structureId,
      0,
      `Deleted fee structure ${name}.`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `feeStructures/${structureId}`);
  }
}

export async function listStudentFeeAssignments(): Promise<StudentFeeAssignment[]> {
  return sortByTimestampDesc(await listSchoolCollection<StudentFeeAssignment>('studentFeeAssignments', 800));
}

export async function listStudentFeeInstallments(): Promise<StudentFeeInstallment[]> {
  const items = await listSchoolCollection<StudentFeeInstallment>('studentFeeInstallments', 1500);
  return items.sort((a, b) => a.installmentNumber - b.installmentNumber);
}

function buildInstallmentSchedule(params: {
  assignmentId: string;
  student: StudentRecord;
  academicSession: string;
  structure: FeeStructure;
  items: FeeStructureItem[];
  totalDiscountPaise: number;
  startIsoDate?: string;
}): StudentFeeInstallment[] {
  const baseDate = params.startIsoDate ? new Date(params.startIsoDate) : new Date(`${params.academicSession.slice(0, 4)}-04-10`);
  const validStart = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;

  const addMonthsIso = (months: number, dayOverride?: number): string => {
    const d = new Date(validStart.getTime());
    d.setMonth(d.getMonth() + months);
    if (dayOverride !== undefined) {
      d.setDate(Math.min(28, Math.max(1, dayOverride)));
    }
    return d.toISOString().split('T')[0];
  };

  const totalBasePaise = params.structure.totalAmountPaise;
  const categorySummary = params.items.map((i) => i.categoryName).join(' + ') || 'Tuition & Fees';

  const makeSplit = (count: number, monthStep: number, labelPrefix: string): StudentFeeInstallment[] => {
    const each = Math.floor(totalBasePaise / count);
    const rem = totalBasePaise - each * count;
    const eachDisc = Math.floor(params.totalDiscountPaise / count);
    const remDisc = params.totalDiscountPaise - eachDisc * count;

    const list: StudentFeeInstallment[] = [];
    for (let i = 0; i < count; i++) {
      const amountPaise = i === count - 1 ? each + rem : each;
      const discountPaise = Math.min(amountPaise, i === count - 1 ? eachDisc + remDisc : eachDisc);
      const balancePaise = Math.max(0, amountPaise - discountPaise);
      const dueDate = addMonthsIso(i * monthStep, 10);
      const today = new Date().toISOString().split('T')[0];
      const status: InstallmentStatus =
        balancePaise === 0 ? 'paid' : dueDate <= today ? 'due' : 'upcoming';
      list.push({
        id: `${params.assignmentId}__inst_${i + 1}`,
        schoolId: DEFAULT_SCHOOL_ID,
        assignmentId: params.assignmentId,
        studentDocId: params.student.id,
        studentId: params.student.studentId,
        studentName: params.student.fullName,
        className: params.student.className,
        sectionName: params.student.sectionName,
        academicSession: params.academicSession,
        installmentNumber: i + 1,
        installmentName: `${labelPrefix} ${i + 1}`,
        categoryName: categorySummary.slice(0, 120),
        dueDate,
        amountPaise,
        discountPaise,
        lateFeePaise: 0,
        lateFeeWaived: false,
        paidPaise: 0,
        balancePaise,
        status,
      });
    }
    return list;
  };

  if (params.structure.frequency === 'monthly') return makeSplit(12, 1, 'Month');
  if (params.structure.frequency === 'quarterly') return makeSplit(4, 3, 'Quarter');
  if (params.structure.frequency === 'half_yearly') return makeSplit(2, 6, 'Term');
  if (params.structure.frequency === 'annually' || params.structure.frequency === 'one_time') {
    return makeSplit(1, 0, params.structure.frequency === 'one_time' ? 'One-Time Payment' : 'Annual Fee');
  }

  // Custom: one installment per structure line item
  const today = new Date().toISOString().split('T')[0];
  let remainingDiscount = params.totalDiscountPaise;
  return params.items.map((item, idx) => {
    const due = new Date(validStart.getTime());
    due.setDate(due.getDate() + (item.dueDayOffset ?? idx * 30));
    const dueDate = due.toISOString().split('T')[0];
    const discountPaise = Math.min(item.amountPaise, remainingDiscount);
    remainingDiscount -= discountPaise;
    const balancePaise = Math.max(0, item.amountPaise - discountPaise);
    return {
      id: `${params.assignmentId}__inst_${idx + 1}`,
      schoolId: DEFAULT_SCHOOL_ID,
      assignmentId: params.assignmentId,
      studentDocId: params.student.id,
      studentId: params.student.studentId,
      studentName: params.student.fullName,
      className: params.student.className,
      sectionName: params.student.sectionName,
      academicSession: params.academicSession,
      installmentNumber: idx + 1,
      installmentName: item.frequencyLabel || item.categoryName,
      categoryName: item.categoryName,
      dueDate,
      amountPaise: item.amountPaise,
      discountPaise,
      lateFeePaise: 0,
      lateFeeWaived: false,
      paidPaise: 0,
      balancePaise,
      status: balancePaise === 0 ? 'paid' : dueDate <= today ? 'due' : 'upcoming',
    };
  });
}

export async function assignFeeStructureToStudents(params: {
  students: StudentRecord[];
  structure: FeeStructure;
  items: FeeStructureItem[];
  academicSession: string;
  discount?: FeeDiscount | null;
  discountReason?: string;
  canApproveConcessionImmediately: boolean;
}): Promise<{ assignedCount: number; skippedDuplicates: number }> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Authentication required.');
  const actorEmail = user.email.toLowerCase();

  let assignedCount = 0;
  let skippedDuplicates = 0;

  for (const student of params.students) {
    const assignmentId = makeAssignmentId(params.academicSession, student.id, params.structure.id);
    const assignRef = doc(db, 'studentFeeAssignments', assignmentId);
    const existing = await getDoc(assignRef);
    if (existing.exists()) {
      skippedDuplicates++;
      continue;
    }

    const totalAssignedPaise = params.structure.totalAmountPaise;
    let approvedDiscountPaise = 0;
    let pendingDiscountPaise = 0;

    if (params.discount) {
      const calcDisc =
        params.discount.discountType === 'percentage'
          ? calculatePercentPaise(totalAssignedPaise, params.discount.value)
          : Math.round(params.discount.value);
      const bounded = Math.min(totalAssignedPaise, Math.max(0, calcDisc));
      if (!params.discount.requiresApproval || params.canApproveConcessionImmediately) {
        approvedDiscountPaise = bounded;
      } else {
        pendingDiscountPaise = bounded;
      }
    }

    const netPayablePaise = Math.max(0, totalAssignedPaise - approvedDiscountPaise);
    const status: FeeAssignmentStatus = netPayablePaise === 0 ? 'paid' : 'pending';

    const batch = writeBatch(db);
    batch.set(assignRef, {
      schoolId: DEFAULT_SCHOOL_ID,
      studentDocId: student.id,
      studentId: student.studentId,
      studentName: student.fullName.slice(0, 120),
      className: student.className,
      sectionName: student.sectionName,
      academicSession: params.academicSession,
      feeStructureId: params.structure.id,
      feeStructureName: params.structure.name,
      totalAssignedPaise,
      discountPaise: approvedDiscountPaise,
      netPayablePaise,
      paidPaise: 0,
      outstandingPaise: netPayablePaise,
      lateFeePaise: 0,
      status,
      assignedByEmail: actorEmail,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const installments = buildInstallmentSchedule({
      assignmentId,
      student,
      academicSession: params.academicSession,
      structure: params.structure,
      items: params.items,
      totalDiscountPaise: approvedDiscountPaise,
    });

    for (const inst of installments) {
      batch.set(doc(db, 'studentFeeInstallments', inst.id), {
        ...inst,
        updatedAt: serverTimestamp(),
      });
    }

    if (params.discount && (approvedDiscountPaise > 0 || pendingDiscountPaise > 0)) {
      const concId = makeSafeId('conc');
      const isApproved = approvedDiscountPaise > 0;
      batch.set(doc(db, 'studentConcessions', concId), {
        schoolId: DEFAULT_SCHOOL_ID,
        assignmentId,
        studentDocId: student.id,
        studentId: student.studentId,
        studentName: student.fullName.slice(0, 120),
        className: student.className,
        academicSession: params.academicSession,
        discountId: params.discount.id,
        discountName: params.discount.name,
        discountType: params.discount.discountType,
        amountPaise: isApproved ? approvedDiscountPaise : pendingDiscountPaise,
        reason: (params.discountReason || params.discount.description || 'Applied during fee assignment').slice(0, 400),
        status: isApproved ? 'approved' : 'pending_approval',
        requestedByEmail: actorEmail,
        ...(isApproved ? { approvedByEmail: actorEmail } : {}),
        appliedAt: new Date().toISOString().split('T')[0],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    await writeFinancialAudit(
      'ASSIGN_FEE',
      'studentFeeAssignments',
      assignmentId,
      netPayablePaise,
      `Assigned "${params.structure.name}" to ${student.fullName} (${student.studentId}). Net payable: ${formatPaise(netPayablePaise)}.`,
    );
    assignedCount++;
  }

  return { assignedCount, skippedDuplicates };
}

export async function recomputeInstallmentOverdueAndLateFees(params: {
  assignments: StudentFeeAssignment[];
  installments: StudentFeeInstallment[];
  structures: FeeStructure[];
  paymentSettings: PaymentSettings;
}): Promise<number> {
  const todayStr = new Date().toISOString().split('T')[0];
  const todayMs = new Date(todayStr).getTime();
  const structureMap = new Map(params.structures.map((s) => [s.id, s]));
  const assignmentMap = new Map(params.assignments.map((a) => [a.id, a]));

  let updatedInstallments = 0;
  const touchedAssignmentIds = new Set<string>();
  const batch = writeBatch(db);

  const nextInstState = new Map<string, StudentFeeInstallment>();
  for (const inst of params.installments) {
    nextInstState.set(inst.id, { ...inst });
  }

  for (const inst of params.installments) {
    if (inst.status === 'paid' || inst.status === 'waived') continue;
    const assign = assignmentMap.get(inst.assignmentId);
    const struct = assign ? structureMap.get(assign.feeStructureId) : undefined;
    const graceDays = struct?.graceDays ?? params.paymentSettings.defaultGraceDays;
    const perDayPaise = struct?.lateFeePerDayPaise ?? params.paymentSettings.defaultLateFeePerDayPaise;

    const dueMs = new Date(inst.dueDate).getTime();
    if (Number.isNaN(dueMs)) continue;
    const diffDays = Math.floor((todayMs - dueMs) / (1000 * 60 * 60 * 24));

    let nextStatus: InstallmentStatus = inst.status;
    let nextLateFeePaise = inst.lateFeePaise;

    if (diffDays > graceDays) {
      nextStatus = 'overdue';
      if (!inst.lateFeeWaived && perDayPaise > 0) {
        const overdueDays = Math.min(90, diffDays - graceDays);
        nextLateFeePaise = Math.max(inst.lateFeePaise, overdueDays * perDayPaise);
      }
    } else if (diffDays >= 0 && inst.status === 'upcoming') {
      nextStatus = inst.paidPaise > 0 ? 'partially_paid' : 'due';
    }

    const nextBalance = Math.max(0, inst.amountPaise - inst.discountPaise + nextLateFeePaise - inst.paidPaise);

    if (
      nextStatus !== inst.status ||
      nextLateFeePaise !== inst.lateFeePaise ||
      nextBalance !== inst.balancePaise
    ) {
      const updated: StudentFeeInstallment = {
        ...inst,
        status: nextStatus,
        lateFeePaise: nextLateFeePaise,
        balancePaise: nextBalance,
      };
      nextInstState.set(inst.id, updated);
      batch.update(doc(db, 'studentFeeInstallments', inst.id), {
        status: nextStatus,
        lateFeePaise: nextLateFeePaise,
        balancePaise: nextBalance,
        updatedAt: serverTimestamp(),
      });
      updatedInstallments++;
      touchedAssignmentIds.add(inst.assignmentId);
    }
  }

  for (const assignId of touchedAssignmentIds) {
    const assign = assignmentMap.get(assignId);
    if (!assign) continue;
    const allInst = Array.from(nextInstState.values()).filter((i) => i.assignmentId === assignId);
    const totalLate = sumPaise(allInst.map((i) => i.lateFeePaise));
    const totalOutstanding = sumPaise(allInst.map((i) => i.balancePaise));
    const hasOverdue = allInst.some((i) => i.status === 'overdue');
    const netPayable = Math.max(0, assign.totalAssignedPaise - assign.discountPaise + totalLate);
    const nextStatus: FeeAssignmentStatus =
      totalOutstanding === 0
        ? 'paid'
        : hasOverdue
          ? 'overdue'
          : assign.paidPaise > 0
            ? 'partially_paid'
            : 'pending';

    batch.update(doc(db, 'studentFeeAssignments', assignId), {
      lateFeePaise: totalLate,
      netPayablePaise: netPayable,
      outstandingPaise: totalOutstanding,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  }

  if (updatedInstallments > 0) {
    await batch.commit();
  }
  return updatedInstallments;
}

export async function adjustInstallmentOrWaiveLateFee(params: {
  assignment: StudentFeeAssignment;
  installment: StudentFeeInstallment;
  allInstallmentsForAssignment: StudentFeeInstallment[];
  adjustmentType: 'late_fee_waiver' | 'late_fee_add' | 'balance_correction';
  amountPaise: number;
  reason: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Authentication required.');
  const actorEmail = user.email.toLowerCase();
  if (!params.reason.trim()) throw new Error('Audit reason is mandatory.');

  const batch = writeBatch(db);
  let nextLate = params.installment.lateFeePaise;
  let nextWaived = params.installment.lateFeeWaived;
  let nextDiscount = params.installment.discountPaise;

  if (params.adjustmentType === 'late_fee_waiver') {
    nextLate = 0;
    nextWaived = true;
  } else if (params.adjustmentType === 'late_fee_add') {
    nextLate = Math.max(0, params.installment.lateFeePaise + Math.round(params.amountPaise));
    nextWaived = false;
  } else {
    // balance_correction as discount credit capped so balance cannot go below 0
    const maxCredit = Math.max(0, params.installment.amountPaise + nextLate - params.installment.paidPaise);
    nextDiscount = Math.min(maxCredit, params.installment.discountPaise + Math.round(params.amountPaise));
  }

  const nextBalance = Math.max(0, params.installment.amountPaise - nextDiscount + nextLate - params.installment.paidPaise);
  const nextInstStatus: InstallmentStatus =
    nextBalance === 0
      ? params.installment.paidPaise === 0
        ? 'waived'
        : 'paid'
      : params.installment.status === 'waived'
        ? 'due'
        : params.installment.status;

  batch.update(doc(db, 'studentFeeInstallments', params.installment.id), {
    lateFeePaise: nextLate,
    lateFeeWaived: nextWaived,
    discountPaise: nextDiscount,
    balancePaise: nextBalance,
    status: nextInstStatus,
    updatedAt: serverTimestamp(),
  });

  const mergedInsts = params.allInstallmentsForAssignment.map((i) =>
    i.id === params.installment.id
      ? { ...i, lateFeePaise: nextLate, discountPaise: nextDiscount, balancePaise: nextBalance, status: nextInstStatus }
      : i,
  );
  const totalLate = sumPaise(mergedInsts.map((i) => i.lateFeePaise));
  const totalDiscount = sumPaise(mergedInsts.map((i) => i.discountPaise));
  const totalOutstanding = sumPaise(mergedInsts.map((i) => i.balancePaise));
  const netPayable = Math.max(0, params.assignment.totalAssignedPaise - totalDiscount + totalLate);
  const assignStatus: FeeAssignmentStatus =
    totalOutstanding === 0
      ? params.assignment.paidPaise === 0
        ? 'waived'
        : 'paid'
      : mergedInsts.some((i) => i.status === 'overdue')
        ? 'overdue'
        : params.assignment.paidPaise > 0
          ? 'partially_paid'
          : 'pending';

  batch.update(doc(db, 'studentFeeAssignments', params.assignment.id), {
    lateFeePaise: totalLate,
    discountPaise: totalDiscount,
    netPayablePaise: netPayable,
    outstandingPaise: totalOutstanding,
    status: assignStatus,
    updatedAt: serverTimestamp(),
  });

  const adjId = makeSafeId('fadj');
  const recordedAmount =
    params.adjustmentType === 'late_fee_waiver' ? params.installment.lateFeePaise : Math.round(params.amountPaise);
  batch.set(doc(db, 'feeAdjustments', adjId), {
    schoolId: DEFAULT_SCHOOL_ID,
    studentDocId: params.assignment.studentDocId,
    studentId: params.assignment.studentId,
    studentName: params.assignment.studentName,
    assignmentId: params.assignment.id,
    installmentId: params.installment.id,
    adjustmentType: params.adjustmentType,
    amountPaise: Math.max(0, recordedAmount),
    reason: params.reason.trim().slice(0, 400),
    approvedByEmail: actorEmail,
    createdAt: serverTimestamp(),
  });

  await batch.commit();
  await writeFinancialAudit(
    'FEE_ADJUSTMENT',
    'feeAdjustments',
    adjId,
    Math.max(0, recordedAmount),
    `${params.adjustmentType} on ${params.assignment.studentName} (${params.installment.installmentName}): ${params.reason.trim().slice(0, 140)}`,
  );
}

export async function recordFeePayment(params: {
  assignment: StudentFeeAssignment;
  installmentsForAssignment: StudentFeeInstallment[];
  amountPaise: number;
  paymentDate: string;
  paymentMethod: FeePaymentMethod;
  transactionRef?: string;
  remarks?: string;
  targetInstallmentId?: string;
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
}): Promise<{ payment: FeePayment; receipt: FeeReceipt }> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Authentication required.');
  const actorEmail = user.email.toLowerCase();

  const payAmount = Math.round(params.amountPaise);
  if (payAmount <= 0) throw new Error('Payment amount must be greater than zero.');
  if (payAmount > params.assignment.outstandingPaise) {
    throw new Error(
      `Payment amount (${formatPaise(payAmount)}) exceeds outstanding balance (${formatPaise(params.assignment.outstandingPaise)}).`,
    );
  }

  // Order installments to allocate: prioritized target first, then chronological unpaid
  const ordered = [...params.installmentsForAssignment]
    .filter((i) => i.balancePaise > 0 && i.status !== 'paid' && i.status !== 'waived')
    .sort((a, b) => {
      if (params.targetInstallmentId) {
        if (a.id === params.targetInstallmentId) return -1;
        if (b.id === params.targetInstallmentId) return 1;
      }
      return a.installmentNumber - b.installmentNumber;
    });

  let remainingToAllocate = payAmount;
  const allocations: Array<{
    inst: StudentFeeInstallment;
    allocatedPaise: number;
    nextPaidPaise: number;
    nextBalancePaise: number;
    nextStatus: InstallmentStatus;
  }> = [];

  for (const inst of ordered) {
    if (remainingToAllocate <= 0) break;
    const alloc = Math.min(remainingToAllocate, inst.balancePaise);
    const nextPaid = inst.paidPaise + alloc;
    const nextBal = Math.max(0, inst.balancePaise - alloc);
    const nextStatus: InstallmentStatus = nextBal === 0 ? 'paid' : 'partially_paid';
    allocations.push({
      inst,
      allocatedPaise: alloc,
      nextPaidPaise: nextPaid,
      nextBalancePaise: nextBal,
      nextStatus,
    });
    remainingToAllocate -= alloc;
  }

  if (allocations.length === 0 || remainingToAllocate > 0) {
    throw new Error('Unable to allocate payment cleanly across open installments.');
  }

  const paymentId = makeSafeId('fpay');
  const paymentCode = makeBusinessCode('PAY');
  const receiptId = makeSafeId('rcpt');
  const receiptNumber = makeBusinessCode('RCPT');
  const categorySummary = Array.from(new Set(allocations.map((a) => `${a.inst.installmentName} (${a.inst.categoryName})`)))
    .join(', ')
    .slice(0, 300);

  const nextTotalPaid = params.assignment.paidPaise + payAmount;
  const nextTotalOutstanding = Math.max(0, params.assignment.outstandingPaise - payAmount);
  const anyStillOverdue = params.installmentsForAssignment.some((inst) => {
    const updated = allocations.find((a) => a.inst.id === inst.id);
    if (updated) return updated.nextBalancePaise > 0 && inst.status === 'overdue';
    return inst.status === 'overdue' && inst.balancePaise > 0;
  });

  const nextAssignStatus: FeeAssignmentStatus =
    nextTotalOutstanding === 0
      ? 'paid'
      : anyStillOverdue
        ? 'overdue'
        : nextTotalPaid > 0
          ? 'partially_paid'
          : 'pending';

  const batch = writeBatch(db);

  const paymentDoc: Omit<FeePayment, 'id'> = {
    schoolId: DEFAULT_SCHOOL_ID,
    paymentCode,
    assignmentId: params.assignment.id,
    studentDocId: params.assignment.studentDocId,
    studentId: params.assignment.studentId,
    studentName: params.assignment.studentName,
    className: params.assignment.className,
    sectionName: params.assignment.sectionName,
    academicSession: params.assignment.academicSession,
    amountPaise: payAmount,
    paymentDate: params.paymentDate,
    paymentMethod: params.paymentMethod,
    ...(params.transactionRef?.trim() ? { transactionRef: params.transactionRef.trim().slice(0, 120) } : {}),
    feeComponentsSummary: categorySummary,
    ...(params.remarks?.trim() ? { remarks: params.remarks.trim().slice(0, 400) } : {}),
    receivedByEmail: actorEmail,
    status: 'completed',
    ...(params.gatewayOrderId ? { gatewayOrderId: params.gatewayOrderId } : {}),
    ...(params.gatewayPaymentId ? { gatewayPaymentId: params.gatewayPaymentId } : {}),
    receiptId,
    receiptNumber,
  };

  batch.set(doc(db, 'feePayments', paymentId), {
    ...paymentDoc,
    createdAt: serverTimestamp(),
  });

  const receiptDoc: Omit<FeeReceipt, 'id'> = {
    schoolId: DEFAULT_SCHOOL_ID,
    receiptNumber,
    paymentId,
    paymentCode,
    studentDocId: params.assignment.studentDocId,
    studentId: params.assignment.studentId,
    studentName: params.assignment.studentName,
    className: params.assignment.className,
    sectionName: params.assignment.sectionName,
    academicSession: params.assignment.academicSession,
    feeCategorySummary: categorySummary,
    amountPaise: payAmount,
    remainingBalancePaise: nextTotalOutstanding,
    paymentMethod: params.paymentMethod,
    ...(params.transactionRef?.trim() ? { transactionRef: params.transactionRef.trim().slice(0, 120) } : {}),
    paymentDate: params.paymentDate,
    receivedByEmail: actorEmail,
    status: 'valid',
  };

  batch.set(doc(db, 'feeReceipts', receiptId), {
    ...receiptDoc,
    createdAt: serverTimestamp(),
  });

  for (const alloc of allocations) {
    batch.set(doc(db, 'paymentAllocations', makeSafeId('palloc')), {
      schoolId: DEFAULT_SCHOOL_ID,
      paymentId,
      paymentCode,
      studentDocId: params.assignment.studentDocId,
      installmentId: alloc.inst.id,
      installmentName: alloc.inst.installmentName,
      allocatedPaise: alloc.allocatedPaise,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'studentFeeInstallments', alloc.inst.id), {
      paidPaise: alloc.nextPaidPaise,
      balancePaise: alloc.nextBalancePaise,
      status: alloc.nextStatus,
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(doc(db, 'studentFeeAssignments', params.assignment.id), {
    paidPaise: nextTotalPaid,
    outstandingPaise: nextTotalOutstanding,
    status: nextAssignStatus,
    updatedAt: serverTimestamp(),
  });

  await batch.commit();

  await writeFinancialAudit(
    'FEE_PAYMENT_RECORDED',
    'feePayments',
    paymentId,
    payAmount,
    `Collected ${formatPaise(payAmount)} from ${params.assignment.studentName} (${params.assignment.studentId}) via ${params.paymentMethod}. Receipt ${receiptNumber}.`,
  );

  await dispatchPlatformNotification({
    eventType: 'fee_payment_received',
    title: `Fee Payment Received (${receiptNumber})`,
    message: `${formatPaise(payAmount)} received for ${params.assignment.studentName} (${params.assignment.className}). Remaining balance: ${formatPaise(nextTotalOutstanding)}.`,
    targetRoles: ['super_admin', 'school_admin', 'accountant'],
    entityType: 'feeReceipts',
    entityId: receiptId,
    tryExternalDispatch: false,
  });

  return {
    payment: { id: paymentId, ...paymentDoc },
    receipt: { id: receiptId, ...receiptDoc },
  };
}

export async function processFeeRefundOrReversal(params: {
  payment: FeePayment;
  assignment: StudentFeeAssignment;
  allocationsForPayment: PaymentAllocation[];
  installmentsForAssignment: StudentFeeInstallment[];
  existingRefundsForPayment: FeeRefund[];
  refundAmountPaise: number;
  refundMethod: string;
  refundReference: string;
  reason: string;
}): Promise<FeeRefund> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Authentication required.');
  const actorEmail = user.email.toLowerCase();

  const alreadyRefunded = sumPaise(params.existingRefundsForPayment.map((r) => r.refundAmountPaise));
  const maxRefundable = Math.max(0, params.payment.amountPaise - alreadyRefunded);
  const amount = Math.round(params.refundAmountPaise);

  if (amount <= 0 || amount > maxRefundable) {
    throw new Error(`Refund amount must be between ₹0.01 and ${formatPaise(maxRefundable)}.`);
  }
  if (!params.reason.trim()) {
    throw new Error('Refund/reversal reason is required.');
  }

  const batch = writeBatch(db);
  const refundId = makeSafeId('fref');
  const refundDoc: Omit<FeeRefund, 'id'> = {
    schoolId: DEFAULT_SCHOOL_ID,
    paymentId: params.payment.id,
    paymentCode: params.payment.paymentCode,
    receiptNumber: params.payment.receiptNumber,
    studentDocId: params.payment.studentDocId,
    studentId: params.payment.studentId,
    studentName: params.payment.studentName,
    assignmentId: params.assignment.id,
    refundAmountPaise: amount,
    refundMethod: params.refundMethod,
    refundReference: (params.refundReference || makeBusinessCode('PAY')).slice(0, 120),
    reason: params.reason.trim().slice(0, 400),
    processedByEmail: actorEmail,
  };

  batch.set(doc(db, 'feeRefunds', refundId), {
    ...refundDoc,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'feeAdjustments', makeSafeId('fadj')), {
    schoolId: DEFAULT_SCHOOL_ID,
    studentDocId: params.assignment.studentDocId,
    studentId: params.assignment.studentId,
    studentName: params.assignment.studentName,
    assignmentId: params.assignment.id,
    adjustmentType: 'payment_reversal',
    amountPaise: amount,
    reason: `Reversal/Refund against ${params.payment.receiptNumber}: ${params.reason.trim().slice(0, 300)}`,
    approvedByEmail: actorEmail,
    createdAt: serverTimestamp(),
  });

  // Restore installment balances proportionally from allocated installments (in reverse order)
  let remainingToRestore = amount;
  const instMap = new Map(params.installmentsForAssignment.map((i) => [i.id, i]));
  const reversedAllocs = [...params.allocationsForPayment].reverse();
  const today = new Date().toISOString().split('T')[0];

  for (const alloc of reversedAllocs) {
    if (remainingToRestore <= 0) break;
    const inst = instMap.get(alloc.installmentId);
    if (!inst) continue;
    const restoreAmt = Math.min(remainingToRestore, inst.paidPaise);
    if (restoreAmt <= 0) continue;
    const nextPaid = Math.max(0, inst.paidPaise - restoreAmt);
    const nextBal = inst.balancePaise + restoreAmt;
    const nextStatus: InstallmentStatus =
      inst.dueDate < today ? 'overdue' : nextPaid > 0 ? 'partially_paid' : 'due';
    batch.update(doc(db, 'studentFeeInstallments', inst.id), {
      paidPaise: nextPaid,
      balancePaise: nextBal,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    remainingToRestore -= restoreAmt;
  }

  const nextAssignPaid = Math.max(0, params.assignment.paidPaise - amount);
  const nextAssignOutstanding = params.assignment.outstandingPaise + amount;
  const nextAssignStatus: FeeAssignmentStatus =
    nextAssignPaid > 0 ? 'partially_paid' : 'pending';

  batch.update(doc(db, 'studentFeeAssignments', params.assignment.id), {
    paidPaise: nextAssignPaid,
    outstandingPaise: nextAssignOutstanding,
    status: nextAssignStatus,
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
  await writeFinancialAudit(
    'FEE_REFUND_REVERSAL',
    'feeRefunds',
    refundId,
    amount,
    `Processed refund/reversal of ${formatPaise(amount)} against Receipt ${params.payment.receiptNumber} (${params.payment.studentName}).`,
  );

  return { id: refundId, ...refundDoc };
}

export async function listFeePayments(): Promise<FeePayment[]> {
  return sortByTimestampDesc(await listSchoolCollection<FeePayment>('feePayments', 800));
}

export async function listPaymentAllocations(): Promise<PaymentAllocation[]> {
  return sortByTimestampDesc(await listSchoolCollection<PaymentAllocation>('paymentAllocations', 1200));
}

export async function listFeeReceipts(): Promise<FeeReceipt[]> {
  return sortByTimestampDesc(await listSchoolCollection<FeeReceipt>('feeReceipts', 800));
}

export async function listFeeDiscounts(): Promise<FeeDiscount[]> {
  return listSchoolCollection<FeeDiscount>('feeDiscounts', 150);
}

export async function saveFeeDiscount(discount: FeeDiscount): Promise<void> {
  try {
    await setDoc(doc(db, 'feeDiscounts', discount.id), {
      ...discount,
      schoolId: DEFAULT_SCHOOL_ID,
      createdAt: discount.createdAt || serverTimestamp(),
    });
    await writeFinancialAudit(
      'SAVE_FEE_DISCOUNT',
      'feeDiscounts',
      discount.id,
      0,
      `Saved concession rule "${discount.name}" (${discount.discountType}).`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `feeDiscounts/${discount.id}`);
  }
}

export async function listStudentConcessions(): Promise<StudentConcession[]> {
  return sortByTimestampDesc(await listSchoolCollection<StudentConcession>('studentConcessions', 500));
}

async function applyApprovedConcessionToAssignment(params: {
  assignment: StudentFeeAssignment;
  installmentsForAssignment: StudentFeeInstallment[];
  concessionAmountPaise: number;
}): Promise<number> {
  // Prevent negative balances: cap concession at remaining unpaid principal
  const maxAllowed = Math.max(0, params.assignment.outstandingPaise);
  const applied = Math.min(maxAllowed, Math.round(params.concessionAmountPaise));
  if (applied <= 0) {
    throw new Error('No remaining unpaid balance available on this student assignment to apply concession.');
  }

  const batch = writeBatch(db);
  let remainingDiscountToDistribute = applied;
  const updatedInstBalances: number[] = [];

  const sortedInsts = [...params.installmentsForAssignment].sort(
    (a, b) => a.installmentNumber - b.installmentNumber,
  );
  for (const inst of sortedInsts) {
    if (remainingDiscountToDistribute <= 0 || inst.balancePaise <= 0) {
      updatedInstBalances.push(inst.balancePaise);
      continue;
    }
    const deduct = Math.min(remainingDiscountToDistribute, inst.balancePaise);
    const nextDisc = inst.discountPaise + deduct;
    const nextBal = Math.max(0, inst.balancePaise - deduct);
    const nextStatus: InstallmentStatus =
      nextBal === 0 ? (inst.paidPaise === 0 ? 'waived' : 'paid') : inst.status;
    batch.update(doc(db, 'studentFeeInstallments', inst.id), {
      discountPaise: nextDisc,
      balancePaise: nextBal,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    updatedInstBalances.push(nextBal);
    remainingDiscountToDistribute -= deduct;
  }

  const nextDiscountTotal = params.assignment.discountPaise + applied;
  const nextOutstanding = Math.max(0, params.assignment.outstandingPaise - applied);
  const nextNetPayable = Math.max(0, params.assignment.netPayablePaise - applied);
  const nextStatus: FeeAssignmentStatus =
    nextOutstanding === 0
      ? params.assignment.paidPaise === 0
        ? 'waived'
        : 'paid'
      : params.assignment.status;

  batch.update(doc(db, 'studentFeeAssignments', params.assignment.id), {
    discountPaise: nextDiscountTotal,
    netPayablePaise: nextNetPayable,
    outstandingPaise: nextOutstanding,
    status: nextStatus,
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
  return applied;
}

export async function requestOrGrantConcession(params: {
  assignment: StudentFeeAssignment;
  installmentsForAssignment: StudentFeeInstallment[];
  discount: FeeDiscount;
  customAmountPaise?: number;
  reason: string;
  canApproveImmediately: boolean;
}): Promise<StudentConcession> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Authentication required.');
  const actorEmail = user.email.toLowerCase();

  const rawAmount =
    params.customAmountPaise !== undefined
      ? Math.round(params.customAmountPaise)
      : params.discount.discountType === 'percentage'
        ? calculatePercentPaise(params.assignment.totalAssignedPaise, params.discount.value)
        : Math.round(params.discount.value);

  const boundedAmount = Math.min(params.assignment.outstandingPaise, Math.max(0, rawAmount));
  if (boundedAmount <= 0) {
    throw new Error('Concession amount must be greater than zero and cannot exceed unpaid balance.');
  }

  const autoApprove = !params.discount.requiresApproval && params.canApproveImmediately;
  const concId = makeSafeId('conc');
  const docData: Omit<StudentConcession, 'id'> = {
    schoolId: DEFAULT_SCHOOL_ID,
    assignmentId: params.assignment.id,
    studentDocId: params.assignment.studentDocId,
    studentId: params.assignment.studentId,
    studentName: params.assignment.studentName,
    className: params.assignment.className,
    academicSession: params.assignment.academicSession,
    discountId: params.discount.id,
    discountName: params.discount.name,
    discountType: params.discount.discountType,
    amountPaise: boundedAmount,
    reason: params.reason.trim().slice(0, 400) || 'Scholarship / Concession Request',
    status: autoApprove ? 'approved' : 'pending_approval',
    requestedByEmail: actorEmail,
    ...(autoApprove ? { approvedByEmail: actorEmail } : {}),
    appliedAt: new Date().toISOString().split('T')[0],
  };

  if (autoApprove) {
    await applyApprovedConcessionToAssignment({
      assignment: params.assignment,
      installmentsForAssignment: params.installmentsForAssignment,
      concessionAmountPaise: boundedAmount,
    });
  }

  await setDoc(doc(db, 'studentConcessions', concId), {
    ...docData,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await writeFinancialAudit(
    autoApprove ? 'CONCESSION_APPROVED' : 'CONCESSION_REQUESTED',
    'studentConcessions',
    concId,
    boundedAmount,
    `${autoApprove ? 'Granted' : 'Requested'} ${params.discount.name} (${formatPaise(boundedAmount)}) for ${params.assignment.studentName}.`,
  );

  await dispatchPlatformNotification({
    eventType: autoApprove ? 'concession_approved' : 'concession_requested',
    title: autoApprove
      ? `Concession Applied: ${params.assignment.studentName}`
      : `Concession Approval Pending: ${params.assignment.studentName}`,
    message: `${params.discount.name} (${formatPaise(boundedAmount)}) for ${params.assignment.className}. Reason: ${docData.reason}`,
    targetRoles: ['super_admin', 'school_admin', 'accountant'],
    entityType: 'studentConcessions',
    entityId: concId,
  });

  return { id: concId, ...docData };
}

export async function decideStudentConcession(params: {
  concession: StudentConcession;
  assignment: StudentFeeAssignment;
  installmentsForAssignment: StudentFeeInstallment[];
  decision: 'approved' | 'rejected';
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Authentication required.');
  const actorEmail = user.email.toLowerCase();
  if (params.concession.status !== 'pending_approval') {
    throw new Error('Only pending concessions can be approved or rejected.');
  }

  let finalAmount = params.concession.amountPaise;
  if (params.decision === 'approved') {
    finalAmount = await applyApprovedConcessionToAssignment({
      assignment: params.assignment,
      installmentsForAssignment: params.installmentsForAssignment,
      concessionAmountPaise: params.concession.amountPaise,
    });
  }

  await updateDoc(doc(db, 'studentConcessions', params.concession.id), {
    status: params.decision,
    amountPaise: finalAmount,
    approvedByEmail: actorEmail,
    updatedAt: serverTimestamp(),
  });

  await writeFinancialAudit(
    params.decision === 'approved' ? 'CONCESSION_APPROVED' : 'CONCESSION_REJECTED',
    'studentConcessions',
    params.concession.id,
    finalAmount,
    `${params.decision === 'approved' ? 'Approved' : 'Rejected'} ${params.concession.discountName} (${formatPaise(finalAmount)}) for ${params.concession.studentName}.`,
  );
}

export async function listFeeAdjustments(): Promise<FeeAdjustment[]> {
  return sortByTimestampDesc(await listSchoolCollection<FeeAdjustment>('feeAdjustments', 400));
}

export async function listFeeRefunds(): Promise<FeeRefund[]> {
  return sortByTimestampDesc(await listSchoolCollection<FeeRefund>('feeRefunds', 400));
}

export async function listFeeReminders(): Promise<FeeReminder[]> {
  return sortByTimestampDesc(await listSchoolCollection<FeeReminder>('feeReminders', 400));
}

export async function sendFeeReminder(params: {
  assignment: StudentFeeAssignment;
  channel: 'in_app' | 'email' | 'sms' | 'whatsapp';
  recipientContact: string;
  note: string;
}): Promise<FeeReminder> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Authentication required.');
  const actorEmail = user.email.toLowerCase();

  let externalDelivered = false;
  if (params.channel !== 'in_app') {
    externalDelivered = await dispatchPlatformNotification({
      eventType: 'fee_overdue_reminder',
      title: `Fee Reminder: ${params.assignment.studentName} (${params.assignment.studentId})`,
      message: `${params.note.trim()} — Outstanding balance: ${formatPaise(params.assignment.outstandingPaise)}. Contact: ${params.recipientContact || 'Verified Parent Contact'}`,
      targetRoles: ['super_admin', 'school_admin', 'accountant'],
      entityType: 'studentFeeAssignments',
      entityId: params.assignment.id,
      tryExternalDispatch: true,
    });
  } else {
    await dispatchPlatformNotification({
      eventType: 'fee_overdue_reminder',
      title: `Fee Reminder Logged: ${params.assignment.studentName}`,
      message: `${params.note.trim()} — Outstanding balance: ${formatPaise(params.assignment.outstandingPaise)}.`,
      targetRoles: ['super_admin', 'school_admin', 'accountant'],
      entityType: 'studentFeeAssignments',
      entityId: params.assignment.id,
      tryExternalDispatch: false,
    });
  }

  const reminderId = makeSafeId('frem');
  const reminder: Omit<FeeReminder, 'id'> = {
    schoolId: DEFAULT_SCHOOL_ID,
    studentDocId: params.assignment.studentDocId,
    studentId: params.assignment.studentId,
    studentName: params.assignment.studentName,
    assignmentId: params.assignment.id,
    channel: params.channel,
    externalDelivered,
    recipientContact: params.recipientContact.slice(0, 200),
    note: params.note.trim().slice(0, 500),
    sentByEmail: actorEmail,
  };

  await setDoc(doc(db, 'feeReminders', reminderId), {
    ...reminder,
    createdAt: serverTimestamp(),
  });

  return { id: reminderId, ...reminder };
}

export async function listFinancialAuditLogs(): Promise<FinancialAuditLog[]> {
  return sortByTimestampDesc(await listSchoolCollection<FinancialAuditLog>('financialAuditLogs', 400));
}

export async function loadPaymentSettings(): Promise<PaymentSettings> {
  try {
    const snap = await getDoc(doc(db, 'paymentSettings', DEFAULT_SCHOOL_ID));
    if (snap.exists()) return snap.data() as PaymentSettings;
    return DEFAULT_PAYMENT_SETTINGS;
  } catch {
    return DEFAULT_PAYMENT_SETTINGS;
  }
}

export async function savePaymentSettings(settings: PaymentSettings): Promise<void> {
  try {
    await setDoc(doc(db, 'paymentSettings', DEFAULT_SCHOOL_ID), {
      ...settings,
      schoolId: DEFAULT_SCHOOL_ID,
      updatedAt: serverTimestamp(),
    });
    await writeFinancialAudit(
      'SAVE_PAYMENT_SETTINGS',
      'paymentSettings',
      DEFAULT_SCHOOL_ID,
      0,
      `Updated payment gateway policy (${settings.gatewayProvider}, testMode=${String(settings.testMode)}).`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `paymentSettings/${DEFAULT_SCHOOL_ID}`);
  }
}

export async function listPaymentGatewayOrders(): Promise<PaymentGatewayOrder[]> {
  return sortByTimestampDesc(await listSchoolCollection<PaymentGatewayOrder>('paymentGatewayOrders', 300));
}

export async function listPaymentGatewayEvents(): Promise<PaymentGatewayEvent[]> {
  return sortByTimestampDesc(await listSchoolCollection<PaymentGatewayEvent>('paymentGatewayEvents', 300));
}

// --- Backend Payment Gateway Endpoints ---

export interface GatewayStatusResponse {
  gatewayConfigured: boolean;
  provider: 'razorpay';
  keyId: string;
  testMode: boolean;
  webhookConfigured: boolean;
  requiredEnvVars: string[];
}

export async function fetchGatewayStatusFromServer(): Promise<GatewayStatusResponse> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  const token = await user.getIdToken();
  const resp = await fetch('/api/payments/gateway-status', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await resp.json();
  if (!resp.ok) throw new Error(data.error || 'Failed to check gateway status.');
  return data as GatewayStatusResponse;
}

export async function createGatewayOrderFlow(params: {
  assignment: StudentFeeAssignment;
  installmentId?: string;
  amountPaise: number;
}): Promise<{
  orderDocId: string;
  orderCode: string;
  providerOrderId: string;
  amountPaise: number;
  currency: string;
  keyId: string;
}> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Authentication required.');
  const token = await user.getIdToken();
  const idempotencyKey = `idem_${sanitizeIdSegment(params.assignment.id)}_${params.amountPaise}_${Date.now()}`;

  const resp = await fetch('/api/payments/create-order', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      amountPaise: params.amountPaise,
      assignmentId: params.assignment.id,
      installmentId: params.installmentId,
      studentDocId: params.assignment.studentDocId,
      studentName: params.assignment.studentName,
      idempotencyKey,
    }),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || 'Unable to create online payment order.');
  }

  const orderDocId = makeSafeId('pgord');
  await setDoc(doc(db, 'paymentGatewayOrders', orderDocId), {
    schoolId: DEFAULT_SCHOOL_ID,
    orderCode: data.orderCode,
    provider: 'razorpay',
    providerOrderId: data.providerOrderId,
    assignmentId: params.assignment.id,
    ...(params.installmentId ? { installmentId: params.installmentId } : {}),
    studentDocId: params.assignment.studentDocId,
    studentId: params.assignment.studentId,
    studentName: params.assignment.studentName,
    amountPaise: data.amountPaise,
    currency: data.currency || 'INR',
    status: 'created',
    idempotencyKey,
    createdByEmail: user.email.toLowerCase(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    orderDocId,
    orderCode: data.orderCode,
    providerOrderId: data.providerOrderId,
    amountPaise: data.amountPaise,
    currency: data.currency || 'INR',
    keyId: data.keyId,
  };
}

export async function verifyGatewayOrderAndRecordPayment(params: {
  orderDocId: string;
  assignment: StudentFeeAssignment;
  installmentsForAssignment: StudentFeeInstallment[];
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
  expectedAmountPaise: number;
  targetInstallmentId?: string;
}): Promise<{ payment: FeePayment; receipt: FeeReceipt }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  const token = await user.getIdToken();

  const resp = await fetch('/api/payments/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      razorpay_order_id: params.razorpay_order_id,
      razorpay_payment_id: params.razorpay_payment_id,
      razorpay_signature: params.razorpay_signature,
      expectedAmountPaise: params.expectedAmountPaise,
    }),
  });
  const verifyJson = await resp.json();
  if (!resp.ok || !verifyJson.verified) {
    await updateDoc(doc(db, 'paymentGatewayOrders', params.orderDocId), {
      status: 'failed',
      failureReason: verifyJson.error || 'Signature verification rejected',
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'paymentGatewayEvents', makeSafeId('pgevt')), {
      schoolId: DEFAULT_SCHOOL_ID,
      eventId: `verify_fail_${Date.now()}`,
      orderId: params.orderDocId,
      providerOrderId: params.razorpay_order_id,
      providerPaymentId: params.razorpay_payment_id,
      eventType: 'verification_failed',
      amountPaise: params.expectedAmountPaise,
      signatureVerified: false,
      payloadSummary: String(verifyJson.error || 'Verification rejected').slice(0, 400),
      createdAt: serverTimestamp(),
    });
    throw new Error(verifyJson.error || 'Payment signature verification failed.');
  }

  await updateDoc(doc(db, 'paymentGatewayOrders', params.orderDocId), {
    status: 'paid',
    providerPaymentId: params.razorpay_payment_id,
    updatedAt: serverTimestamp(),
  });

  await setDoc(doc(db, 'paymentGatewayEvents', makeSafeId('pgevt')), {
    schoolId: DEFAULT_SCHOOL_ID,
    eventId: `verify_ok_${params.razorpay_payment_id}`,
    orderId: params.orderDocId,
    providerOrderId: params.razorpay_order_id,
    providerPaymentId: params.razorpay_payment_id,
    eventType: 'payment.verified',
    amountPaise: params.expectedAmountPaise,
    signatureVerified: true,
    payloadSummary: `HMAC-SHA256 verified order ${params.razorpay_order_id} payment ${params.razorpay_payment_id}.`,
    createdAt: serverTimestamp(),
  });

  const today = new Date().toISOString().split('T')[0];
  return recordFeePayment({
    assignment: params.assignment,
    installmentsForAssignment: params.installmentsForAssignment,
    amountPaise: params.expectedAmountPaise,
    paymentDate: today,
    paymentMethod: 'online_gateway',
    transactionRef: params.razorpay_payment_id,
    remarks: `Verified online gateway order ${params.razorpay_order_id}`,
    targetInstallmentId: params.targetInstallmentId,
    gatewayOrderId: params.razorpay_order_id,
    gatewayPaymentId: params.razorpay_payment_id,
  });
}

// =========================================================================
// EXPORT / PRINT UTILITIES (CSV & Excel-Compatible Spreadsheet)
// =========================================================================

export function downloadCsvFile(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
