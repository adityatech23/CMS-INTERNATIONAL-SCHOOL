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
  AcademicSession,
  AdmissionApplication,
  AdmissionEnquiry,
  AdmissionEnquiryStatus,
  AdmissionSettings,
  AdmissionStatusHistory,
  ApplicationDocument,
  ApplicationStatus,
  EnquiryFollowup,
  EnquiryNote,
  NotificationLog,
  ParentRecord,
  ProtectedDocType,
  SchoolClass,
  SchoolSection,
  StaffInvite,
  StudentActivityLog,
  StudentDocument,
  StudentEnrollment,
  StudentGuardian,
  StudentPromotion,
  StudentRecord,
  StudentStatus,
  UserRole,
} from '../types/cms';
import {
  DEFAULT_ACADEMIC_SESSIONS,
  DEFAULT_ADMISSION_SETTINGS,
  DEFAULT_SCHOOL_CLASSES,
  DEFAULT_SCHOOL_SECTIONS,
} from '../data/defaultSchoolSeed';
import { makeSafeId, writeAuditLog } from './cmsService';

function generateAlphaNumSuffix(length = 5): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function makeBusinessCode(prefix: 'APP' | 'STU' | 'ADMNO' | 'PAR'): string {
  const year = new Date().getFullYear();
  return `${prefix}-${year}-${generateAlphaNumSuffix(5)}`;
}

// --- Idempotent Phase 2 Database Migration Runner ---
export async function runPhase2Migrations(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.email) return false;
  try {
    const mig2Ref = doc(db, 'schemaMigrations', '002_phase2_admissions_students');
    const mig2Snap = await getDoc(mig2Ref);
    if (mig2Snap.exists()) {
      return false;
    }

    const batch = writeBatch(db);
    const mig1Ref = doc(db, 'schemaMigrations', '001_phase1_cms');
    const mig1Snap = await getDoc(mig1Ref);
    if (!mig1Snap.exists()) {
      batch.set(mig1Ref, {
        schoolId: DEFAULT_SCHOOL_ID,
        version: '001',
        name: 'phase1_cms',
        appliedByEmail: user.email,
        appliedAt: serverTimestamp(),
      });
    }

    const settingsRef = doc(db, 'admissionSettings', DEFAULT_SCHOOL_ID);
    const settingsSnap = await getDoc(settingsRef);
    if (!settingsSnap.exists()) {
      batch.set(settingsRef, {
        ...DEFAULT_ADMISSION_SETTINGS,
        updatedAt: serverTimestamp(),
      });
    }

    const existingSessions = await getDocs(
      query(collection(db, 'academicSessions'), where('schoolId', '==', DEFAULT_SCHOOL_ID), limit(5)),
    );
    if (existingSessions.empty) {
      for (const s of DEFAULT_ACADEMIC_SESSIONS) {
        batch.set(doc(db, 'academicSessions', s.id), { ...s, createdAt: serverTimestamp() });
      }
    }

    const existingClasses = await getDocs(
      query(collection(db, 'schoolClasses'), where('schoolId', '==', DEFAULT_SCHOOL_ID), limit(5)),
    );
    if (existingClasses.empty) {
      for (const cls of DEFAULT_SCHOOL_CLASSES) {
        batch.set(doc(db, 'schoolClasses', cls.id), { ...cls, createdAt: serverTimestamp() });
      }
      for (const sec of DEFAULT_SCHOOL_SECTIONS) {
        batch.set(doc(db, 'schoolSections', sec.id), sec);
      }
    }

    batch.set(mig2Ref, {
      schoolId: DEFAULT_SCHOOL_ID,
      version: '002',
      name: 'phase2_admissions_students',
      appliedByEmail: user.email,
      appliedAt: serverTimestamp(),
    });

    await batch.commit();
    await writeAuditLog(
      'MIGRATION',
      'schemaMigrations',
      '002_phase2_admissions_students',
      'Applied Phase 2 Admissions & Student Management schema migration and seed records.',
    );
    return true;
  } catch (err) {
    console.warn('Phase 2 migration check skipped:', err);
    return false;
  }
}

// --- Protected File Storage & Authenticated Retrieval Helpers ---
export interface UploadedPrivateDocResult {
  docKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  secureUrl: string;
}

export async function uploadPrivateDocument(
  file: File,
  endpointType: 'application' | 'student',
): Promise<UploadedPrivateDocResult> {
  const formData = new FormData();
  formData.append('file', file);

  const headers: Record<string, string> = {};
  if (endpointType === 'student') {
    const user = auth.currentUser;
    if (!user) throw new Error('Authentication required for protected student uploads.');
    const token = await user.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  }

  const endpoint =
    endpointType === 'application'
      ? '/api/private-uploads/application-doc'
      : '/api/private-uploads/student-doc';

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: formData,
  });

  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || 'Document upload failed.');
  }
  return payload as UploadedPrivateDocResult;
}

export async function fetchProtectedDocumentBlob(secureUrl: string, download = false): Promise<Blob> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required to view protected documents.');
  if (!/^\/api\/private-files\/[a-zA-Z0-9._-]+$/.test(secureUrl)) {
    throw new Error('Invalid protected document URL.');
  }
  const token = await user.getIdToken();
  const url = download ? `${secureUrl}?download=1` : secureUrl;
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!response.ok) {
    const errPayload = await response.json().catch(() => ({}));
    throw new Error(errPayload.error || 'Unable to load protected document.');
  }
  return response.blob();
}

export async function syncStaffRegistryToServer(staffList: StaffInvite[]): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    const token = await user.getIdToken();
    await fetch('/api/staff-registry/sync', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        staff: staffList.map((s) => ({
          email: s.email,
          role: s.role,
          schoolId: s.schoolId || DEFAULT_SCHOOL_ID,
          active: s.active,
        })),
      }),
    });
  } catch (err) {
    console.warn('Staff registry sync skipped:', err);
  }
}

export async function fetchNotificationProviderStatus(): Promise<{
  providerConfigured: boolean;
  requiredEnvVars: string[];
}> {
  const user = auth.currentUser;
  if (!user) {
    return {
      providerConfigured: false,
      requiredEnvVars: ['NOTIFICATION_WEBHOOK_URL', 'NOTIFICATION_WEBHOOK_TOKEN'],
    };
  }
  const token = await user.getIdToken();
  const res = await fetch('/api/notifications/provider-status', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    return {
      providerConfigured: false,
      requiredEnvVars: ['NOTIFICATION_WEBHOOK_URL', 'NOTIFICATION_WEBHOOK_TOKEN'],
    };
  }
  return res.json();
}

export async function dispatchNotificationWebhook(payload: {
  eventType: string;
  title: string;
  message: string;
}): Promise<{ providerConfigured: boolean; externalDelivered: boolean; message?: string }> {
  const user = auth.currentUser;
  if (!user) {
    return { providerConfigured: false, externalDelivered: false };
  }
  const token = await user.getIdToken();
  const res = await fetch('/api/notifications/dispatch', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  return res.json();
}

// --- Public Online Admission Application Submission ---
export interface ApplicationSubmitPayload {
  enquiryId?: string;
  enquiryCode?: string;
  studentName: string;
  dob: string;
  gender: 'Female' | 'Male' | 'Other';
  nationality: string;
  bloodGroup?: string;
  applyingClass: string;
  academicSession: string;
  previousSchool?: string;
  fatherName: string;
  motherName: string;
  guardianName?: string;
  contactNumber: string;
  alternateNumber?: string;
  email: string;
  occupation?: string;
  currentAddress: string;
  permanentAddress: string;
  city: string;
  state: string;
  postalCode: string;
  parentConsentAccepted: true;
}

export interface StagedApplicationDocument {
  docType: ProtectedDocType;
  docLabel: string;
  fileName: string;
  docKey: string;
  secureUrl: string;
  mimeType: string;
  sizeBytes: number;
}

export async function submitAdmissionApplication(
  payload: ApplicationSubmitPayload,
  documents: StagedApplicationDocument[],
): Promise<{ applicationId: string; applicationNumber: string; submittedDate: string }> {
  const applicationId = makeSafeId('app');
  const applicationNumber = makeBusinessCode('APP');
  const submittedDate = new Date().toISOString().split('T')[0];

  const docData: Record<string, unknown> = {
    schoolId: DEFAULT_SCHOOL_ID,
    applicationNumber,
    studentName: payload.studentName.trim().slice(0, 120),
    dob: payload.dob.trim().slice(0, 32),
    gender: payload.gender,
    nationality: payload.nationality.trim().slice(0, 80),
    applyingClass: payload.applyingClass.trim().slice(0, 80),
    academicSession: payload.academicSession.trim().slice(0, 32),
    fatherName: payload.fatherName.trim().slice(0, 120),
    motherName: payload.motherName.trim().slice(0, 120),
    contactNumber: payload.contactNumber.trim().slice(0, 30),
    email: payload.email.trim().toLowerCase().slice(0, 200),
    currentAddress: payload.currentAddress.trim().slice(0, 500),
    permanentAddress: payload.permanentAddress.trim().slice(0, 500),
    city: payload.city.trim().slice(0, 80),
    state: payload.state.trim().slice(0, 80),
    postalCode: payload.postalCode.trim().slice(0, 24),
    parentConsentAccepted: true,
    status: 'submitted',
    submittedDate,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (payload.enquiryId?.trim()) docData.enquiryId = payload.enquiryId.trim().slice(0, 128);
  if (payload.enquiryCode?.trim()) docData.enquiryCode = payload.enquiryCode.trim().slice(0, 40);
  if (payload.bloodGroup?.trim()) docData.bloodGroup = payload.bloodGroup.trim().slice(0, 16);
  if (payload.previousSchool?.trim()) docData.previousSchool = payload.previousSchool.trim().slice(0, 160);
  if (payload.guardianName?.trim()) docData.guardianName = payload.guardianName.trim().slice(0, 120);
  if (payload.alternateNumber?.trim()) docData.alternateNumber = payload.alternateNumber.trim().slice(0, 30);
  if (payload.occupation?.trim()) docData.occupation = payload.occupation.trim().slice(0, 120);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'admissionApplications', applicationId), docData);

    for (const d of documents) {
      const docRefId = makeSafeId('adoc');
      batch.set(doc(db, 'applicationDocuments', docRefId), {
        schoolId: DEFAULT_SCHOOL_ID,
        applicationId,
        docType: d.docType,
        docLabel: d.docLabel.trim().slice(0, 120),
        fileName: d.fileName.trim().slice(0, 200),
        docKey: d.docKey.trim().slice(0, 160),
        secureUrl: d.secureUrl.trim().slice(0, 400),
        mimeType: d.mimeType.trim().slice(0, 100),
        sizeBytes: d.sizeBytes,
        verified: false,
        createdAt: serverTimestamp(),
      });
    }

    const notifId = makeSafeId('notif');
    batch.set(doc(db, 'notificationLogs', notifId), {
      schoolId: DEFAULT_SCHOOL_ID,
      eventType: 'new_application',
      title: `New Admission Application (${applicationNumber})`,
      message: `${payload.studentName.trim().slice(0, 80)} submitted an online application for ${payload.applyingClass.trim().slice(0, 40)} (${payload.academicSession}).`,
      targetRoles: ['super_admin', 'school_admin', 'admission_officer'],
      entityType: 'admissionApplications',
      entityId: applicationId,
      deliveryChannel: 'in_app',
      externalDelivered: false,
      readByUids: [],
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { applicationId, applicationNumber, submittedDate };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `admissionApplications/${applicationId}`);
  }
}

// --- School-scoped Phase 2 Collection Loaders ---
export async function listSchoolCollection<T>(colName: string, maxItems = 300): Promise<T[]> {
  try {
    const snap = await getDocs(
      query(collection(db, colName), where('schoolId', '==', DEFAULT_SCHOOL_ID), limit(maxItems)),
    );
    return snap.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colName);
  }
}

export async function listStudentsForRole(
  role: UserRole,
  assignedClasses: string[],
): Promise<StudentRecord[]> {
  if (role === 'teacher') {
    const cleanClasses = assignedClasses.map((c) => c.trim()).filter(Boolean);
    if (cleanClasses.length === 0) return [];
    const results: StudentRecord[] = [];
    for (let i = 0; i < cleanClasses.length; i += 10) {
      const chunk = cleanClasses.slice(i, i + 10);
      try {
        const snap = await getDocs(
          query(
            collection(db, 'students'),
            where('schoolId', '==', DEFAULT_SCHOOL_ID),
            where('className', 'in', chunk),
            limit(300),
          ),
        );
        snap.docs.forEach((d) => results.push({ ...(d.data() as StudentRecord), id: d.id }));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'students');
      }
    }
    return results;
  }
  return listSchoolCollection<StudentRecord>('students', 500);
}

export async function listEnrollmentsForRole(
  role: UserRole,
  assignedClasses: string[],
): Promise<StudentEnrollment[]> {
  if (role === 'teacher') {
    const cleanClasses = assignedClasses.map((c) => c.trim()).filter(Boolean);
    if (cleanClasses.length === 0) return [];
    const results: StudentEnrollment[] = [];
    for (let i = 0; i < cleanClasses.length; i += 10) {
      const chunk = cleanClasses.slice(i, i + 10);
      try {
        const snap = await getDocs(
          query(
            collection(db, 'studentEnrollments'),
            where('schoolId', '==', DEFAULT_SCHOOL_ID),
            where('className', 'in', chunk),
            limit(500),
          ),
        );
        snap.docs.forEach((d) => results.push({ ...(d.data() as StudentEnrollment), id: d.id }));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'studentEnrollments');
      }
    }
    return results;
  }
  return listSchoolCollection<StudentEnrollment>('studentEnrollments', 500);
}

// --- Enquiry CRM Operations ---
export async function updateEnquiryWorkflow(
  enquiry: AdmissionEnquiry,
  updates: {
    studentName?: string;
    dob?: string;
    gender?: 'Female' | 'Male' | 'Other';
    classApplyingFor?: string;
    academicYear?: string;
    parentName?: string;
    phone?: string;
    email?: string;
    address?: string;
    previousSchool?: string;
    message?: string;
    status: AdmissionEnquiryStatus;
    assignedStaffEmail?: string;
    assignedStaffName?: string;
    nextFollowUpDate?: string;
    internalNotes?: string;
    statusReason?: string;
  },
): Promise<void> {
  const actorEmail = auth.currentUser?.email || 'staff';
  try {
    const batch = writeBatch(db);
    const enqRef = doc(db, 'admissionEnquiries', enquiry.id);
    const patch: Record<string, unknown> = {
      status: updates.status,
      updatedAt: serverTimestamp(),
    };

    if (updates.studentName !== undefined) patch.studentName = updates.studentName.trim().slice(0, 120);
    if (updates.dob !== undefined) patch.dob = updates.dob.trim().slice(0, 32);
    if (updates.gender !== undefined) patch.gender = updates.gender;
    if (updates.classApplyingFor !== undefined)
      patch.classApplyingFor = updates.classApplyingFor.trim().slice(0, 80);
    if (updates.academicYear !== undefined) patch.academicYear = updates.academicYear.trim().slice(0, 32);
    if (updates.parentName !== undefined) patch.parentName = updates.parentName.trim().slice(0, 120);
    if (updates.phone !== undefined) patch.phone = updates.phone.trim().slice(0, 30);
    if (updates.email !== undefined) patch.email = updates.email.trim().toLowerCase().slice(0, 200);
    if (updates.address !== undefined) patch.address = updates.address.trim().slice(0, 500);
    if (updates.previousSchool !== undefined)
      patch.previousSchool = updates.previousSchool.trim().slice(0, 160);
    if (updates.message !== undefined) patch.message = updates.message.trim().slice(0, 2000);
    if (updates.assignedStaffEmail !== undefined)
      patch.assignedStaffEmail = updates.assignedStaffEmail.trim().toLowerCase().slice(0, 200);
    if (updates.assignedStaffName !== undefined)
      patch.assignedStaffName = updates.assignedStaffName.trim().slice(0, 120);
    if (updates.nextFollowUpDate !== undefined)
      patch.nextFollowUpDate = updates.nextFollowUpDate.trim().slice(0, 32);
    if (updates.internalNotes !== undefined)
      patch.internalNotes = updates.internalNotes.trim().slice(0, 2000);

    batch.update(enqRef, patch);

    if (updates.status !== enquiry.status) {
      const histId = makeSafeId('hist');
      batch.set(doc(db, 'admissionStatusHistory', histId), {
        schoolId: DEFAULT_SCHOOL_ID,
        entityType: 'enquiry',
        entityId: enquiry.id,
        fromStatus: enquiry.status,
        toStatus: updates.status,
        reason: (updates.statusReason || 'Status updated by admissions staff').slice(0, 300),
        changedByEmail: actorEmail,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    await writeAuditLog(
      'UPDATE_ENQUIRY',
      'admissionEnquiries',
      enquiry.id,
      `Updated enquiry ${enquiry.enquiryCode} (${enquiry.status} -> ${updates.status})`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `admissionEnquiries/${enquiry.id}`);
  }
}

export async function addEnquiryFollowup(payload: {
  enquiryId: string;
  enquiryCode: string;
  studentName: string;
  followUpDate: string;
  channel: EnquiryFollowup['channel'];
  remarks: string;
  assignedToEmail?: string;
}): Promise<void> {
  const actorEmail = auth.currentUser?.email || 'staff';
  const id = makeSafeId('fup');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'enquiryFollowups', id), {
      schoolId: DEFAULT_SCHOOL_ID,
      enquiryId: payload.enquiryId,
      enquiryCode: payload.enquiryCode,
      studentName: payload.studentName.slice(0, 120),
      followUpDate: payload.followUpDate,
      channel: payload.channel,
      remarks: payload.remarks.trim().slice(0, 1000),
      status: 'pending',
      assignedToEmail: (payload.assignedToEmail || actorEmail).toLowerCase().slice(0, 200),
      createdByEmail: actorEmail,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'admissionEnquiries', payload.enquiryId), {
      nextFollowUpDate: payload.followUpDate,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await writeAuditLog(
      'CREATE_FOLLOWUP',
      'enquiryFollowups',
      id,
      `Scheduled ${payload.channel} follow-up on ${payload.followUpDate} for ${payload.enquiryCode}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `enquiryFollowups/${id}`);
  }
}

export async function updateFollowupStatus(
  followup: EnquiryFollowup,
  status: EnquiryFollowup['status'],
  remarks?: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'enquiryFollowups', followup.id), {
      status,
      remarks: (remarks !== undefined ? remarks : followup.remarks || '').slice(0, 1000),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      'UPDATE_FOLLOWUP',
      'enquiryFollowups',
      followup.id,
      `Marked follow-up for ${followup.enquiryCode || followup.enquiryId} as ${status}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `enquiryFollowups/${followup.id}`);
  }
}

export async function addEnquiryNote(enquiryId: string, note: string): Promise<void> {
  const user = auth.currentUser;
  const actorEmail = user?.email || 'staff';
  const id = makeSafeId('note');
  try {
    await setDoc(doc(db, 'enquiryNotes', id), {
      schoolId: DEFAULT_SCHOOL_ID,
      enquiryId,
      note: note.trim().slice(0, 2000),
      authorEmail: actorEmail,
      authorName: (user?.displayName || actorEmail.split('@')[0]).slice(0, 120),
      createdAt: serverTimestamp(),
    });
    await writeAuditLog('ADD_NOTE', 'enquiryNotes', id, `Added internal note on enquiry ${enquiryId}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `enquiryNotes/${id}`);
  }
}

// --- Application Review & Conversion to Student ---
export async function saveAdmissionSettings(settings: AdmissionSettings): Promise<void> {
  try {
    await setDoc(doc(db, 'admissionSettings', DEFAULT_SCHOOL_ID), {
      schoolId: DEFAULT_SCHOOL_ID,
      applicationsOpen: settings.applicationsOpen,
      mandatoryDocuments: settings.mandatoryDocuments,
      instructions: (settings.instructions || '').slice(0, 2000),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      'UPDATE_SETTINGS',
      'admissionSettings',
      DEFAULT_SCHOOL_ID,
      'Updated online admission application mandatory document settings',
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `admissionSettings/${DEFAULT_SCHOOL_ID}`);
  }
}

export async function toggleApplicationDocVerified(
  docItem: ApplicationDocument,
  verified: boolean,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'applicationDocuments', docItem.id), { verified });
    await writeAuditLog(
      'VERIFY_DOC',
      'applicationDocuments',
      docItem.id,
      `${verified ? 'Verified' : 'Unverified'} document "${docItem.docLabel}" for application ${docItem.applicationId}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `applicationDocuments/${docItem.id}`);
  }
}

export async function reviewAdmissionApplication(
  application: AdmissionApplication,
  nextStatus: ApplicationStatus,
  rejectionReason = '',
): Promise<void> {
  const actorEmail = auth.currentUser?.email || 'staff';
  if (nextStatus === 'rejected' && rejectionReason.trim().length < 3) {
    throw new Error('Please provide a clear rejection reason.');
  }

  try {
    const batch = writeBatch(db);
    const patch: Record<string, unknown> = {
      status: nextStatus,
      reviewedByEmail: actorEmail,
      updatedAt: serverTimestamp(),
    };
    if (nextStatus === 'rejected') {
      patch.rejectionReason = rejectionReason.trim().slice(0, 500);
    }
    batch.update(doc(db, 'admissionApplications', application.id), patch);

    batch.set(doc(db, 'admissionStatusHistory', makeSafeId('hist')), {
      schoolId: DEFAULT_SCHOOL_ID,
      entityType: 'application',
      entityId: application.id,
      fromStatus: application.status,
      toStatus: nextStatus,
      reason: (rejectionReason || `Application status updated to ${nextStatus}`).slice(0, 300),
      changedByEmail: actorEmail,
      createdAt: serverTimestamp(),
    });

    if (nextStatus === 'approved' || nextStatus === 'rejected') {
      batch.set(doc(db, 'notificationLogs', makeSafeId('notif')), {
        schoolId: DEFAULT_SCHOOL_ID,
        eventType: nextStatus === 'approved' ? 'application_approved' : 'application_rejected',
        title: `Application ${application.applicationNumber} ${nextStatus === 'approved' ? 'Approved' : 'Rejected'}`,
        message: `${application.studentName} (${application.applyingClass}) application was marked ${nextStatus} by ${actorEmail}.`,
        targetRoles: ['super_admin', 'school_admin', 'admission_officer'],
        entityType: 'admissionApplications',
        entityId: application.id,
        deliveryChannel: 'in_app',
        externalDelivered: false,
        readByUids: [],
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    await writeAuditLog(
      'REVIEW_APPLICATION',
      'admissionApplications',
      application.id,
      `Marked application ${application.applicationNumber} as ${nextStatus}`,
    );

    if (nextStatus === 'approved' || nextStatus === 'rejected') {
      void dispatchNotificationWebhook({
        eventType: nextStatus === 'approved' ? 'application_approved' : 'application_rejected',
        title: `Application ${application.applicationNumber} ${nextStatus}`,
        message: `${application.studentName} (${application.applyingClass}) updated to ${nextStatus}.`,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `admissionApplications/${application.id}`);
  }
}

export async function convertApplicationToStudent(params: {
  application: AdmissionApplication;
  appDocuments: ApplicationDocument[];
  classId?: string;
  className: string;
  sectionId?: string;
  sectionName: string;
  academicSessionId?: string;
  academicSession: string;
  admissionDate: string;
}): Promise<{ studentDocId: string; studentId: string; admissionNumber: string }> {
  const {
    application,
    appDocuments,
    classId,
    className,
    sectionId,
    sectionName,
    academicSessionId,
    academicSession,
    admissionDate,
  } = params;

  if (application.status !== 'approved') {
    throw new Error('Only approved applications can be converted into student records.');
  }
  if (application.convertedStudentDocId) {
    throw new Error('This application has already been converted to a student record.');
  }

  // Duplicate guard query by applicationId
  const existingDup = await getDocs(
    query(
      collection(db, 'students'),
      where('schoolId', '==', DEFAULT_SCHOOL_ID),
      where('applicationId', '==', application.id),
      limit(1),
    ),
  );
  if (!existingDup.empty) {
    throw new Error('A student record already exists for this admission application.');
  }

  const actorEmail = auth.currentUser?.email || 'staff';
  const studentDocId = makeSafeId('stu');
  const studentId = makeBusinessCode('STU');
  const admissionNumber = makeBusinessCode('ADMNO');
  const normalizedParentEmail = application.email.trim().toLowerCase();

  // Check if parent already exists (prevent duplicate parent accounts)
  const existingParentSnap = await getDocs(
    query(
      collection(db, 'parents'),
      where('schoolId', '==', DEFAULT_SCHOOL_ID),
      where('email', '==', normalizedParentEmail),
      limit(1),
    ),
  );

  let parentDocId = makeSafeId('par');
  let existingParentData: ParentRecord | null = null;
  if (!existingParentSnap.empty) {
    parentDocId = existingParentSnap.docs[0].id;
    existingParentData = {
      ...(existingParentSnap.docs[0].data() as ParentRecord),
      id: parentDocId,
    };
  }

  const photoDoc = appDocuments.find((d) => d.docType === 'student_photo');

  try {
    const batch = writeBatch(db);

    if (existingParentData) {
      const nextLinked = Array.from(
        new Set([...(existingParentData.linkedStudentDocIds || []), studentDocId]),
      ).slice(0, 20);
      batch.update(doc(db, 'parents', parentDocId), {
        linkedStudentDocIds: nextLinked,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(doc(db, 'parents', parentDocId), {
        schoolId: DEFAULT_SCHOOL_ID,
        parentCode: makeBusinessCode('PAR'),
        fullName: application.fatherName.trim().slice(0, 120),
        contactNumber: application.contactNumber.trim().slice(0, 30),
        alternateNumber: (application.alternateNumber || '').slice(0, 30),
        email: normalizedParentEmail,
        address: application.currentAddress.trim().slice(0, 500),
        relationship: 'Father',
        occupation: (application.occupation || '').slice(0, 120),
        contactVerified: false,
        accountStatus: 'pending_portal',
        linkedStudentDocIds: [studentDocId],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'studentGuardians', makeSafeId('sguard')), {
      schoolId: DEFAULT_SCHOOL_ID,
      studentDocId,
      parentDocId,
      relationship: 'Father / Primary Guardian',
      isPrimary: true,
      createdAt: serverTimestamp(),
    });

    const studentPayload: Record<string, unknown> = {
      schoolId: DEFAULT_SCHOOL_ID,
      studentId,
      admissionNumber,
      applicationId: application.id,
      fullName: application.studentName.trim().slice(0, 120),
      dob: application.dob.trim().slice(0, 32),
      gender: application.gender,
      nationality: application.nationality.trim().slice(0, 80),
      address: application.currentAddress.trim().slice(0, 500),
      city: application.city.trim().slice(0, 80),
      state: application.state.trim().slice(0, 80),
      postalCode: application.postalCode.trim().slice(0, 24),
      primaryParentId: parentDocId,
      fatherName: application.fatherName.trim().slice(0, 120),
      motherName: application.motherName.trim().slice(0, 120),
      parentPhone: application.contactNumber.trim().slice(0, 30),
      parentEmail: normalizedParentEmail,
      relationship: 'Father',
      admissionDate,
      academicSession,
      className,
      sectionName,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (application.enquiryId) studentPayload.enquiryId = application.enquiryId;
    if (application.bloodGroup) studentPayload.bloodGroup = application.bloodGroup;
    if (application.guardianName) studentPayload.guardianName = application.guardianName;
    if (application.alternateNumber) studentPayload.alternatePhone = application.alternateNumber;
    if (application.previousSchool) studentPayload.previousSchool = application.previousSchool;
    if (academicSessionId) studentPayload.academicSessionId = academicSessionId;
    if (classId) studentPayload.classId = classId;
    if (sectionId) studentPayload.sectionId = sectionId;
    if (photoDoc) {
      studentPayload.photoDocKey = photoDoc.docKey;
      studentPayload.photoSecureUrl = photoDoc.secureUrl;
    }

    batch.set(doc(db, 'students', studentDocId), studentPayload);

    const enrollmentPayload: Record<string, unknown> = {
      schoolId: DEFAULT_SCHOOL_ID,
      studentDocId,
      studentId,
      academicSession,
      className,
      sectionName,
      enrollmentStatus: 'active',
      enrolledAt: admissionDate,
    };
    if (academicSessionId) enrollmentPayload.academicSessionId = academicSessionId;
    if (classId) enrollmentPayload.classId = classId;
    if (sectionId) enrollmentPayload.sectionId = sectionId;
    batch.set(doc(db, 'studentEnrollments', makeSafeId('enr')), enrollmentPayload);

    for (const appDoc of appDocuments) {
      batch.set(doc(db, 'studentDocuments', makeSafeId('sdoc')), {
        schoolId: DEFAULT_SCHOOL_ID,
        studentDocId,
        docType: appDoc.docType,
        docLabel: appDoc.docLabel,
        fileName: appDoc.fileName,
        docKey: appDoc.docKey,
        secureUrl: appDoc.secureUrl,
        mimeType: appDoc.mimeType,
        sizeBytes: appDoc.sizeBytes,
        uploadedByEmail: actorEmail,
        createdAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'studentActivityLogs', makeSafeId('sact')), {
      schoolId: DEFAULT_SCHOOL_ID,
      studentDocId,
      studentId,
      activityType: 'admission',
      description: `Student admitted via Application ${application.applicationNumber} to ${className} (${sectionName}) for ${academicSession}.`,
      performedByEmail: actorEmail,
      createdAt: serverTimestamp(),
    });

    batch.update(doc(db, 'admissionApplications', application.id), {
      status: 'converted',
      convertedStudentDocId: studentDocId,
      convertedStudentId: studentId,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'admissionStatusHistory', makeSafeId('hist')), {
      schoolId: DEFAULT_SCHOOL_ID,
      entityType: 'application',
      entityId: application.id,
      fromStatus: application.status,
      toStatus: 'converted',
      reason: `Converted to Student ${studentId} (${admissionNumber})`,
      changedByEmail: actorEmail,
      createdAt: serverTimestamp(),
    });

    if (application.enquiryId) {
      const enqSnap = await getDoc(doc(db, 'admissionEnquiries', application.enquiryId));
      if (enqSnap.exists()) {
        const prevEnqStatus = (enqSnap.data().status as string) || 'approved';
        batch.update(doc(db, 'admissionEnquiries', application.enquiryId), {
          status: 'converted_to_student',
          applicationId: application.id,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'admissionStatusHistory', makeSafeId('hist')), {
          schoolId: DEFAULT_SCHOOL_ID,
          entityType: 'enquiry',
          entityId: application.enquiryId,
          fromStatus: prevEnqStatus,
          toStatus: 'converted_to_student',
          reason: `Linked application ${application.applicationNumber} converted to Student ${studentId}`,
          changedByEmail: actorEmail,
          createdAt: serverTimestamp(),
        });
      }
    }

    batch.set(doc(db, 'notificationLogs', makeSafeId('notif')), {
      schoolId: DEFAULT_SCHOOL_ID,
      eventType: 'student_created',
      title: `New Student Enrolled (${studentId})`,
      message: `${application.studentName} enrolled into ${className} - Section ${sectionName} (${academicSession}).`,
      targetRoles: ['super_admin', 'school_admin', 'admission_officer', 'data_entry_operator'],
      entityType: 'students',
      entityId: studentDocId,
      deliveryChannel: 'in_app',
      externalDelivered: false,
      readByUids: [],
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    await writeAuditLog(
      'CONVERT_STUDENT',
      'students',
      studentDocId,
      `Converted application ${application.applicationNumber} to Student ${studentId} (${className} - ${sectionName})`,
    );

    return { studentDocId, studentId, admissionNumber };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `students/${studentDocId}`);
  }
}

// --- Direct / Manual Student Registration & Profile Updates ---
export async function registerStudentManually(payload: {
  fullName: string;
  dob: string;
  gender: 'Female' | 'Male' | 'Other';
  nationality?: string;
  bloodGroup?: string;
  address?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  studentContact?: string;
  fatherName: string;
  motherName: string;
  guardianName?: string;
  parentPhone: string;
  alternatePhone?: string;
  parentEmail: string;
  relationship?: 'Father' | 'Mother' | 'Guardian';
  admissionDate: string;
  academicSessionId?: string;
  academicSession: string;
  classId?: string;
  className: string;
  sectionId?: string;
  sectionName: string;
  previousSchool?: string;
  photoDoc?: UploadedPrivateDocResult | null;
}): Promise<{ studentDocId: string; studentId: string; admissionNumber: string }> {
  const actorEmail = auth.currentUser?.email || 'staff';
  const studentDocId = makeSafeId('stu');
  const studentId = makeBusinessCode('STU');
  const admissionNumber = makeBusinessCode('ADMNO');
  const normalizedEmail = payload.parentEmail.trim().toLowerCase();

  const existingParentSnap = await getDocs(
    query(
      collection(db, 'parents'),
      where('schoolId', '==', DEFAULT_SCHOOL_ID),
      where('email', '==', normalizedEmail),
      limit(1),
    ),
  );

  let parentDocId = makeSafeId('par');
  let existingParentData: ParentRecord | null = null;
  if (!existingParentSnap.empty) {
    parentDocId = existingParentSnap.docs[0].id;
    existingParentData = {
      ...(existingParentSnap.docs[0].data() as ParentRecord),
      id: parentDocId,
    };
  }

  try {
    const batch = writeBatch(db);

    if (existingParentData) {
      const nextLinked = Array.from(
        new Set([...(existingParentData.linkedStudentDocIds || []), studentDocId]),
      ).slice(0, 20);
      batch.update(doc(db, 'parents', parentDocId), {
        linkedStudentDocIds: nextLinked,
        updatedAt: serverTimestamp(),
      });
    } else {
      const primaryRel = payload.relationship || 'Father';
      const primaryParentName =
        primaryRel === 'Mother'
          ? payload.motherName
          : primaryRel === 'Guardian' && payload.guardianName
            ? payload.guardianName
            : payload.fatherName;
      batch.set(doc(db, 'parents', parentDocId), {
        schoolId: DEFAULT_SCHOOL_ID,
        parentCode: makeBusinessCode('PAR'),
        fullName: primaryParentName.trim().slice(0, 120),
        contactNumber: payload.parentPhone.trim().slice(0, 30),
        alternateNumber: (payload.alternatePhone || '').slice(0, 30),
        email: normalizedEmail,
        address: (payload.address || 'Registered on campus').trim().slice(0, 500),
        relationship: primaryRel,
        contactVerified: false,
        accountStatus: 'pending_portal',
        linkedStudentDocIds: [studentDocId],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'studentGuardians', makeSafeId('sguard')), {
      schoolId: DEFAULT_SCHOOL_ID,
      studentDocId,
      parentDocId,
      relationship: payload.relationship || 'Father',
      isPrimary: true,
      createdAt: serverTimestamp(),
    });

    const studentPayload: Record<string, unknown> = {
      schoolId: DEFAULT_SCHOOL_ID,
      studentId,
      admissionNumber,
      fullName: payload.fullName.trim().slice(0, 120),
      dob: payload.dob.trim().slice(0, 32),
      gender: payload.gender,
      nationality: (payload.nationality || 'Indian').trim().slice(0, 80),
      address: (payload.address || '').trim().slice(0, 500),
      city: (payload.city || '').trim().slice(0, 80),
      state: (payload.state || '').trim().slice(0, 80),
      postalCode: (payload.postalCode || '').trim().slice(0, 24),
      primaryParentId: parentDocId,
      fatherName: payload.fatherName.trim().slice(0, 120),
      motherName: payload.motherName.trim().slice(0, 120),
      parentPhone: payload.parentPhone.trim().slice(0, 30),
      parentEmail: normalizedEmail,
      relationship: payload.relationship || 'Father',
      admissionDate: payload.admissionDate,
      academicSession: payload.academicSession,
      className: payload.className,
      sectionName: payload.sectionName,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (payload.bloodGroup) studentPayload.bloodGroup = payload.bloodGroup.trim().slice(0, 16);
    if (payload.studentContact) studentPayload.studentContact = payload.studentContact.trim().slice(0, 30);
    if (payload.guardianName) studentPayload.guardianName = payload.guardianName.trim().slice(0, 120);
    if (payload.alternatePhone) studentPayload.alternatePhone = payload.alternatePhone.trim().slice(0, 30);
    if (payload.previousSchool) studentPayload.previousSchool = payload.previousSchool.trim().slice(0, 160);
    if (payload.academicSessionId) studentPayload.academicSessionId = payload.academicSessionId;
    if (payload.classId) studentPayload.classId = payload.classId;
    if (payload.sectionId) studentPayload.sectionId = payload.sectionId;
    if (payload.photoDoc) {
      studentPayload.photoDocKey = payload.photoDoc.docKey;
      studentPayload.photoSecureUrl = payload.photoDoc.secureUrl;
      batch.set(doc(db, 'studentDocuments', makeSafeId('sdoc')), {
        schoolId: DEFAULT_SCHOOL_ID,
        studentDocId,
        docType: 'student_photo',
        docLabel: 'Student Photograph',
        fileName: payload.photoDoc.fileName,
        docKey: payload.photoDoc.docKey,
        secureUrl: payload.photoDoc.secureUrl,
        mimeType: payload.photoDoc.mimeType,
        sizeBytes: payload.photoDoc.sizeBytes,
        uploadedByEmail: actorEmail,
        createdAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'students', studentDocId), studentPayload);

    const enrollmentPayload: Record<string, unknown> = {
      schoolId: DEFAULT_SCHOOL_ID,
      studentDocId,
      studentId,
      academicSession: payload.academicSession,
      className: payload.className,
      sectionName: payload.sectionName,
      enrollmentStatus: 'active',
      enrolledAt: payload.admissionDate,
    };
    if (payload.academicSessionId) enrollmentPayload.academicSessionId = payload.academicSessionId;
    if (payload.classId) enrollmentPayload.classId = payload.classId;
    if (payload.sectionId) enrollmentPayload.sectionId = payload.sectionId;
    batch.set(doc(db, 'studentEnrollments', makeSafeId('enr')), enrollmentPayload);

    batch.set(doc(db, 'studentActivityLogs', makeSafeId('sact')), {
      schoolId: DEFAULT_SCHOOL_ID,
      studentDocId,
      studentId,
      activityType: 'admission',
      description: `Student registered manually into ${payload.className} - Section ${payload.sectionName} (${payload.academicSession}).`,
      performedByEmail: actorEmail,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'notificationLogs', makeSafeId('notif')), {
      schoolId: DEFAULT_SCHOOL_ID,
      eventType: 'student_created',
      title: `New Student Registered (${studentId})`,
      message: `${payload.fullName} registered in ${payload.className} - Section ${payload.sectionName} (${payload.academicSession}).`,
      targetRoles: ['super_admin', 'school_admin', 'data_entry_operator'],
      entityType: 'students',
      entityId: studentDocId,
      deliveryChannel: 'in_app',
      externalDelivered: false,
      readByUids: [],
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    await writeAuditLog(
      'CREATE_STUDENT',
      'students',
      studentDocId,
      `Registered student ${payload.fullName} (${studentId}) in ${payload.className} - ${payload.sectionName}`,
    );

    return { studentDocId, studentId, admissionNumber };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `students/${studentDocId}`);
  }
}

export async function updateStudentProfile(
  existing: StudentRecord,
  updates: {
    fullName: string;
    dob: string;
    gender: 'Female' | 'Male' | 'Other';
    nationality?: string;
    bloodGroup?: string;
    address?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    studentContact?: string;
    fatherName: string;
    motherName: string;
    guardianName?: string;
    parentPhone: string;
    alternatePhone?: string;
    parentEmail: string;
    classId?: string;
    className: string;
    sectionId?: string;
    sectionName: string;
    academicSessionId?: string;
    academicSession: string;
    status: StudentStatus;
    photoDoc?: UploadedPrivateDocResult | null;
  },
): Promise<void> {
  const actorEmail = auth.currentUser?.email || 'staff';
  const classChanged = updates.className !== existing.className;
  const sectionChanged = updates.sectionName !== existing.sectionName;
  const statusChanged = updates.status !== existing.status;

  try {
    const batch = writeBatch(db);
    const patch: Record<string, unknown> = {
      fullName: updates.fullName.trim().slice(0, 120),
      dob: updates.dob.trim().slice(0, 32),
      gender: updates.gender,
      nationality: (updates.nationality || existing.nationality || 'Indian').slice(0, 80),
      bloodGroup: (updates.bloodGroup || '').slice(0, 16),
      address: (updates.address || '').slice(0, 500),
      city: (updates.city || '').slice(0, 80),
      state: (updates.state || '').slice(0, 80),
      postalCode: (updates.postalCode || '').slice(0, 24),
      studentContact: (updates.studentContact || '').slice(0, 30),
      fatherName: updates.fatherName.trim().slice(0, 120),
      motherName: updates.motherName.trim().slice(0, 120),
      guardianName: (updates.guardianName || '').slice(0, 120),
      parentPhone: updates.parentPhone.trim().slice(0, 30),
      alternatePhone: (updates.alternatePhone || '').slice(0, 30),
      parentEmail: updates.parentEmail.trim().toLowerCase().slice(0, 200),
      className: updates.className,
      sectionName: updates.sectionName,
      academicSession: updates.academicSession,
      status: updates.status,
      updatedAt: serverTimestamp(),
    };
    if (updates.classId) patch.classId = updates.classId;
    if (updates.sectionId) patch.sectionId = updates.sectionId;
    if (updates.academicSessionId) patch.academicSessionId = updates.academicSessionId;
    if (updates.photoDoc) {
      patch.photoDocKey = updates.photoDoc.docKey;
      patch.photoSecureUrl = updates.photoDoc.secureUrl;
    }

    batch.update(doc(db, 'students', existing.id), patch);

    if (classChanged || sectionChanged) {
      const activeEnrSnap = await getDocs(
        query(
          collection(db, 'studentEnrollments'),
          where('schoolId', '==', DEFAULT_SCHOOL_ID),
          where('studentDocId', '==', existing.id),
          where('enrollmentStatus', '==', 'active'),
          limit(5),
        ),
      );
      activeEnrSnap.docs.forEach((d) => {
        batch.update(doc(db, 'studentEnrollments', d.id), {
          classId: updates.classId || '',
          className: updates.className,
          sectionId: updates.sectionId || '',
          sectionName: updates.sectionName,
        });
      });
    }

    let activityType: StudentActivityLog['activityType'] = 'profile_update';
    const changes: string[] = [];
    if (classChanged) {
      activityType = 'class_change';
      changes.push(`Class changed from ${existing.className} to ${updates.className}`);
    }
    if (sectionChanged) {
      if (!classChanged) activityType = 'section_change';
      changes.push(`Section changed from ${existing.sectionName} to ${updates.sectionName}`);
    }
    if (statusChanged) {
      if (!classChanged && !sectionChanged) activityType = 'status_change';
      changes.push(`Status changed from ${existing.status} to ${updates.status}`);
    }
    if (changes.length === 0) {
      changes.push('Updated student profile and guardian information');
    }

    batch.set(doc(db, 'studentActivityLogs', makeSafeId('sact')), {
      schoolId: DEFAULT_SCHOOL_ID,
      studentDocId: existing.id,
      studentId: existing.studentId,
      activityType,
      description: changes.join('; ').slice(0, 500),
      performedByEmail: actorEmail,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    await writeAuditLog(
      'UPDATE_STUDENT',
      'students',
      existing.id,
      `Updated student ${existing.studentId}: ${changes.join('; ')}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `students/${existing.id}`);
  }
}

export async function addStudentProtectedDocument(params: {
  student: StudentRecord;
  docType: ProtectedDocType;
  docLabel: string;
  uploaded: UploadedPrivateDocResult;
}): Promise<void> {
  const actorEmail = auth.currentUser?.email || 'staff';
  const id = makeSafeId('sdoc');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'studentDocuments', id), {
      schoolId: DEFAULT_SCHOOL_ID,
      studentDocId: params.student.id,
      docType: params.docType,
      docLabel: params.docLabel.trim().slice(0, 120),
      fileName: params.uploaded.fileName.slice(0, 200),
      docKey: params.uploaded.docKey,
      secureUrl: params.uploaded.secureUrl,
      mimeType: params.uploaded.mimeType,
      sizeBytes: params.uploaded.sizeBytes,
      uploadedByEmail: actorEmail,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'studentActivityLogs', makeSafeId('sact')), {
      schoolId: DEFAULT_SCHOOL_ID,
      studentDocId: params.student.id,
      studentId: params.student.studentId,
      activityType: 'document_upload',
      description: `Uploaded protected document "${params.docLabel}" (${params.uploaded.fileName}).`,
      performedByEmail: actorEmail,
      createdAt: serverTimestamp(),
    });
    if (params.docType === 'student_photo') {
      batch.update(doc(db, 'students', params.student.id), {
        photoDocKey: params.uploaded.docKey,
        photoSecureUrl: params.uploaded.secureUrl,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await writeAuditLog(
      'UPLOAD_STUDENT_DOC',
      'studentDocuments',
      id,
      `Uploaded "${params.docLabel}" for student ${params.student.studentId}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `studentDocuments/${id}`);
  }
}

export async function deleteStudentDocument(docItem: StudentDocument): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  try {
    await deleteDoc(doc(db, 'studentDocuments', docItem.id));
    const token = await user.getIdToken();
    await fetch(`/api/private-files/${encodeURIComponent(docItem.docKey)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
    await writeAuditLog(
      'DELETE_STUDENT_DOC',
      'studentDocuments',
      docItem.id,
      `Deleted protected student document "${docItem.docLabel}"`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `studentDocuments/${docItem.id}`);
  }
}

// --- Classes, Sections & Academic Sessions CRUD + Safe Delete ---
export async function saveSchoolClass(cls: SchoolClass): Promise<void> {
  try {
    await setDoc(doc(db, 'schoolClasses', cls.id), {
      schoolId: DEFAULT_SCHOOL_ID,
      className: cls.className.trim().slice(0, 80),
      programName: cls.programName.trim().slice(0, 120),
      displayOrder: Number(cls.displayOrder) || 1,
      status: cls.status,
      createdAt: cls.createdAt || serverTimestamp(),
    });
    await writeAuditLog('SAVE_CLASS', 'schoolClasses', cls.id, `Saved class "${cls.className}"`);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `schoolClasses/${cls.id}`);
  }
}

export async function deleteSchoolClassSafely(cls: SchoolClass): Promise<void> {
  const [secSnap, stuSnap] = await Promise.all([
    getDocs(
      query(
        collection(db, 'schoolSections'),
        where('schoolId', '==', DEFAULT_SCHOOL_ID),
        where('classId', '==', cls.id),
        limit(1),
      ),
    ),
    getDocs(
      query(
        collection(db, 'students'),
        where('schoolId', '==', DEFAULT_SCHOOL_ID),
        where('className', '==', cls.className),
        limit(1),
      ),
    ),
  ]);

  if (!secSnap.empty) {
    throw new Error(`Cannot delete "${cls.className}" while sections are assigned to it. Remove sections first.`);
  }
  if (!stuSnap.empty) {
    throw new Error(`Cannot delete "${cls.className}" because enrolled students belong to this class.`);
  }

  try {
    await deleteDoc(doc(db, 'schoolClasses', cls.id));
    await writeAuditLog('DELETE_CLASS', 'schoolClasses', cls.id, `Deleted class "${cls.className}"`);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `schoolClasses/${cls.id}`);
  }
}

export async function saveSchoolSection(sec: SchoolSection): Promise<void> {
  try {
    await setDoc(doc(db, 'schoolSections', sec.id), {
      schoolId: DEFAULT_SCHOOL_ID,
      classId: sec.classId,
      className: sec.className.trim().slice(0, 80),
      sectionName: sec.sectionName.trim().slice(0, 40),
      classTeacherEmail: (sec.classTeacherEmail || '').trim().toLowerCase().slice(0, 200),
      classTeacherName: (sec.classTeacherName || '').trim().slice(0, 120),
      roomNumber: (sec.roomNumber || '').trim().slice(0, 40),
      capacity: Math.max(1, Math.min(200, Number(sec.capacity) || 30)),
      status: sec.status,
    });
    await writeAuditLog(
      'SAVE_SECTION',
      'schoolSections',
      sec.id,
      `Saved section ${sec.className} - ${sec.sectionName}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `schoolSections/${sec.id}`);
  }
}

export async function deleteSchoolSectionSafely(sec: SchoolSection): Promise<void> {
  const stuSnap = await getDocs(
    query(
      collection(db, 'students'),
      where('schoolId', '==', DEFAULT_SCHOOL_ID),
      where('className', '==', sec.className),
      where('sectionName', '==', sec.sectionName),
      limit(1),
    ),
  );
  if (!stuSnap.empty) {
    throw new Error(
      `Cannot delete ${sec.className} - ${sec.sectionName} while students are enrolled in this section.`,
    );
  }
  try {
    await deleteDoc(doc(db, 'schoolSections', sec.id));
    await writeAuditLog(
      'DELETE_SECTION',
      'schoolSections',
      sec.id,
      `Deleted section ${sec.className} - ${sec.sectionName}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `schoolSections/${sec.id}`);
  }
}

export async function saveAcademicSession(
  session: AcademicSession,
  allSessions: AcademicSession[],
): Promise<void> {
  try {
    const batch = writeBatch(db);
    if (session.isCurrent) {
      for (const other of allSessions) {
        if (other.id !== session.id && other.isCurrent) {
          batch.update(doc(db, 'academicSessions', other.id), { isCurrent: false });
        }
      }
    }
    batch.set(doc(db, 'academicSessions', session.id), {
      schoolId: DEFAULT_SCHOOL_ID,
      label: session.label.trim().slice(0, 32),
      startDate: session.startDate,
      endDate: session.endDate,
      isCurrent: session.isCurrent,
      status: session.status,
      createdAt: session.createdAt || serverTimestamp(),
    });
    await batch.commit();
    await writeAuditLog(
      'SAVE_SESSION',
      'academicSessions',
      session.id,
      `Saved academic session ${session.label} (${session.status})`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `academicSessions/${session.id}`);
  }
}

// --- Bulk Student Promotion System ---
export async function executeBulkStudentPromotion(params: {
  items: Array<{
    student: StudentRecord;
    action: 'promote' | 'retain' | 'transfer' | 'inactive';
    remarks?: string;
  }>;
  fromSession: string;
  targetSession: AcademicSession;
  targetClass?: SchoolClass;
  targetSection?: SchoolSection;
}): Promise<number> {
  const actorEmail = auth.currentUser?.email || 'staff';
  const today = new Date().toISOString().split('T')[0];

  if (params.items.some((i) => i.action === 'promote') && !params.targetClass) {
    throw new Error('Target class is required when promoting students.');
  }

  const allActiveEnrollmentsSnap = await getDocs(
    query(
      collection(db, 'studentEnrollments'),
      where('schoolId', '==', DEFAULT_SCHOOL_ID),
      where('enrollmentStatus', '==', 'active'),
      limit(500),
    ),
  );
  const activeByStudent = new Map<string, string[]>();
  allActiveEnrollmentsSnap.docs.forEach((d) => {
    const sDocId = d.data().studentDocId as string;
    const arr = activeByStudent.get(sDocId) || [];
    arr.push(d.id);
    activeByStudent.set(sDocId, arr);
  });

  try {
    const batch = writeBatch(db);
    let processed = 0;

    for (const item of params.items) {
      const { student, action, remarks } = item;
      const toClassName =
        action === 'promote' && params.targetClass ? params.targetClass.className : student.className;
      const toClassId =
        action === 'promote' && params.targetClass ? params.targetClass.id : student.classId || '';
      const toSectionName =
        action === 'promote' && params.targetSection
          ? params.targetSection.sectionName
          : student.sectionName;
      const toSectionId =
        action === 'promote' && params.targetSection
          ? params.targetSection.id
          : student.sectionId || '';

      const closedStatus =
        action === 'promote'
          ? 'promoted'
          : action === 'retain'
            ? 'retained'
            : action === 'transfer'
              ? 'transferred'
              : 'inactive';

      const existingActiveEnr = activeByStudent.get(student.id) || [];
      for (const enrId of existingActiveEnr) {
        batch.update(doc(db, 'studentEnrollments', enrId), {
          enrollmentStatus: closedStatus,
          closedAt: today,
        });
      }

      if (action === 'promote' || action === 'retain') {
        const newEnr: Record<string, unknown> = {
          schoolId: DEFAULT_SCHOOL_ID,
          studentDocId: student.id,
          studentId: student.studentId,
          academicSessionId: params.targetSession.id,
          academicSession: params.targetSession.label,
          className: toClassName,
          sectionName: toSectionName,
          enrollmentStatus: 'active',
          enrolledAt: today,
        };
        if (toClassId) newEnr.classId = toClassId;
        if (toSectionId) newEnr.sectionId = toSectionId;
        batch.set(doc(db, 'studentEnrollments', makeSafeId('enr')), newEnr);
      }

      const studentPatch: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (action === 'promote') {
        studentPatch.academicSessionId = params.targetSession.id;
        studentPatch.academicSession = params.targetSession.label;
        studentPatch.className = toClassName;
        studentPatch.sectionName = toSectionName;
        if (toClassId) studentPatch.classId = toClassId;
        if (toSectionId) studentPatch.sectionId = toSectionId;
        studentPatch.status = 'active';
      } else if (action === 'retain') {
        studentPatch.academicSessionId = params.targetSession.id;
        studentPatch.academicSession = params.targetSession.label;
        studentPatch.status = 'retained';
      } else if (action === 'transfer') {
        studentPatch.status = 'transferred';
      } else {
        studentPatch.status = 'inactive';
      }
      batch.update(doc(db, 'students', student.id), studentPatch);

      batch.set(doc(db, 'studentPromotions', makeSafeId('prom')), {
        schoolId: DEFAULT_SCHOOL_ID,
        studentDocId: student.id,
        studentId: student.studentId,
        studentName: student.fullName,
        fromSession: params.fromSession,
        fromClassName: student.className,
        fromSectionName: student.sectionName,
        toSession: params.targetSession.label,
        toClassName,
        toSectionName,
        action,
        remarks: (remarks || '').slice(0, 300),
        promotedByEmail: actorEmail,
        createdAt: serverTimestamp(),
      });

      batch.set(doc(db, 'studentActivityLogs', makeSafeId('sact')), {
        schoolId: DEFAULT_SCHOOL_ID,
        studentDocId: student.id,
        studentId: student.studentId,
        activityType: action === 'promote' || action === 'retain' ? 'promotion' : 'status_change',
        description:
          action === 'promote'
            ? `Promoted from ${student.className} (${params.fromSession}) to ${toClassName} - ${toSectionName} (${params.targetSession.label}).`
            : action === 'retain'
              ? `Retained in ${student.className} for session ${params.targetSession.label}.`
              : `Marked ${action} from ${student.className} (${params.fromSession}).`,
        performedByEmail: actorEmail,
        createdAt: serverTimestamp(),
      });

      processed += 1;
    }

    await batch.commit();
    await writeAuditLog(
      'BULK_PROMOTION',
      'studentPromotions',
      params.targetSession.id,
      `Processed promotion workflow for ${processed} students from ${params.fromSession} -> ${params.targetSession.label}`,
    );
    return processed;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'studentPromotions');
  }
}

// --- Parent / Guardian Operations ---
export async function saveParentRecord(parent: ParentRecord): Promise<void> {
  try {
    await setDoc(doc(db, 'parents', parent.id), {
      schoolId: DEFAULT_SCHOOL_ID,
      parentCode: parent.parentCode,
      fullName: parent.fullName.trim().slice(0, 120),
      contactNumber: parent.contactNumber.trim().slice(0, 30),
      alternateNumber: (parent.alternateNumber || '').trim().slice(0, 30),
      email: parent.email.trim().toLowerCase().slice(0, 200),
      address: parent.address.trim().slice(0, 500),
      relationship: parent.relationship,
      occupation: (parent.occupation || '').trim().slice(0, 120),
      contactVerified: Boolean(parent.contactVerified),
      accountStatus: parent.accountStatus,
      linkedStudentDocIds: (parent.linkedStudentDocIds || []).slice(0, 20),
      createdAt: parent.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      'SAVE_PARENT',
      'parents',
      parent.id,
      `Updated guardian profile "${parent.fullName}" (${parent.parentCode})`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `parents/${parent.id}`);
  }
}

export async function linkStudentToParent(
  parent: ParentRecord,
  student: StudentRecord,
  relationshipLabel: string,
  isPrimary: boolean,
): Promise<void> {
  const nextLinked = Array.from(new Set([...(parent.linkedStudentDocIds || []), student.id])).slice(
    0,
    20,
  );
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'parents', parent.id), {
      linkedStudentDocIds: nextLinked,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'studentGuardians', makeSafeId('sguard')), {
      schoolId: DEFAULT_SCHOOL_ID,
      studentDocId: student.id,
      parentDocId: parent.id,
      relationship: relationshipLabel.trim().slice(0, 40) || parent.relationship,
      isPrimary,
      createdAt: serverTimestamp(),
    });
    if (isPrimary) {
      batch.update(doc(db, 'students', student.id), {
        primaryParentId: parent.id,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await writeAuditLog(
      'LINK_GUARDIAN',
      'studentGuardians',
      student.id,
      `Linked guardian ${parent.parentCode} to student ${student.studentId}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `parents/${parent.id}`);
  }
}

// --- Notifications ---
export async function markNotificationRead(notif: NotificationLog, uid: string): Promise<void> {
  if (!uid || notif.readByUids.includes(uid)) return;
  try {
    const nextRead = Array.from(new Set([...notif.readByUids, uid])).slice(0, 100);
    await updateDoc(doc(db, 'notificationLogs', notif.id), {
      readByUids: nextRead,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notificationLogs/${notif.id}`);
  }
}
