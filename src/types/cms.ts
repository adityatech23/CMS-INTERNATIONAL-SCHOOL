export type UserRole =
  | 'super_admin'
  | 'school_admin'
  | 'accountant'
  | 'teacher'
  | 'attendance_officer'
  | 'admission_officer'
  | 'data_entry_operator'
  | 'content_editor'
  | 'parent'
  | 'viewer';

export type StaffRoleType = Exclude<UserRole, 'viewer' | 'parent'>;
export type OperatorTaskPermission = 'attendance' | 'fees';

export interface StaffInvite {
  id?: string;
  email: string;
  name: string;
  schoolId: string;
  role: StaffRoleType;
  permissions: string[];
  assignedClasses?: string[];
  taskPermissions?: OperatorTaskPermission[];
  active: boolean;
  updatedBy?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  schoolId: string;
  role: UserRole;
  assignedClasses?: string[];
  taskPermissions?: OperatorTaskPermission[];
  active: boolean;
}

export interface SchoolSettings {
  schoolId: string;
  schoolName: string;
  shortName: string;
  tagline: string;
  logoUrl: string;
  faviconUrl: string;
  description: string;
  establishedYear: number;
  board: string;
  affiliationCode: string;
  currentAcademicYear: string;
  address: string;
  phone: string;
  email: string;
  officeHours: string;
  whatsappNumber: string;
  googleMapsUrl: string;
  facebookUrl: string;
  instagramUrl: string;
  youtubeUrl: string;
  linkedinUrl: string;
  websiteTitle: string;
  footerSummary: string;
  copyrightText: string;
  admissionAnnouncement: string;
  primaryCtaText: string;
  primaryCtaLink: string;
  maintenanceMode: boolean;
  primaryColor: string;
  secondaryColor: string;
  themeMode: 'editorial-ivory' | 'classic-slate' | 'heritage-forest';
  privacyPolicyText: string;
  termsText: string;
}

export interface HeroSlide {
  id: string;
  badge: string;
  heading: string;
  description: string;
  imageUrl: string;
  ctaText: string;
  ctaLink: string;
  secondaryCtaText: string;
  secondaryCtaLink: string;
  active: boolean;
}

export interface WhyChooseCard {
  id: string;
  title: string;
  description: string;
  iconName: string;
  displayOrder: number;
}

export interface TestimonialItem {
  id: string;
  parentName: string;
  studentClass: string;
  quote: string;
  photoUrl?: string;
  approved: boolean;
}

export interface HomepageSettings {
  schoolId: string;
  heroSlides: HeroSlide[];
  introTitle: string;
  introSummary: string;
  introPhilosophy: string;
  whyChooseCards: WhyChooseCard[];
  admissionCtaHeadline: string;
  admissionCtaSubtext: string;
  testimonials: TestimonialItem[];
}

export interface SchoolMessage {
  id: string;
  schoolId: string;
  type: 'overview' | 'vision_mission' | 'chairman' | 'principal';
  title: string;
  personName?: string;
  designation?: string;
  qualification?: string;
  photoUrl?: string;
  content: string;
  secondaryContent?: string;
  highlights?: string[];
}

export interface ManagementMember {
  id: string;
  schoolId: string;
  name: string;
  designation: string;
  photoUrl: string;
  biography: string;
  displayOrder: number;
  published: boolean;
}

export interface WebsitePage {
  id: string;
  schoolId: string;
  title: string;
  slug: string;
  subtitle: string;
  bannerImageUrl: string;
  status: 'published' | 'draft';
  isSystem: boolean;
  showInNav: boolean;
}

export interface WebsiteSection {
  id: string;
  schoolId: string;
  pageId: string;
  sectionOrder: number;
  heading: string;
  body: string;
  imageUrl: string;
  ctaText: string;
  ctaLink: string;
  layout: 'text' | 'image-left' | 'image-right' | 'cta-banner';
  published: boolean;
}

export interface AcademicYear {
  id: string;
  schoolId: string;
  label: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

export interface AcademicProgram {
  id: string;
  schoolId: string;
  name: string;
  gradeRange: string;
  ageGroup: string;
  description: string;
  methodology: string;
  offered: boolean;
  displayOrder: number;
}

export interface AcademicClass {
  id: string;
  schoolId: string;
  programName: string;
  className: string;
  subjects: string[];
  curriculumSummary: string;
  examinationInfo: string;
  sections: string[];
  status: 'published' | 'archived';
  displayOrder: number;
}

export interface Facility {
  id: string;
  schoolId: string;
  slug: string;
  title: string;
  summary: string;
  description: string;
  featuredImage: string;
  additionalImages: string[];
  highlights: string[];
  published: boolean;
  displayOrder: number;
}

export interface GalleryCategory {
  id: string;
  schoolId: string;
  name: string;
  slug: string;
  displayOrder: number;
}

export interface GalleryItem {
  id: string;
  schoolId: string;
  categoryId: string;
  categoryName: string;
  title: string;
  description: string;
  imageUrl: string;
  published: boolean;
}

export interface MediaFile {
  id: string;
  schoolId: string;
  fileName: string;
  url: string;
  mimeType: string;
  fileType: 'image' | 'pdf';
  sizeBytes: number;
  uploadedBy: string;
  createdAt?: unknown;
}

export interface NewsArticle {
  id: string;
  schoolId: string;
  title: string;
  slug: string;
  summary: string;
  content: string;
  imageUrl: string;
  status: 'published' | 'draft' | 'scheduled';
  publishedDate: string;
}

export interface SchoolEvent {
  id: string;
  schoolId: string;
  title: string;
  eventDate: string;
  location: string;
  description: string;
  imageUrl: string;
  eventStatus: 'upcoming' | 'completed';
  published: boolean;
}

export interface Notice {
  id: string;
  schoolId: string;
  title: string;
  category: string;
  description: string;
  pdfUrl: string;
  noticeDate: string;
  expiryDate: string;
  status: 'published' | 'archived' | 'draft';
}

export interface PublicDocument {
  id: string;
  schoolId: string;
  title: string;
  category: string;
  section: 'disclosure' | 'downloads' | 'both';
  description: string;
  pdfUrl: string;
  publishedDate: string;
  publicAccess: boolean;
}

export interface Achievement {
  id: string;
  schoolId: string;
  category: 'Academic' | 'Board Results' | 'Sports' | 'Awards' | 'Student';
  title: string;
  metric: string;
  description: string;
  year: string;
  published: boolean;
}

export type AdmissionEnquiryStatus =
  | 'new'
  | 'contacted'
  | 'followup_required'
  | 'application_sent'
  | 'application_received'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'converted_to_student'
  | 'shortlisted'
  | 'enrolled'
  | 'archived';

export interface AdmissionEnquiry {
  id: string;
  schoolId: string;
  enquiryCode: string;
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
  status: AdmissionEnquiryStatus;
  assignedStaffEmail?: string;
  assignedStaffName?: string;
  nextFollowUpDate?: string;
  applicationId?: string;
  internalNotes?: string;
  submittedDate?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ContactEnquiry {
  id: string;
  schoolId: string;
  referenceCode: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  status: 'new' | 'contacted' | 'resolved' | 'archived';
  internalNotes?: string;
  createdAt?: unknown;
}

export interface SeoMetadata {
  id: string;
  schoolId: string;
  pageKey: string;
  slug: string;
  seoTitle: string;
  metaDescription: string;
  canonicalUrl: string;
  ogImage: string;
  ogDescription: string;
  noIndex: boolean;
}

export interface AuditLog {
  id: string;
  schoolId: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt?: unknown;
}

// --- Phase 2: Admissions, Applications, Students, Parents, Sessions, Classes, Sections, Promotions ---

export interface EnquiryFollowup {
  id: string;
  schoolId: string;
  enquiryId: string;
  enquiryCode?: string;
  studentName?: string;
  followUpDate: string;
  channel: 'phone' | 'email' | 'in_person' | 'whatsapp';
  remarks?: string;
  status: 'pending' | 'completed' | 'cancelled';
  assignedToEmail?: string;
  createdByEmail: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EnquiryNote {
  id: string;
  schoolId: string;
  enquiryId: string;
  note: string;
  authorEmail: string;
  authorName?: string;
  createdAt?: unknown;
}

export interface AdmissionStatusHistory {
  id: string;
  schoolId: string;
  entityType: 'enquiry' | 'application';
  entityId: string;
  fromStatus: string;
  toStatus: string;
  reason?: string;
  changedByEmail: string;
  createdAt?: unknown;
}

export type ProtectedDocType =
  | 'student_photo'
  | 'birth_certificate'
  | 'transfer_certificate'
  | 'marksheet'
  | 'address_proof'
  | 'other';

export interface MandatoryDocumentConfig {
  docType: ProtectedDocType;
  label: string;
  required: boolean;
  description: string;
}

export interface AdmissionSettings {
  schoolId: string;
  applicationsOpen: boolean;
  mandatoryDocuments: MandatoryDocumentConfig[];
  instructions?: string;
  updatedAt?: unknown;
}

export type ApplicationStatus =
  | 'submitted'
  | 'under_review'
  | 'documents_pending'
  | 'approved'
  | 'rejected'
  | 'converted';

export interface AdmissionApplication {
  id: string;
  schoolId: string;
  applicationNumber: string;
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
  parentConsentAccepted: boolean;
  status: ApplicationStatus;
  rejectionReason?: string;
  reviewedByEmail?: string;
  convertedStudentDocId?: string;
  convertedStudentId?: string;
  submittedDate?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ApplicationDocument {
  id: string;
  schoolId: string;
  applicationId: string;
  docType: ProtectedDocType;
  docLabel: string;
  fileName: string;
  docKey: string;
  secureUrl: string;
  mimeType: string;
  sizeBytes: number;
  verified: boolean;
  createdAt?: unknown;
}

export type StudentStatus = 'active' | 'inactive' | 'transferred' | 'retained' | 'graduated';

export interface StudentRecord {
  id: string;
  schoolId: string;
  studentId: string;
  admissionNumber: string;
  applicationId?: string;
  enquiryId?: string;
  fullName: string;
  dob: string;
  gender: 'Female' | 'Male' | 'Other';
  nationality?: string;
  bloodGroup?: string;
  photoDocKey?: string;
  photoSecureUrl?: string;
  address?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  studentContact?: string;
  primaryParentId?: string;
  fatherName: string;
  motherName: string;
  guardianName?: string;
  parentPhone: string;
  alternatePhone?: string;
  parentEmail: string;
  relationship?: string;
  admissionDate: string;
  academicSessionId?: string;
  academicSession: string;
  classId?: string;
  className: string;
  sectionId?: string;
  sectionName: string;
  previousSchool?: string;
  status: StudentStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ParentRecord {
  id: string;
  schoolId: string;
  parentCode: string;
  fullName: string;
  contactNumber: string;
  alternateNumber?: string;
  email: string;
  address: string;
  relationship: 'Father' | 'Mother' | 'Guardian';
  occupation?: string;
  contactVerified: boolean;
  accountStatus: 'active' | 'inactive' | 'pending_portal';
  linkedStudentDocIds: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudentGuardian {
  id: string;
  schoolId: string;
  studentDocId: string;
  parentDocId: string;
  relationship: string;
  isPrimary: boolean;
  createdAt?: unknown;
}

export interface StudentDocument {
  id: string;
  schoolId: string;
  studentDocId: string;
  docType: ProtectedDocType;
  docLabel: string;
  fileName: string;
  docKey: string;
  secureUrl: string;
  mimeType: string;
  sizeBytes: number;
  uploadedByEmail: string;
  createdAt?: unknown;
}

export interface AcademicSession {
  id: string;
  schoolId: string;
  label: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  status: 'active' | 'upcoming' | 'completed';
  createdAt?: unknown;
}

export interface SchoolClass {
  id: string;
  schoolId: string;
  className: string;
  programName: string;
  displayOrder: number;
  status: 'active' | 'inactive';
  createdAt?: unknown;
}

export interface SchoolSection {
  id: string;
  schoolId: string;
  classId: string;
  className: string;
  sectionName: string;
  classTeacherEmail?: string;
  classTeacherName?: string;
  roomNumber?: string;
  capacity: number;
  status: 'active' | 'inactive';
}

export interface StudentEnrollment {
  id: string;
  schoolId: string;
  studentDocId: string;
  studentId: string;
  academicSessionId?: string;
  academicSession: string;
  classId?: string;
  className: string;
  sectionId?: string;
  sectionName: string;
  enrollmentStatus: 'active' | 'promoted' | 'retained' | 'transferred' | 'inactive';
  enrolledAt: string;
  closedAt?: string;
}

export interface StudentPromotion {
  id: string;
  schoolId: string;
  studentDocId: string;
  studentId: string;
  studentName: string;
  fromSession: string;
  fromClassName: string;
  fromSectionName?: string;
  toSession: string;
  toClassName: string;
  toSectionName?: string;
  action: 'promote' | 'retain' | 'transfer' | 'inactive';
  remarks?: string;
  promotedByEmail: string;
  createdAt?: unknown;
}

export interface StudentActivityLog {
  id: string;
  schoolId: string;
  studentDocId: string;
  studentId: string;
  activityType:
    | 'admission'
    | 'class_change'
    | 'section_change'
    | 'profile_update'
    | 'status_change'
    | 'document_upload'
    | 'promotion';
  description: string;
  performedByEmail: string;
  createdAt?: unknown;
}

export interface NotificationLog {
  id: string;
  schoolId: string;
  eventType:
    | 'new_enquiry'
    | 'new_application'
    | 'application_approved'
    | 'application_rejected'
    | 'followup_due'
    | 'student_created'
    | 'attendance_absent'
    | 'attendance_late'
    | 'attendance_pending'
    | 'attendance_correction'
    | 'fee_payment_received'
    | 'fee_overdue_reminder'
    | 'concession_requested'
    | 'concession_approved'
    | 'homework_published'
    | 'parent_query_created'
    | 'parent_query_replied'
    | 'portal_announcement';
  title: string;
  message: string;
  targetRoles: string[];
  entityType?: string;
  entityId?: string;
  deliveryChannel: 'in_app' | 'email_webhook' | 'sms_webhook' | 'whatsapp_webhook';
  externalDelivered: boolean;
  readByUids: string[];
  createdAt?: unknown;
}

export interface SchemaMigration {
  id: string;
  schoolId: string;
  version: string;
  name: string;
  appliedByEmail?: string;
  appliedAt?: unknown;
}

// --- Phase 3: Attendance Management & Fees Management Types ---

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'half_day' | 'on_leave';

export interface AttendanceSettings {
  schoolId: string;
  notifyAbsent: boolean;
  notifyLate: boolean;
  notifyPendingClass: boolean;
  notifyCorrection: boolean;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  smsEnabled: boolean;
  whatsappEnabled: boolean;
  lateCutoffTime: string;
  workingDaysOfWeek?: number[];
  lockTeacherEditAfterCutoff?: boolean;
  teacherEditCutoffTime?: string;
  updatedAt?: unknown;
}

export interface AttendanceRecord {
  id: string;
  schoolId: string;
  academicSession: string;
  attendanceDate: string;
  className: string;
  sectionName: string;
  studentDocId: string;
  studentId: string;
  studentName: string;
  status: AttendanceStatus;
  remarks?: string;
  markedByEmail: string;
  correctedByEmail?: string;
  correctionCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AttendanceCorrection {
  id: string;
  schoolId: string;
  attendanceRecordId: string;
  studentDocId: string;
  studentId: string;
  studentName: string;
  attendanceDate: string;
  className: string;
  sectionName: string;
  academicSession: string;
  previousStatus: AttendanceStatus;
  newStatus: AttendanceStatus;
  previousRemarks?: string;
  newRemarks?: string;
  reason: string;
  correctedByEmail: string;
  createdAt?: unknown;
}

export interface AttendanceAuditLog {
  id: string;
  schoolId: string;
  action: string;
  entityId: string;
  className: string;
  sectionName: string;
  attendanceDate: string;
  summary: string;
  actorEmail: string;
  createdAt?: unknown;
}

export type FeeFrequency = 'monthly' | 'quarterly' | 'half_yearly' | 'annually' | 'one_time' | 'custom';
export type FeeAssignmentStatus = 'pending' | 'partially_paid' | 'paid' | 'overdue' | 'waived';
export type InstallmentStatus = 'upcoming' | 'due' | 'partially_paid' | 'paid' | 'overdue' | 'waived';
export type FeePaymentMethod =
  | 'cash'
  | 'upi'
  | 'bank_transfer'
  | 'cheque'
  | 'card'
  | 'online_gateway'
  | 'other';

export interface FeeCategory {
  id: string;
  schoolId: string;
  name: string;
  code: string;
  description?: string;
  isDefault: boolean;
  active: boolean;
  displayOrder: number;
  createdAt?: unknown;
}

export interface FeeStructure {
  id: string;
  schoolId: string;
  name: string;
  academicSession: string;
  className: string;
  frequency: FeeFrequency;
  totalAmountPaise: number;
  lateFeePerDayPaise: number;
  graceDays: number;
  active: boolean;
  description?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FeeStructureItem {
  id: string;
  schoolId: string;
  feeStructureId: string;
  categoryId: string;
  categoryName: string;
  amountPaise: number;
  frequencyLabel?: string;
  dueDayOffset?: number;
  displayOrder: number;
}

export interface StudentFeeAssignment {
  id: string;
  schoolId: string;
  studentDocId: string;
  studentId: string;
  studentName: string;
  className: string;
  sectionName: string;
  academicSession: string;
  feeStructureId: string;
  feeStructureName: string;
  totalAssignedPaise: number;
  discountPaise: number;
  netPayablePaise: number;
  paidPaise: number;
  outstandingPaise: number;
  lateFeePaise: number;
  status: FeeAssignmentStatus;
  assignedByEmail: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudentFeeInstallment {
  id: string;
  schoolId: string;
  assignmentId: string;
  studentDocId: string;
  studentId: string;
  studentName: string;
  className: string;
  sectionName: string;
  academicSession: string;
  installmentNumber: number;
  installmentName: string;
  categoryName: string;
  dueDate: string;
  amountPaise: number;
  discountPaise: number;
  lateFeePaise: number;
  lateFeeWaived: boolean;
  paidPaise: number;
  balancePaise: number;
  status: InstallmentStatus;
  updatedAt?: unknown;
}

export interface FeePayment {
  id: string;
  schoolId: string;
  paymentCode: string;
  assignmentId: string;
  studentDocId: string;
  studentId: string;
  studentName: string;
  className: string;
  sectionName: string;
  academicSession: string;
  amountPaise: number;
  paymentDate: string;
  paymentMethod: FeePaymentMethod;
  transactionRef?: string;
  feeComponentsSummary: string;
  remarks?: string;
  receivedByEmail: string;
  status: 'completed' | 'pending' | 'failed' | 'cancelled';
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  receiptId: string;
  receiptNumber: string;
  createdAt?: unknown;
}

export interface PaymentAllocation {
  id: string;
  schoolId: string;
  paymentId: string;
  paymentCode: string;
  studentDocId: string;
  installmentId: string;
  installmentName: string;
  allocatedPaise: number;
  createdAt?: unknown;
}

export interface FeeReceipt {
  id: string;
  schoolId: string;
  receiptNumber: string;
  paymentId: string;
  paymentCode: string;
  studentDocId: string;
  studentId: string;
  studentName: string;
  className: string;
  sectionName: string;
  academicSession: string;
  feeCategorySummary: string;
  amountPaise: number;
  remainingBalancePaise: number;
  paymentMethod: FeePaymentMethod;
  transactionRef?: string;
  paymentDate: string;
  receivedByEmail: string;
  status: 'valid' | 'reversed';
  createdAt?: unknown;
}

export interface FeeDiscount {
  id: string;
  schoolId: string;
  name: string;
  category: 'sibling' | 'merit' | 'financial_aid' | 'staff_ward' | 'special' | 'custom';
  discountType: 'fixed' | 'percentage';
  value: number;
  requiresApproval: boolean;
  description?: string;
  active: boolean;
  createdAt?: unknown;
}

export interface StudentConcession {
  id: string;
  schoolId: string;
  assignmentId: string;
  studentDocId: string;
  studentId: string;
  studentName: string;
  className: string;
  academicSession: string;
  discountId: string;
  discountName: string;
  discountType: 'fixed' | 'percentage';
  amountPaise: number;
  reason: string;
  status: 'pending_approval' | 'approved' | 'rejected';
  requestedByEmail: string;
  approvedByEmail?: string;
  appliedAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FeeAdjustment {
  id: string;
  schoolId: string;
  studentDocId: string;
  studentId: string;
  studentName: string;
  assignmentId: string;
  installmentId?: string;
  adjustmentType: 'late_fee_waiver' | 'late_fee_add' | 'balance_correction' | 'payment_reversal';
  amountPaise: number;
  reason: string;
  approvedByEmail: string;
  createdAt?: unknown;
}

export interface FeeRefund {
  id: string;
  schoolId: string;
  paymentId: string;
  paymentCode: string;
  receiptNumber: string;
  studentDocId: string;
  studentId: string;
  studentName: string;
  assignmentId: string;
  refundAmountPaise: number;
  refundMethod: string;
  refundReference: string;
  reason: string;
  processedByEmail: string;
  createdAt?: unknown;
}

export interface FeeReminder {
  id: string;
  schoolId: string;
  studentDocId: string;
  studentId: string;
  studentName: string;
  assignmentId: string;
  channel: 'in_app' | 'email' | 'sms' | 'whatsapp';
  externalDelivered: boolean;
  recipientContact?: string;
  note: string;
  sentByEmail: string;
  createdAt?: unknown;
}

export interface PaymentGatewayOrder {
  id: string;
  schoolId: string;
  orderCode: string;
  provider: 'razorpay' | 'none';
  providerOrderId: string;
  assignmentId: string;
  installmentId?: string;
  studentDocId: string;
  studentId: string;
  studentName: string;
  amountPaise: number;
  currency: string;
  status: 'created' | 'paid' | 'failed' | 'cancelled';
  idempotencyKey: string;
  providerPaymentId?: string;
  failureReason?: string;
  createdByEmail: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentGatewayEvent {
  id: string;
  schoolId: string;
  eventId: string;
  orderId: string;
  providerOrderId: string;
  providerPaymentId?: string;
  eventType: string;
  amountPaise: number;
  signatureVerified: boolean;
  payloadSummary: string;
  createdAt?: unknown;
}

export interface FinancialAuditLog {
  id: string;
  schoolId: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  amountPaise: number;
  summary: string;
  createdAt?: unknown;
}

export interface PaymentSettings {
  schoolId: string;
  gatewayProvider: 'none' | 'razorpay';
  testMode: boolean;
  allowPartialPayments: boolean;
  defaultLateFeePerDayPaise: number;
  defaultGraceDays: number;
  currencyCode: string;
  updatedAt?: unknown;
}

// --- Phase 4: Teacher Management, Teacher Portal, Parent Portal, Homework, Queries & Notification Center ---

export interface TeacherProfile {
  id: string;
  schoolId: string;
  teacherCode: string;
  fullName: string;
  photoUrl?: string;
  email: string;
  mobileNumber: string;
  qualification: string;
  designation: string;
  assignedSubjects: string[];
  assignedClasses: string[];
  assignedSections: string[];
  joiningDate: string;
  accountStatus: 'active' | 'inactive';
  permissions?: string[];
  bio?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubjectItem {
  id: string;
  schoolId: string;
  name: string;
  code: string;
  department?: string;
  applicableClasses?: string[];
  description?: string;
  active: boolean;
  displayOrder: number;
  createdAt?: unknown;
}

export interface TeacherSubjectAssignment {
  id: string;
  schoolId: string;
  teacherDocId: string;
  teacherEmail: string;
  teacherName: string;
  subjectId: string;
  subjectName: string;
  className: string;
  sectionName: string;
  academicSession: string;
  active: boolean;
  createdAt?: unknown;
}

export interface TeacherClassAssignment {
  id: string;
  schoolId: string;
  teacherDocId: string;
  teacherEmail: string;
  teacherName: string;
  className: string;
  sectionName: string;
  academicSession: string;
  isClassTeacher: boolean;
  active: boolean;
  createdAt?: unknown;
}

export interface ParentAccount {
  id?: string;
  schoolId: string;
  parentDocId: string;
  email: string;
  fullName: string;
  contactNumber: string;
  alternateNumber?: string;
  address?: string;
  photoUrl?: string;
  contactVerified: boolean;
  accountStatus: 'active' | 'inactive' | 'pending_portal';
  linkedStudentDocIds: string[];
  linkedClassNames: string[];
  portalPermissions: string[];
  updatedByEmail?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ParentVerificationRecord {
  id: string;
  schoolId: string;
  parentDocId: string;
  parentEmail: string;
  verificationType: 'contact_verified' | 'portal_activated' | 'portal_deactivated' | 'student_linked';
  verified: boolean;
  notes?: string;
  verifiedByEmail: string;
  createdAt?: unknown;
}

export interface HomeworkAssignment {
  id: string;
  schoolId: string;
  title: string;
  itemType: 'homework' | 'assignment';
  academicSession: string;
  className: string;
  sectionName: string;
  subjectId?: string;
  subjectName: string;
  description: string;
  instructions?: string;
  dueDate: string;
  status: 'draft' | 'published' | 'closed';
  attachmentCount?: number;
  createdByEmail: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AssignmentAttachment {
  id: string;
  schoolId: string;
  homeworkId: string;
  className: string;
  fileName: string;
  docKey: string;
  secureUrl: string;
  mimeType: string;
  sizeBytes: number;
  uploadedByEmail: string;
  createdAt?: unknown;
}

export type ParentQueryCategory =
  | 'Attendance'
  | 'Fees'
  | 'Student Information'
  | 'Academic Matters'
  | 'General Enquiry'
  | 'Other';

export type ParentQueryStatus = 'submitted' | 'under_review' | 'responded' | 'resolved' | 'closed';

export interface ParentQuery {
  id: string;
  schoolId: string;
  queryCode: string;
  parentDocId: string;
  parentEmail: string;
  parentName: string;
  studentDocId: string;
  studentId: string;
  studentName: string;
  className: string;
  sectionName: string;
  category: ParentQueryCategory;
  subject: string;
  description: string;
  status: ParentQueryStatus;
  assignedToEmail?: string;
  assignedToName?: string;
  attachmentDocKey?: string;
  attachmentFileName?: string;
  attachmentSecureUrl?: string;
  lastMessageAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface QueryAssignment {
  id: string;
  schoolId: string;
  queryId: string;
  queryCode: string;
  assignedToEmail: string;
  assignedToName: string;
  assignedByEmail: string;
  note?: string;
  createdAt?: unknown;
}

export interface QueryMessage {
  id: string;
  schoolId: string;
  queryId: string;
  parentEmail: string;
  assignedTeacherEmail?: string;
  senderRole: 'parent' | 'teacher' | 'admin';
  senderEmail: string;
  senderName: string;
  message: string;
  attachmentDocKey?: string;
  attachmentFileName?: string;
  attachmentSecureUrl?: string;
  createdAt?: unknown;
}

export interface UserNotification {
  id: string;
  schoolId: string;
  recipientEmail: string;
  recipientRole: 'parent' | 'teacher' | 'admin';
  eventType: string;
  title: string;
  message: string;
  entityType?: string;
  entityId?: string;
  linkTab?: string;
  isRead: boolean;
  deliveryChannel: 'in_app' | 'email_webhook' | 'sms_webhook' | 'whatsapp_webhook';
  externalDelivered: boolean;
  createdAt?: unknown;
}

export interface NotificationPreference {
  schoolId: string;
  email: string;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  smsEnabled: boolean;
  whatsappEnabled: boolean;
  attendanceAlerts: boolean;
  feeAlerts: boolean;
  homeworkAlerts: boolean;
  noticeAlerts: boolean;
  queryAlerts: boolean;
  updatedAt?: unknown;
}

export interface NotificationDeliveryLog {
  id: string;
  schoolId: string;
  recipientEmail: string;
  channel: 'in_app' | 'email' | 'sms' | 'whatsapp';
  eventType: string;
  status: 'delivered' | 'queued_in_app_only' | 'failed';
  providerConfigured: boolean;
  summary?: string;
  createdAt?: unknown;
}


