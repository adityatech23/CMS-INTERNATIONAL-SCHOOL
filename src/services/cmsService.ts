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
  AcademicClass,
  AcademicProgram,
  AcademicSession,
  AcademicYear,
  Achievement,
  AdmissionEnquiry,
  AdmissionSettings,
  AuditLog,
  ContactEnquiry,
  Facility,
  GalleryCategory,
  GalleryItem,
  HomepageSettings,
  ManagementMember,
  MediaFile,
  NewsArticle,
  Notice,
  PublicDocument,
  SchoolClass,
  SchoolEvent,
  SchoolMessage,
  SchoolSettings,
  SeoMetadata,
  StaffInvite,
  WebsitePage,
  WebsiteSection,
} from '../types/cms';
import {
  DEFAULT_ACADEMIC_CLASSES,
  DEFAULT_ACADEMIC_PROGRAMS,
  DEFAULT_ACADEMIC_SESSIONS,
  DEFAULT_ACADEMIC_YEARS,
  DEFAULT_ACHIEVEMENTS,
  DEFAULT_ADMISSION_SETTINGS,
  DEFAULT_EVENTS,
  DEFAULT_FACILITIES,
  DEFAULT_GALLERY_CATEGORIES,
  DEFAULT_GALLERY_ITEMS,
  DEFAULT_HOMEPAGE_SETTINGS,
  DEFAULT_MANAGEMENT_MEMBERS,
  DEFAULT_NEWS_ARTICLES,
  DEFAULT_NOTICES,
  DEFAULT_PUBLIC_DOCUMENTS,
  DEFAULT_SCHOOL_CLASSES,
  DEFAULT_SCHOOL_MESSAGES,
  DEFAULT_SCHOOL_SETTINGS,
  DEFAULT_SEO_METADATA,
  DEFAULT_WEBSITE_PAGES,
  DEFAULT_WEBSITE_SECTIONS,
} from '../data/defaultSchoolSeed';

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
}

export async function writeAuditLog(
  action: string,
  entityType: string,
  entityId: string,
  summary: string,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) return;
  const id = makeSafeId('log');
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      schoolId: DEFAULT_SCHOOL_ID,
      actorUid: user.uid,
      actorEmail: user.email,
      action: action.slice(0, 80),
      entityType: entityType.slice(0, 80),
      entityId: entityId.slice(0, 128),
      summary: summary.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Audit log write skipped:', err);
  }
}

export async function initializeSchoolDatabaseIfEmpty(): Promise<boolean> {
  try {
    const existingSettings = await getDoc(doc(db, 'schoolSettings', DEFAULT_SCHOOL_ID));
    if (existingSettings.exists()) {
      return false;
    }

    const batch = writeBatch(db);

    batch.set(doc(db, 'schools', DEFAULT_SCHOOL_ID), {
      schoolId: DEFAULT_SCHOOL_ID,
      name: DEFAULT_SCHOOL_SETTINGS.schoolName,
      board: DEFAULT_SCHOOL_SETTINGS.board,
      establishedYear: DEFAULT_SCHOOL_SETTINGS.establishedYear,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'schoolSettings', DEFAULT_SCHOOL_ID), {
      ...DEFAULT_SCHOOL_SETTINGS,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'homepageSettings', DEFAULT_SCHOOL_ID), {
      ...DEFAULT_HOMEPAGE_SETTINGS,
      updatedAt: serverTimestamp(),
    });

    for (const msg of DEFAULT_SCHOOL_MESSAGES) {
      batch.set(doc(db, 'schoolMessages', msg.id), { ...msg, updatedAt: serverTimestamp() });
    }
    for (const member of DEFAULT_MANAGEMENT_MEMBERS) {
      batch.set(doc(db, 'managementMembers', member.id), { ...member, updatedAt: serverTimestamp() });
    }
    for (const ay of DEFAULT_ACADEMIC_YEARS) {
      batch.set(doc(db, 'academicYears', ay.id), ay);
    }
    for (const prog of DEFAULT_ACADEMIC_PROGRAMS) {
      batch.set(doc(db, 'academicPrograms', prog.id), prog);
    }
    for (const cls of DEFAULT_ACADEMIC_CLASSES) {
      batch.set(doc(db, 'academicClasses', cls.id), cls);
    }
    for (const fac of DEFAULT_FACILITIES) {
      batch.set(doc(db, 'facilities', fac.id), fac);
    }
    for (const cat of DEFAULT_GALLERY_CATEGORIES) {
      batch.set(doc(db, 'galleryCategories', cat.id), cat);
    }
    for (const item of DEFAULT_GALLERY_ITEMS) {
      batch.set(doc(db, 'galleries', item.id), { ...item, createdAt: serverTimestamp() });
    }
    for (const article of DEFAULT_NEWS_ARTICLES) {
      batch.set(doc(db, 'newsArticles', article.id), { ...article, createdAt: serverTimestamp() });
    }
    for (const evt of DEFAULT_EVENTS) {
      batch.set(doc(db, 'events', evt.id), evt);
    }
    for (const notice of DEFAULT_NOTICES) {
      batch.set(doc(db, 'notices', notice.id), notice);
    }
    for (const pubDoc of DEFAULT_PUBLIC_DOCUMENTS) {
      batch.set(doc(db, 'publicDocuments', pubDoc.id), pubDoc);
    }
    for (const ach of DEFAULT_ACHIEVEMENTS) {
      batch.set(doc(db, 'achievements', ach.id), ach);
    }
    for (const page of DEFAULT_WEBSITE_PAGES) {
      batch.set(doc(db, 'websitePages', page.id), { ...page, updatedAt: serverTimestamp() });
    }
    for (const sec of DEFAULT_WEBSITE_SECTIONS) {
      batch.set(doc(db, 'websiteSections', sec.id), { ...sec, updatedAt: serverTimestamp() });
    }
    for (const seo of DEFAULT_SEO_METADATA) {
      batch.set(doc(db, 'seoMetadata', seo.id), seo);
    }

    await batch.commit();
    await writeAuditLog('SEED', 'schools', DEFAULT_SCHOOL_ID, 'Initialized baseline school CMS configuration.');
    return true;
  } catch (err) {
    console.warn('Database initialization check error:', err);
    return false;
  }
}

export async function fetchPublicSchoolBundle() {
  const safeGetDoc = async <T>(col: string, id: string, fallback: T): Promise<T> => {
    try {
      const snap = await getDoc(doc(db, col, id));
      return snap.exists() ? (snap.data() as T) : fallback;
    } catch {
      return fallback;
    }
  };

  const safeList = async <T>(
    colName: string,
    constraints: Parameters<typeof query>[1][],
    fallback: T[],
  ): Promise<T[]> => {
    try {
      const q = query(collection(db, colName), ...constraints, limit(100));
      const snap = await getDocs(q);
      if (snap.empty) return fallback;
      return snap.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
    } catch {
      return fallback;
    }
  };

  const [
    settings,
    homepage,
    messages,
    management,
    academicYears,
    programs,
    classes,
    facilities,
    galleryCategories,
    galleries,
    newsArticles,
    events,
    notices,
    publicDocuments,
    achievements,
    websitePages,
    websiteSections,
    seoMetadata,
    admissionSettings,
    academicSessions,
    schoolClasses,
  ] = await Promise.all([
    safeGetDoc<SchoolSettings>('schoolSettings', DEFAULT_SCHOOL_ID, DEFAULT_SCHOOL_SETTINGS),
    safeGetDoc<HomepageSettings>('homepageSettings', DEFAULT_SCHOOL_ID, DEFAULT_HOMEPAGE_SETTINGS),
    safeList<SchoolMessage>('schoolMessages', [], DEFAULT_SCHOOL_MESSAGES),
    safeList<ManagementMember>('managementMembers', [where('published', '==', true)], DEFAULT_MANAGEMENT_MEMBERS),
    safeList<AcademicYear>('academicYears', [], DEFAULT_ACADEMIC_YEARS),
    safeList<AcademicProgram>('academicPrograms', [where('offered', '==', true)], DEFAULT_ACADEMIC_PROGRAMS),
    safeList<AcademicClass>('academicClasses', [where('status', '==', 'published')], DEFAULT_ACADEMIC_CLASSES),
    safeList<Facility>('facilities', [where('published', '==', true)], DEFAULT_FACILITIES),
    safeList<GalleryCategory>('galleryCategories', [], DEFAULT_GALLERY_CATEGORIES),
    safeList<GalleryItem>('galleries', [where('published', '==', true)], DEFAULT_GALLERY_ITEMS),
    safeList<NewsArticle>('newsArticles', [where('status', '==', 'published')], DEFAULT_NEWS_ARTICLES),
    safeList<SchoolEvent>('events', [where('published', '==', true)], DEFAULT_EVENTS),
    safeList<Notice>('notices', [where('status', '==', 'published')], DEFAULT_NOTICES),
    safeList<PublicDocument>('publicDocuments', [where('publicAccess', '==', true)], DEFAULT_PUBLIC_DOCUMENTS),
    safeList<Achievement>('achievements', [where('published', '==', true)], DEFAULT_ACHIEVEMENTS),
    safeList<WebsitePage>('websitePages', [where('status', '==', 'published')], DEFAULT_WEBSITE_PAGES),
    safeList<WebsiteSection>('websiteSections', [where('published', '==', true)], DEFAULT_WEBSITE_SECTIONS),
    safeList<SeoMetadata>('seoMetadata', [], DEFAULT_SEO_METADATA),
    safeGetDoc<AdmissionSettings>('admissionSettings', DEFAULT_SCHOOL_ID, DEFAULT_ADMISSION_SETTINGS),
    safeList<AcademicSession>(
      'academicSessions',
      [where('status', 'in', ['active', 'upcoming'])],
      DEFAULT_ACADEMIC_SESSIONS,
    ),
    safeList<SchoolClass>(
      'schoolClasses',
      [where('status', '==', 'active')],
      DEFAULT_SCHOOL_CLASSES,
    ),
  ]);

  return {
    settings,
    homepage,
    messages,
    management: [...management].sort((a, b) => a.displayOrder - b.displayOrder),
    academicYears,
    programs: [...programs].sort((a, b) => a.displayOrder - b.displayOrder),
    classes: [...classes].sort((a, b) => a.displayOrder - b.displayOrder),
    facilities: [...facilities].sort((a, b) => a.displayOrder - b.displayOrder),
    galleryCategories: [...galleryCategories].sort((a, b) => a.displayOrder - b.displayOrder),
    galleries,
    newsArticles: [...newsArticles].sort((a, b) => b.publishedDate.localeCompare(a.publishedDate)),
    events: [...events].sort((a, b) => a.eventDate.localeCompare(b.eventDate)),
    notices: [...notices].sort((a, b) => b.noticeDate.localeCompare(a.noticeDate)),
    publicDocuments,
    achievements,
    websitePages,
    websiteSections: [...websiteSections].sort((a, b) => a.sectionOrder - b.sectionOrder),
    seoMetadata,
    admissionSettings,
    academicSessions,
    schoolClasses: [...schoolClasses].sort((a, b) => a.displayOrder - b.displayOrder),
  };
}

// --- Public Enquiry Submissions ---
export async function submitAdmissionEnquiry(payload: {
  studentName: string;
  dob: string;
  gender: 'Female' | 'Male' | 'Other';
  classApplyingFor: string;
  parentName: string;
  phone: string;
  email: string;
  address: string;
  previousSchool: string;
  message: string;
  academicYear: string;
}): Promise<string> {
  const id = makeSafeId('adm');
  const notifId = makeSafeId('notif');
  const year = new Date().getFullYear();
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  const enquiryCode = `ADM-${year}-${suffix}`;
  const submittedDate = new Date().toISOString().split('T')[0];
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'admissionEnquiries', id), {
      schoolId: DEFAULT_SCHOOL_ID,
      enquiryCode,
      studentName: payload.studentName.trim().slice(0, 120),
      dob: payload.dob.trim().slice(0, 32),
      gender: payload.gender,
      classApplyingFor: payload.classApplyingFor.trim().slice(0, 80),
      parentName: payload.parentName.trim().slice(0, 120),
      phone: payload.phone.trim().slice(0, 30),
      email: payload.email.trim().toLowerCase().slice(0, 200),
      address: payload.address.trim().slice(0, 500),
      previousSchool: payload.previousSchool.trim().slice(0, 160),
      message: payload.message.trim().slice(0, 2000),
      academicYear: payload.academicYear || '2026-2027',
      status: 'new',
      submittedDate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notificationLogs', notifId), {
      schoolId: DEFAULT_SCHOOL_ID,
      eventType: 'new_enquiry',
      title: `New Admission Enquiry (${enquiryCode})`,
      message: `${payload.studentName.trim().slice(0, 80)} applied for ${payload.classApplyingFor.trim().slice(0, 40)} (${payload.academicYear || '2026-2027'}). Parent: ${payload.parentName.trim().slice(0, 60)}.`,
      targetRoles: ['super_admin', 'school_admin', 'admission_officer'],
      entityType: 'admissionEnquiries',
      entityId: id,
      deliveryChannel: 'in_app',
      externalDelivered: false,
      readByUids: [],
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return enquiryCode;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `admissionEnquiries/${id}`);
  }
}

export async function submitContactEnquiry(payload: {
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
}): Promise<string> {
  const id = makeSafeId('cnt');
  const year = new Date().getFullYear();
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  const referenceCode = `CNT-${year}-${suffix}`;
  try {
    await setDoc(doc(db, 'contactEnquiries', id), {
      schoolId: DEFAULT_SCHOOL_ID,
      referenceCode,
      name: payload.name.trim().slice(0, 120),
      email: payload.email.trim().toLowerCase().slice(0, 200),
      phone: payload.phone.trim().slice(0, 30),
      subject: payload.subject.trim().slice(0, 200),
      message: payload.message.trim().slice(0, 3000),
      status: 'new',
      createdAt: serverTimestamp(),
    });
    return referenceCode;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `contactEnquiries/${id}`);
  }
}

// --- Admin CMS CRUD Helpers ---
export async function adminListCollection<T>(colName: string, maxItems = 150): Promise<T[]> {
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

export async function adminSaveDoc<T extends Record<string, unknown>>(
  colName: string,
  docId: string,
  data: T,
  auditSummary?: string,
  withTimestamp = true,
): Promise<void> {
  try {
    const payload = withTimestamp ? { ...data, updatedAt: serverTimestamp() } : { ...data };
    await setDoc(doc(db, colName, docId), payload);
    if (auditSummary) {
      await writeAuditLog('SAVE', colName, docId, auditSummary);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${colName}/${docId}`);
  }
}

export async function adminDeleteDoc(
  colName: string,
  docId: string,
  auditSummary?: string,
): Promise<void> {
  try {
    await deleteDoc(doc(db, colName, docId));
    if (auditSummary) {
      await writeAuditLog('DELETE', colName, docId, auditSummary);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${colName}/${docId}`);
  }
}

export async function adminUpdateEnquiryStatus(
  colName: 'admissionEnquiries' | 'contactEnquiries',
  docId: string,
  status: string,
  internalNotes: string,
  auditSummary: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, colName, docId), {
      status,
      internalNotes: internalNotes.slice(0, 2000),
    });
    await writeAuditLog('UPDATE_STATUS', colName, docId, auditSummary);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${colName}/${docId}`);
  }
}

export async function adminListAuditLogs(): Promise<AuditLog[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'auditLogs'),
        where('schoolId', '==', DEFAULT_SCHOOL_ID),
        limit(150),
      ),
    );
    const items = snap.docs.map((d) => ({ ...(d.data() as AuditLog), id: d.id }));
    return items.sort((a, b) => {
      const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
      const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
      return bSec - aSec;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'auditLogs');
  }
}

export async function adminListStaffInvites(): Promise<StaffInvite[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'staffInvites'),
        where('schoolId', '==', DEFAULT_SCHOOL_ID),
        limit(100),
      ),
    );
    return snap.docs.map((d) => ({ ...(d.data() as StaffInvite), id: d.id }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffInvites');
  }
}

export async function adminSaveStaffInvite(invite: StaffInvite): Promise<void> {
  const emailKey = invite.email.trim().toLowerCase();
  try {
    await setDoc(doc(db, 'staffInvites', emailKey), {
      email: emailKey,
      name: invite.name.trim().slice(0, 120),
      schoolId: DEFAULT_SCHOOL_ID,
      role: invite.role,
      permissions: invite.permissions.slice(0, 30),
      assignedClasses: (invite.assignedClasses || []).slice(0, 30),
      taskPermissions: (invite.taskPermissions || []).slice(0, 10),
      active: invite.active,
      updatedBy: auth.currentUser?.uid || 'admin',
      updatedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    });
    await writeAuditLog('RBAC_UPDATE', 'staffInvites', emailKey, `Assigned ${invite.role} to ${emailKey}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staffInvites/${emailKey}`);
  }
}

export async function uploadMediaAsset(file: File): Promise<MediaFile> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentication required to upload files.');
  }
  const token = await user.getIdToken();
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch('/api/uploads', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error || 'File upload failed.');
  }

  const fileId = makeSafeId('media');
  const record: MediaFile = {
    id: fileId,
    schoolId: DEFAULT_SCHOOL_ID,
    fileName: result.fileName,
    url: result.url,
    mimeType: result.mimeType,
    fileType: result.fileType,
    sizeBytes: result.sizeBytes,
    uploadedBy: user.email || user.uid,
  };

  try {
    await setDoc(doc(db, 'mediaFiles', fileId), {
      schoolId: record.schoolId,
      fileName: record.fileName,
      url: record.url,
      mimeType: record.mimeType,
      fileType: record.fileType,
      sizeBytes: record.sizeBytes,
      uploadedBy: record.uploadedBy,
      createdAt: serverTimestamp(),
    });
    await writeAuditLog('UPLOAD', 'mediaFiles', fileId, `Uploaded ${record.fileName}`);
    return record;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `mediaFiles/${fileId}`);
  }
}

export async function deleteUploadedAssetFile(url: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !url.startsWith('/uploads/')) return;
  const filename = url.replace('/uploads/', '');
  if (!filename || filename.includes('/')) return;
  const token = await user.getIdToken();
  await fetch(`/api/uploads/${encodeURIComponent(filename)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}

export type { AdmissionEnquiry, ContactEnquiry };
