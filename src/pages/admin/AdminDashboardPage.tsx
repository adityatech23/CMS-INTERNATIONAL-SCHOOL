import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  CalendarCheck,
  CalendarClock,
  ClipboardCheck,
  CreditCard,
  FileCheck,
  FileDown,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Globe,
  GraduationCap,
  Home,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Newspaper,
  Percent,
  Receipt,
  SearchCode,
  Settings,
  ShieldAlert,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';
import { DEFAULT_SCHOOL_ID } from '../../lib/firebase';
import {
  DEFAULT_ATTENDANCE_SETTINGS,
  DEFAULT_PAYMENT_SETTINGS,
} from '../../data/defaultSchoolSeed';
import { sumPaise } from '../../lib/moneyUtils';
import {
  adminListAuditLogs,
  adminListCollection,
  adminListStaffInvites,
  initializeSchoolDatabaseIfEmpty,
} from '../../services/cmsService';
import {
  listEnrollmentsForRole,
  listSchoolCollection,
  listStudentsForRole,
  runPhase2Migrations,
  syncStaffRegistryToServer,
} from '../../services/phase2Service';
import {
  listAttendanceAuditLogsForRole,
  listAttendanceCorrectionsForRole,
  listAttendanceRecordsForRole,
  listFeeAdjustments,
  listFeeCategories,
  listFeeDiscounts,
  listFeePayments,
  listFeeReceipts,
  listFeeRefunds,
  listFeeReminders,
  listFeeStructureItems,
  listFeeStructures,
  listFinancialAuditLogs,
  listPaymentAllocations,
  listPaymentGatewayEvents,
  listPaymentGatewayOrders,
  listStudentConcessions,
  listStudentFeeAssignments,
  listStudentFeeInstallments,
  loadAttendanceSettings,
  loadPaymentSettings,
  runPhase3Migrations,
} from '../../services/phase3Service';
import {
  listQueriesForAdmin,
  listSubjects,
  listTeacherClassAssignments,
  listTeachers,
  listTeacherSubjectAssignments,
  runPhase4Migrations,
  syncAllParentsToServer,
} from '../../services/phase4Service';
import {
  AcademicClass,
  AcademicProgram,
  AcademicSession,
  AdmissionApplication,
  AdmissionEnquiry,
  AdmissionStatusHistory,
  ApplicationDocument,
  AttendanceAuditLog,
  AttendanceCorrection,
  AttendanceRecord,
  AttendanceSettings,
  AuditLog,
  ContactEnquiry,
  EnquiryFollowup,
  EnquiryNote,
  Facility,
  FeeAdjustment,
  FeeCategory,
  FeeDiscount,
  FeePayment,
  FeeReceipt,
  FeeRefund,
  FeeReminder,
  FeeStructure,
  FeeStructureItem,
  FinancialAuditLog,
  GalleryCategory,
  GalleryItem,
  ManagementMember,
  MediaFile,
  NewsArticle,
  Notice,
  NotificationLog,
  ParentQuery,
  ParentRecord,
  PaymentAllocation,
  PaymentGatewayEvent,
  PaymentGatewayOrder,
  PaymentSettings,
  PublicDocument,
  SchoolClass,
  SchoolEvent,
  SchoolMessage,
  SchoolSection,
  SeoMetadata,
  StaffInvite,
  StaffRoleType,
  StudentActivityLog,
  StudentConcession,
  StudentDocument,
  StudentEnrollment,
  StudentFeeAssignment,
  StudentFeeInstallment,
  StudentPromotion,
  StudentRecord,
  SubjectItem,
  TeacherClassAssignment,
  TeacherProfile,
  TeacherSubjectAssignment,
  WebsitePage,
  WebsiteSection,
} from '../../types/cms';
import {
  AboutUsModule,
  DashboardOverviewModule,
  HomepageSettingsModule,
  WebsitePagesModule,
} from '../../components/admin/AdminCoreModules';
import {
  AcademicsModule,
  DocumentsModule,
  EventsModule,
  FacilitiesModule,
  GalleryModule,
  NewsModule,
  NoticesModule,
} from '../../components/admin/AdminContentModules';
import {
  AuditLogsModule,
  ContactEnquiriesModule,
  MediaLibraryModule,
  SeoSettingsModule,
  UserManagementModule,
  WebsiteSettingsModule,
} from '../../components/admin/AdminSystemModules';
import {
  AdmissionApplicationsModule,
  AdmissionDashboardModule,
  AdmissionEnquiriesModule,
  FollowupsModule,
} from '../../components/admin/AdmissionManagementModules';
import {
  AcademicSessionsModule,
  ClassesSectionsModule,
  StudentDashboardModule,
  StudentDirectoryModule,
  StudentPromotionsModule,
} from '../../components/admin/StudentManagementModules';
import {
  NotificationsModule,
  ParentManagementModule,
  ReportsModule,
} from '../../components/admin/ParentsReportsNotificationsModules';
import {
  AttendanceDashboardModule,
  AttendanceReportsModule,
  AttendanceSettingsModule,
  ClassAttendanceModule,
  DailyAttendanceModule,
} from '../../components/admin/AttendanceModules';
import {
  FeeCategoriesModule,
  FeeCollectionModule,
  FeesDashboardModule,
  FeeStructuresModule,
  InstallmentsAndDueFeesModule,
  StudentFeeAssignmentModule,
} from '../../components/admin/FeesManagementModules';
import {
  DefaultersModule,
  DiscountsConcessionsModule,
  FeeReceiptsModule,
  FinancialReportsAndHistoryModule,
  PaymentSettingsModule,
} from '../../components/admin/FeesReportsAndPaymentsModules';
import {
  ParentQueriesAdminModule,
  SubjectsAndAcademicsAdminModule,
  TeacherManagementModule,
} from '../../components/admin/TeacherAndAcademicsModules';

interface SidebarItem {
  id: string;
  group: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  visible: boolean;
}

export function AdminDashboardPage() {
  const {
    user,
    role,
    assignedClasses,
    authReady,
    isStaff,
    isSuperAdmin,
    isSchoolAdmin,
    isAccountant,
    isAttendanceOfficer,
    isTeacher,
    canAccessAdmissions,
    canEditStudents,
    canViewStudents,
    canManageCms,
    canMarkAttendance,
    canManageAttendance,
    canCorrectAttendance,
    canAccessFees,
    canManageFeesMaster,
    canCollectFees,
    canApproveConcessions,
    canModifyPaymentSettings,
    signOut,
  } = useAuth();
  const { settings, homepage, admissionSettings, refreshData } = useSchoolData();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loadingAdmin, setLoadingAdmin] = useState(true);
  const [attendancePreset, setAttendancePreset] = useState<{
    className: string;
    sectionName: string;
    date: string;
    session: string;
  } | null>(null);
  const [feeCollectTarget, setFeeCollectTarget] = useState<{
    studentDocId: string;
    installmentId?: string;
  } | null>(null);

  // Phase 1 CMS state
  const [pages, setPages] = useState<WebsitePage[]>([]);
  const [sections, setSections] = useState<WebsiteSection[]>([]);
  const [messages, setMessages] = useState<SchoolMessage[]>([]);
  const [management, setManagement] = useState<ManagementMember[]>([]);
  const [programs, setPrograms] = useState<AcademicProgram[]>([]);
  const [classes, setClasses] = useState<AcademicClass[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [galleryCategories, setGalleryCategories] = useState<GalleryCategory[]>([]);
  const [galleries, setGalleries] = useState<GalleryItem[]>([]);
  const [newsArticles, setNewsArticles] = useState<NewsArticle[]>([]);
  const [events, setEvents] = useState<SchoolEvent[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [publicDocuments, setPublicDocuments] = useState<PublicDocument[]>([]);
  const [contactEnquiries, setContactEnquiries] = useState<ContactEnquiry[]>([]);
  const [mediaFiles, setMediaFiles] = useState<MediaFile[]>([]);
  const [seoList, setSeoList] = useState<SeoMetadata[]>([]);
  const [staffInvites, setStaffInvites] = useState<StaffInvite[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  // Phase 2 Admissions & Student Management state
  const [admissionEnquiries, setAdmissionEnquiries] = useState<AdmissionEnquiry[]>([]);
  const [admissionApplications, setAdmissionApplications] = useState<AdmissionApplication[]>([]);
  const [applicationDocuments, setApplicationDocuments] = useState<ApplicationDocument[]>([]);
  const [enquiryFollowups, setEnquiryFollowups] = useState<EnquiryFollowup[]>([]);
  const [enquiryNotes, setEnquiryNotes] = useState<EnquiryNote[]>([]);
  const [statusHistory, setStatusHistory] = useState<AdmissionStatusHistory[]>([]);

  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [parents, setParents] = useState<ParentRecord[]>([]);
  const [enrollments, setEnrollments] = useState<StudentEnrollment[]>([]);
  const [studentDocuments, setStudentDocuments] = useState<StudentDocument[]>([]);
  const [studentActivityLogs, setStudentActivityLogs] = useState<StudentActivityLog[]>([]);
  const [promotionLogs, setPromotionLogs] = useState<StudentPromotion[]>([]);
  const [schoolClasses, setSchoolClasses] = useState<SchoolClass[]>([]);
  const [schoolSections, setSchoolSections] = useState<SchoolSection[]>([]);
  const [academicSessions, setAcademicSessions] = useState<AcademicSession[]>([]);
  const [notifications, setNotifications] = useState<NotificationLog[]>([]);

  // Phase 3 Attendance & Fees state
  const [attendanceSettings, setAttendanceSettings] = useState<AttendanceSettings>(DEFAULT_ATTENDANCE_SETTINGS);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [attendanceCorrections, setAttendanceCorrections] = useState<AttendanceCorrection[]>([]);
  const [attendanceAuditLogs, setAttendanceAuditLogs] = useState<AttendanceAuditLog[]>([]);

  const [feeCategories, setFeeCategories] = useState<FeeCategory[]>([]);
  const [feeStructures, setFeeStructures] = useState<FeeStructure[]>([]);
  const [feeStructureItems, setFeeStructureItems] = useState<FeeStructureItem[]>([]);
  const [feeAssignments, setFeeAssignments] = useState<StudentFeeAssignment[]>([]);
  const [feeInstallments, setFeeInstallments] = useState<StudentFeeInstallment[]>([]);
  const [feePayments, setFeePayments] = useState<FeePayment[]>([]);
  const [paymentAllocations, setPaymentAllocations] = useState<PaymentAllocation[]>([]);
  const [feeReceipts, setFeeReceipts] = useState<FeeReceipt[]>([]);
  const [feeDiscounts, setFeeDiscounts] = useState<FeeDiscount[]>([]);
  const [studentConcessions, setStudentConcessions] = useState<StudentConcession[]>([]);
  const [feeAdjustments, setFeeAdjustments] = useState<FeeAdjustment[]>([]);
  const [feeRefunds, setFeeRefunds] = useState<FeeRefund[]>([]);
  const [feeReminders, setFeeReminders] = useState<FeeReminder[]>([]);
  const [paymentGatewayOrders, setPaymentGatewayOrders] = useState<PaymentGatewayOrder[]>([]);
  const [paymentGatewayEvents, setPaymentGatewayEvents] = useState<PaymentGatewayEvent[]>([]);
  const [financialAuditLogs, setFinancialAuditLogs] = useState<FinancialAuditLog[]>([]);
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(DEFAULT_PAYMENT_SETTINGS);

  // Phase 4 Teacher, Subjects & Parent Queries state
  const [teachers, setTeachers] = useState<TeacherProfile[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [teacherClassAssignments, setTeacherClassAssignments] = useState<TeacherClassAssignment[]>([]);
  const [teacherSubjectAssignments, setTeacherSubjectAssignments] = useState<TeacherSubjectAssignment[]>([]);
  const [parentQueries, setParentQueries] = useState<ParentQuery[]>([]);

  const sidebarItems: SidebarItem[] = useMemo(
    () => [
      {
        id: 'dashboard',
        group: 'Overview',
        label: 'CMS Overview',
        icon: LayoutDashboard,
        visible: canManageCms,
      },
      // Admissions
      {
        id: 'admissions-dashboard',
        group: 'Admissions',
        label: 'Admission Dashboard',
        icon: TrendingUp,
        visible: canAccessAdmissions,
      },
      {
        id: 'admissions-enquiries',
        group: 'Admissions',
        label: 'Enquiries CRM',
        icon: Users,
        visible: canAccessAdmissions,
      },
      {
        id: 'admissions-applications',
        group: 'Admissions',
        label: 'Online Applications',
        icon: ClipboardCheck,
        visible: canAccessAdmissions,
      },
      {
        id: 'admissions-followups',
        group: 'Admissions',
        label: 'Follow-Ups Queue',
        icon: CalendarClock,
        visible: canAccessAdmissions,
      },
      // Student Management
      {
        id: 'students-dashboard',
        group: 'Student Management',
        label: 'Student Dashboard',
        icon: GraduationCap,
        visible: canViewStudents,
      },
      {
        id: 'students-directory',
        group: 'Student Management',
        label: 'Student Directory',
        icon: Users,
        visible: canViewStudents,
      },
      {
        id: 'students-classes',
        group: 'Student Management',
        label: 'Classes & Sections',
        icon: Layers,
        visible: canViewStudents,
      },
      {
        id: 'students-sessions',
        group: 'Student Management',
        label: 'Academic Sessions',
        icon: Calendar,
        visible: isSchoolAdmin,
      },
      {
        id: 'students-promotions',
        group: 'Student Management',
        label: 'Student Promotions',
        icon: TrendingUp,
        visible: isSchoolAdmin,
      },
      {
        id: 'students-parents',
        group: 'Student Management',
        label: 'Parents & Guardians',
        icon: UserCheck,
        visible: canViewStudents,
      },
      // Faculty & Portal Operations (Phase 4)
      {
        id: 'faculty-teachers',
        group: 'Faculty & Portals',
        label: 'Teachers & Profiles',
        icon: Users,
        visible: isSchoolAdmin || canViewStudents,
      },
      {
        id: 'faculty-academics',
        group: 'Faculty & Portals',
        label: 'Subjects & Assignments',
        icon: BookOpen,
        visible: isSchoolAdmin || isTeacher,
      },
      {
        id: 'faculty-queries',
        group: 'Faculty & Portals',
        label: 'Parent Queries Inbox',
        icon: Mail,
        visible: isSchoolAdmin || canAccessAdmissions,
      },
      // Attendance Management (Phase 3)
      {
        id: 'attendance-dashboard',
        group: 'Attendance',
        label: 'Attendance Dashboard',
        icon: BarChart3,
        visible: canMarkAttendance,
      },
      {
        id: 'attendance-daily',
        group: 'Attendance',
        label: 'Daily Attendance',
        icon: CalendarCheck,
        visible: canMarkAttendance,
      },
      {
        id: 'attendance-classes',
        group: 'Attendance',
        label: 'Class & Section View',
        icon: Layers,
        visible: canMarkAttendance,
      },
      {
        id: 'attendance-reports',
        group: 'Attendance',
        label: 'Attendance Reports',
        icon: FileSpreadsheet,
        visible: canMarkAttendance,
      },
      {
        id: 'attendance-settings',
        group: 'Attendance',
        label: 'Attendance Settings',
        icon: Settings,
        visible: isSchoolAdmin || isAttendanceOfficer,
      },
      // Fees & Financial Management (Phase 3)
      {
        id: 'fees-dashboard',
        group: 'Fees Management',
        label: 'Fees Dashboard',
        icon: TrendingUp,
        visible: canAccessFees,
      },
      {
        id: 'fees-collect',
        group: 'Fees Management',
        label: 'Collect Fees Counter',
        icon: Wallet,
        visible: canCollectFees,
      },
      {
        id: 'fees-assignments',
        group: 'Fees Management',
        label: 'Student Fee Assignment',
        icon: Layers,
        visible: canAccessFees,
      },
      {
        id: 'fees-installments',
        group: 'Fees Management',
        label: 'Installments & Overdue',
        icon: CalendarClock,
        visible: canAccessFees,
      },
      {
        id: 'fees-receipts',
        group: 'Fees Management',
        label: 'Receipts & Refunds',
        icon: Receipt,
        visible: canAccessFees,
      },
      {
        id: 'fees-defaulters',
        group: 'Fees Management',
        label: 'Defaulters & Reminders',
        icon: Bell,
        visible: canAccessFees,
      },
      {
        id: 'fees-discounts',
        group: 'Fees Management',
        label: 'Discounts & Concessions',
        icon: Percent,
        visible: canAccessFees,
      },
      {
        id: 'fees-structures',
        group: 'Fees Management',
        label: 'Fee Structures',
        icon: CreditCard,
        visible: canAccessFees,
      },
      {
        id: 'fees-categories',
        group: 'Fees Management',
        label: 'Fee Categories',
        icon: BookOpen,
        visible: canAccessFees,
      },
      {
        id: 'fees-reports',
        group: 'Fees Management',
        label: 'Financial Reports & Audit',
        icon: FileSpreadsheet,
        visible: canAccessFees,
      },
      {
        id: 'fees-settings',
        group: 'Fees Management',
        label: 'Payment Policy & Gateway',
        icon: Settings,
        visible: canAccessFees,
      },
      // Reports & Alerts
      {
        id: 'reports',
        group: 'Reports & Alerts',
        label: 'Admissions & Roster Exports',
        icon: BarChart3,
        visible: canViewStudents || canAccessAdmissions,
      },
      {
        id: 'notifications',
        group: 'Reports & Alerts',
        label: 'Notifications',
        icon: Bell,
        visible: isStaff,
      },
      // Phase 1 CMS Modules
      {
        id: 'pages',
        group: 'Website & CMS',
        label: 'Website Pages',
        icon: Globe,
        visible: canManageCms,
      },
      {
        id: 'homepage',
        group: 'Website & CMS',
        label: 'Homepage Settings',
        icon: Home,
        visible: isSchoolAdmin,
      },
      {
        id: 'about',
        group: 'Website & CMS',
        label: 'About Us',
        icon: Award,
        visible: isSchoolAdmin,
      },
      {
        id: 'academics',
        group: 'Website & CMS',
        label: 'Public Academics',
        icon: BookOpen,
        visible: isSchoolAdmin,
      },
      {
        id: 'facilities',
        group: 'Website & CMS',
        label: 'Facilities',
        icon: Building2,
        visible: isSchoolAdmin,
      },
      {
        id: 'gallery',
        group: 'Website & CMS',
        label: 'Gallery',
        icon: ImageIcon,
        visible: canManageCms,
      },
      {
        id: 'news',
        group: 'Website & CMS',
        label: 'News',
        icon: Newspaper,
        visible: canManageCms,
      },
      {
        id: 'events',
        group: 'Website & CMS',
        label: 'Events',
        icon: Calendar,
        visible: canManageCms,
      },
      {
        id: 'notices',
        group: 'Website & CMS',
        label: 'Notices',
        icon: FileText,
        visible: canManageCms,
      },
      {
        id: 'disclosure',
        group: 'Website & CMS',
        label: 'Public Disclosure',
        icon: FileCheck,
        visible: isSchoolAdmin,
      },
      {
        id: 'downloads',
        group: 'Website & CMS',
        label: 'Downloads',
        icon: FileDown,
        visible: isSchoolAdmin,
      },
      {
        id: 'contact',
        group: 'Website & CMS',
        label: 'Contact Enquiries',
        icon: Mail,
        visible: isSchoolAdmin,
      },
      {
        id: 'media',
        group: 'Website & CMS',
        label: 'Media Library',
        icon: FolderOpen,
        visible: canManageCms,
      },
      {
        id: 'seo',
        group: 'Website & CMS',
        label: 'SEO Settings',
        icon: SearchCode,
        visible: isSchoolAdmin,
      },
      {
        id: 'settings',
        group: 'Website & CMS',
        label: 'Website Settings',
        icon: Settings,
        visible: isSchoolAdmin,
      },
      // System Administration
      {
        id: 'users',
        group: 'Administration',
        label: 'User Management',
        icon: Users,
        visible: isSuperAdmin,
      },
      {
        id: 'audit',
        group: 'Administration',
        label: 'Audit Logs',
        icon: ShieldAlert,
        visible: isSchoolAdmin,
      },
    ],
    [
      canManageCms,
      canAccessAdmissions,
      canViewStudents,
      canMarkAttendance,
      canAccessFees,
      canCollectFees,
      isSchoolAdmin,
      isAttendanceOfficer,
      isSuperAdmin,
      isStaff,
    ],
  );

  const visibleMenu = useMemo(
    () => sidebarItems.filter((item) => item.visible),
    [sidebarItems],
  );

  // Ensure initial active tab matches the signed-in user's role permissions
  useEffect(() => {
    if (!authReady || !isStaff || visibleMenu.length === 0) return;
    const isCurrentVisible = visibleMenu.some((i) => i.id === activeTab);
    if (!isCurrentVisible) {
      setActiveTab(visibleMenu[0].id);
    }
  }, [authReady, isStaff, visibleMenu, activeTab]);

  const loadAllAdminData = useCallback(async () => {
    if (!isStaff) return;
    setLoadingAdmin(true);
    try {
      if (isSchoolAdmin) {
        await initializeSchoolDatabaseIfEmpty();
        await runPhase2Migrations();
        await runPhase3Migrations();
        await runPhase4Migrations();
      }

      if (canManageCms) {
        const [
          p,
          sec,
          msg,
          mgmt,
          prog,
          cls,
          fac,
          gCat,
          gal,
          news,
          evts,
          not,
          docs,
          media,
          seo,
        ] = await Promise.all([
          adminListCollection<WebsitePage>('websitePages'),
          adminListCollection<WebsiteSection>('websiteSections'),
          adminListCollection<SchoolMessage>('schoolMessages'),
          adminListCollection<ManagementMember>('managementMembers'),
          adminListCollection<AcademicProgram>('academicPrograms'),
          adminListCollection<AcademicClass>('academicClasses'),
          adminListCollection<Facility>('facilities'),
          adminListCollection<GalleryCategory>('galleryCategories'),
          adminListCollection<GalleryItem>('galleries'),
          adminListCollection<NewsArticle>('newsArticles'),
          adminListCollection<SchoolEvent>('events'),
          adminListCollection<Notice>('notices'),
          adminListCollection<PublicDocument>('publicDocuments'),
          adminListCollection<MediaFile>('mediaFiles'),
          adminListCollection<SeoMetadata>('seoMetadata'),
        ]);

        setPages(p);
        setSections(sec);
        setMessages(msg);
        setManagement(mgmt.sort((a, b) => a.displayOrder - b.displayOrder));
        setPrograms(prog.sort((a, b) => a.displayOrder - b.displayOrder));
        setClasses(cls.sort((a, b) => a.displayOrder - b.displayOrder));
        setFacilities(fac.sort((a, b) => a.displayOrder - b.displayOrder));
        setGalleryCategories(gCat.sort((a, b) => a.displayOrder - b.displayOrder));
        setGalleries(gal);
        setNewsArticles(news);
        setEvents(evts);
        setNotices(not);
        setPublicDocuments(docs);
        setMediaFiles(media);
        setSeoList(seo);
      }

      if (canAccessAdmissions) {
        const [admEnq, admApps, appDocs, fups, notesList, hist] = await Promise.all([
          listSchoolCollection<AdmissionEnquiry>('admissionEnquiries', 400),
          listSchoolCollection<AdmissionApplication>('admissionApplications', 400),
          listSchoolCollection<ApplicationDocument>('applicationDocuments', 600),
          listSchoolCollection<EnquiryFollowup>('enquiryFollowups', 400),
          listSchoolCollection<EnquiryNote>('enquiryNotes', 500),
          listSchoolCollection<AdmissionStatusHistory>('admissionStatusHistory', 500),
        ]);
        setAdmissionEnquiries(admEnq);
        setAdmissionApplications(admApps);
        setApplicationDocuments(appDocs);
        setEnquiryFollowups(fups);
        setEnquiryNotes(notesList);
        setStatusHistory(hist);
      }

      let loadedStudents: StudentRecord[] = [];
      if (canViewStudents) {
        const [stuList, enrList] = await Promise.all([
          listStudentsForRole(role, assignedClasses),
          listEnrollmentsForRole(role, assignedClasses),
        ]);
        loadedStudents = stuList;
        setStudents(stuList);
        setEnrollments(enrList);
      }

      if (canViewStudents || canAccessAdmissions || canMarkAttendance || canAccessFees) {
        const [parList, clsList, secList, sesList] = await Promise.all([
          listSchoolCollection<ParentRecord>('parents', 400),
          listSchoolCollection<SchoolClass>('schoolClasses', 100),
          listSchoolCollection<SchoolSection>('schoolSections', 200),
          listSchoolCollection<AcademicSession>('academicSessions', 50),
        ]);
        setParents(parList);
        setSchoolClasses(clsList.sort((a, b) => a.displayOrder - b.displayOrder));
        setSchoolSections(secList);
        setAcademicSessions(sesList.sort((a, b) => a.label.localeCompare(b.label)));
        if (canEditStudents || canAccessAdmissions) {
          void syncAllParentsToServer(parList, loadedStudents).catch(() => undefined);
        }
      }

      if (canEditStudents || canAccessAdmissions || isTeacher) {
        const actList = await listSchoolCollection<StudentActivityLog>('studentActivityLogs', 400);
        setStudentActivityLogs(actList);
      }

      if (isSchoolAdmin || isTeacher) {
        const promList = await listSchoolCollection<StudentPromotion>('studentPromotions', 300);
        setPromotionLogs(promList);
      }

      if (canEditStudents || canAccessAdmissions) {
        const stuDocs = await listSchoolCollection<StudentDocument>('studentDocuments', 500);
        setStudentDocuments(stuDocs);
      }

      if (canMarkAttendance) {
        const [attCfg, attRecs, attCorr, attLogs] = await Promise.all([
          loadAttendanceSettings(),
          listAttendanceRecordsForRole(role, assignedClasses),
          listAttendanceCorrectionsForRole(role, assignedClasses),
          listAttendanceAuditLogsForRole(role, assignedClasses),
        ]);
        setAttendanceSettings(attCfg);
        setAttendanceRecords(attRecs);
        setAttendanceCorrections(attCorr);
        setAttendanceAuditLogs(attLogs);
      }

      if (canAccessFees) {
        const [
          fCats,
          fStructs,
          fItems,
          fAssigns,
          fInsts,
          fPays,
          pAllocs,
          fRcpts,
          fDiscs,
          sConcs,
          fAdjs,
          fRefs,
          fRems,
          pgOrds,
          pgEvts,
          payCfg,
        ] = await Promise.all([
          listFeeCategories(),
          listFeeStructures(),
          listFeeStructureItems(),
          listStudentFeeAssignments(),
          listStudentFeeInstallments(),
          listFeePayments(),
          listPaymentAllocations(),
          listFeeReceipts(),
          listFeeDiscounts(),
          listStudentConcessions(),
          listFeeAdjustments(),
          listFeeRefunds(),
          listFeeReminders(),
          listPaymentGatewayOrders(),
          listPaymentGatewayEvents(),
          loadPaymentSettings(),
        ]);
        setFeeCategories(fCats);
        setFeeStructures(fStructs);
        setFeeStructureItems(fItems);
        setFeeAssignments(fAssigns);
        setFeeInstallments(fInsts);
        setFeePayments(fPays);
        setPaymentAllocations(pAllocs);
        setFeeReceipts(fRcpts);
        setFeeDiscounts(fDiscs);
        setStudentConcessions(sConcs);
        setFeeAdjustments(fAdjs);
        setFeeRefunds(fRefs);
        setFeeReminders(fRems);
        setPaymentGatewayOrders(pgOrds);
        setPaymentGatewayEvents(pgEvts);
        setPaymentSettings(payCfg);

        if (isSchoolAdmin || isAccountant) {
          const finLogs = await listFinancialAuditLogs();
          setFinancialAuditLogs(finLogs);
        }
      }

      const notifList = await listSchoolCollection<NotificationLog>('notificationLogs', 200);
      setNotifications(notifList);

      if (isSchoolAdmin) {
        const [cnt, logs] = await Promise.all([
          adminListCollection<ContactEnquiry>('contactEnquiries'),
          adminListAuditLogs(),
        ]);
        setContactEnquiries(cnt);
        setAuditLogs(logs);
      }

      if (isSchoolAdmin || canViewStudents || canAccessAdmissions) {
        const [tchList, subList, clsAsgList, subAsgList] = await Promise.all([
          listTeachers(),
          listSubjects(),
          listTeacherClassAssignments(),
          listTeacherSubjectAssignments(),
        ]);
        setTeachers(tchList);
        setSubjects(subList);
        setTeacherClassAssignments(clsAsgList);
        setTeacherSubjectAssignments(subAsgList);
      }

      if (isSchoolAdmin || canAccessAdmissions) {
        const qList = await listQueriesForAdmin();
        setParentQueries(qList);
      }

      if (isSuperAdmin) {
        const invites = await adminListStaffInvites();
        setStaffInvites(invites);
        await syncStaffRegistryToServer(invites);
      }

      await refreshData();
    } finally {
      setLoadingAdmin(false);
    }
  }, [
    isStaff,
    isSchoolAdmin,
    isSuperAdmin,
    isAccountant,
    isTeacher,
    canManageCms,
    canAccessAdmissions,
    canViewStudents,
    canEditStudents,
    canMarkAttendance,
    canAccessFees,
    role,
    assignedClasses,
    refreshData,
  ]);

  useEffect(() => {
    if (authReady && isStaff) {
      void loadAllAdminData();
    }
  }, [authReady, isStaff, loadAllAdminData]);

  const referencedUrls = useMemo(() => {
    const urls = new Set<string>();
    if (settings.logoUrl) urls.add(settings.logoUrl);
    homepage.heroSlides.forEach((s) => s.imageUrl && urls.add(s.imageUrl));
    galleries.forEach((g) => g.imageUrl && urls.add(g.imageUrl));
    newsArticles.forEach((n) => n.imageUrl && urls.add(n.imageUrl));
    events.forEach((e) => e.imageUrl && urls.add(e.imageUrl));
    notices.forEach((n) => n.pdfUrl && urls.add(n.pdfUrl));
    publicDocuments.forEach((d) => d.pdfUrl && urls.add(d.pdfUrl));
    facilities.forEach((f) => f.featuredImage && urls.add(f.featuredImage));
    pages.forEach((p) => p.bannerImageUrl && urls.add(p.bannerImageUrl));
    sections.forEach((s) => s.imageUrl && urls.add(s.imageUrl));
    return urls;
  }, [
    settings.logoUrl,
    homepage.heroSlides,
    galleries,
    newsArticles,
    events,
    notices,
    publicDocuments,
    facilities,
    pages,
    sections,
  ]);

  const unreadNotifCount = useMemo(() => {
    if (!user?.uid) return 0;
    return notifications.filter((n) => !n.readByUids.includes(user.uid)).length;
  }, [notifications, user?.uid]);

  const effectiveCounselors: StaffInvite[] = useMemo(() => {
    if (staffInvites.length > 0) return staffInvites;
    if (!user?.email) return [];
    return [
      {
        email: user.email,
        name: user.displayName || user.email,
        schoolId: DEFAULT_SCHOOL_ID,
        role: (role === 'viewer' ? 'admission_officer' : role) as StaffRoleType,
        permissions: [],
        active: true,
      },
    ];
  }, [staffInvites, user, role]);

  const groupedSidebar = useMemo(() => {
    const groups: Array<{ group: string; items: SidebarItem[] }> = [];
    const seen = new Map<string, SidebarItem[]>();
    visibleMenu.forEach((item) => {
      const existing = seen.get(item.group);
      if (existing) {
        existing.push(item);
      } else {
        const arr = [item];
        seen.set(item.group, arr);
        groups.push({ group: item.group, items: arr });
      }
    });
    return groups;
  }, [visibleMenu]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-600">
        Verifying administrator session...
      </div>
    );
  }

  if (!user || !isStaff) {
    return <Navigate to="/admin/login" replace />;
  }

  const activeLabel = visibleMenu.find((i) => i.id === activeTab)?.label || 'Overview';

  const handleLogout = async () => {
    await signOut();
    navigate('/admin/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-white border-r border-slate-200 shrink-0 print:hidden">
        <div className="h-16 px-5 border-b border-slate-200 flex items-center gap-2.5">
          <span className="w-7 h-7 rounded bg-[#162C4E] text-white font-display font-semibold text-xs flex items-center justify-center">
            {settings.shortName?.charAt(0) || 'A'}
          </span>
          <span className="font-display font-semibold text-sm text-slate-900 truncate">
            School Platform
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-5" aria-label="Platform Sidebar">
          {groupedSidebar.map((grp) => (
            <div key={grp.group} className="space-y-0.5">
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {grp.group}
              </p>
              {grp.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      active ? 'bg-[#162C4E] text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === 'notifications' && unreadNotifCount > 0 && (
                      <span
                        className={`text-[10px] font-mono font-semibold tabular-nums ${
                          active ? 'text-amber-300' : 'text-[#9A6B2F]'
                        }`}
                      >
                        {unreadNotifCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-200">
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex print:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} />
          <aside className="relative z-10 w-64 bg-white h-full flex flex-col border-r border-slate-200">
            <div className="h-16 px-4 border-b border-slate-200 flex items-center justify-between">
              <span className="font-display font-semibold text-sm text-slate-900">
                School Platform
              </span>
              <button type="button" onClick={() => setSidebarOpen(false)} className="p-1.5">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-4">
              {groupedSidebar.map((grp) => (
                <div key={grp.group} className="space-y-0.5">
                  <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {grp.group}
                  </p>
                  {grp.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(item.id);
                          setSidebarOpen(false);
                        }}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg ${
                          activeTab === item.id ? 'bg-[#162C4E] text-white' : 'text-slate-700'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>
            <div className="p-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-red-700"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <p className="text-sm text-slate-500 truncate">
              <span>{settings.shortName || settings.schoolName}</span>
              <span className="mx-2">/</span>
              <span className="font-semibold text-slate-900">{activeLabel}</span>
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              className="relative p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              aria-label="Open notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifCount > 0 && (
                <span className="absolute -top-1 -right-1 px-1 min-w-[16px] h-4 bg-[#9A6B2F] text-white text-[10px] font-mono font-semibold flex items-center justify-center rounded-sm tabular-nums">
                  {unreadNotifCount}
                </span>
              )}
            </button>

            <span className="hidden md:inline text-xs text-slate-600">
              {user.email} ·{' '}
              <span className="font-mono uppercase">{role.replace(/_/g, ' ')}</span>
            </span>

            {(isTeacher || isSchoolAdmin) && (
              <Link
                to="/teacher/dashboard"
                className="px-3.5 py-1.5 text-xs font-semibold border border-[#162C4E]/30 rounded-lg text-[#162C4E] hover:bg-slate-50 whitespace-nowrap"
              >
                Teacher Portal
              </Link>
            )}

            <Link
              to="/"
              className="px-3.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              View Website
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {loadingAdmin ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Loading live platform records...
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && canManageCms && (
                <DashboardOverviewModule
                  admissionEnquiries={admissionEnquiries}
                  contactEnquiries={contactEnquiries}
                  pagesCount={pages.filter((p) => p.status === 'published').length}
                  galleryCount={galleries.length}
                  newsCount={newsArticles.length}
                  eventsCount={events.length}
                  noticesCount={notices.filter((n) => n.status === 'published').length}
                  auditLogs={auditLogs}
                  onNavigate={setActiveTab}
                />
              )}

              {/* Phase 2: Admissions */}
              {activeTab === 'admissions-dashboard' && canAccessAdmissions && (
                <AdmissionDashboardModule
                  enquiries={admissionEnquiries}
                  applications={admissionApplications}
                  followups={enquiryFollowups}
                  onNavigate={setActiveTab}
                />
              )}
              {activeTab === 'admissions-enquiries' && canAccessAdmissions && (
                <AdmissionEnquiriesModule
                  enquiries={admissionEnquiries}
                  followups={enquiryFollowups}
                  notes={enquiryNotes}
                  statusHistory={statusHistory}
                  staffInvites={effectiveCounselors}
                  schoolClasses={schoolClasses}
                  sessions={academicSessions}
                  isSuperAdmin={isSuperAdmin}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'admissions-applications' && canAccessAdmissions && (
                <AdmissionApplicationsModule
                  applications={admissionApplications}
                  applicationDocuments={applicationDocuments}
                  statusHistory={statusHistory}
                  admissionSettings={admissionSettings}
                  schoolClasses={schoolClasses}
                  schoolSections={schoolSections}
                  sessions={academicSessions}
                  isSchoolAdmin={isSchoolAdmin}
                  isSuperAdmin={isSuperAdmin}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'admissions-followups' && canAccessAdmissions && (
                <FollowupsModule
                  followups={enquiryFollowups}
                  onReload={loadAllAdminData}
                />
              )}

              {/* Phase 2: Student Management */}
              {activeTab === 'students-dashboard' && canViewStudents && (
                <StudentDashboardModule
                  students={students}
                  sessions={academicSessions}
                  onNavigate={setActiveTab}
                />
              )}
              {activeTab === 'students-directory' && canViewStudents && (
                <StudentDirectoryModule
                  students={students}
                  parents={parents}
                  enrollments={enrollments}
                  studentDocuments={studentDocuments}
                  activityLogs={studentActivityLogs}
                  schoolClasses={schoolClasses}
                  schoolSections={schoolSections}
                  sessions={academicSessions}
                  canEditStudents={canEditStudents}
                  canAccessProtectedFiles={canAccessAdmissions || canEditStudents}
                  isSchoolAdmin={isSchoolAdmin}
                  isSuperAdmin={isSuperAdmin}
                  isTeacher={isTeacher}
                  canViewAttendanceTab={canMarkAttendance}
                  canCorrectAttendance={canCorrectAttendance}
                  attendanceRecords={attendanceRecords}
                  attendanceCorrections={attendanceCorrections}
                  attendanceSettings={attendanceSettings}
                  canViewFeesTab={canAccessFees}
                  feeAssignments={feeAssignments}
                  feeInstallments={feeInstallments}
                  feePayments={feePayments}
                  feeReceipts={feeReceipts}
                  studentConcessions={studentConcessions}
                  onOpenFeeCollection={(studentDocId) => {
                    setFeeCollectTarget({ studentDocId });
                    setActiveTab('fees-collect');
                  }}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'students-classes' && canViewStudents && (
                <ClassesSectionsModule
                  schoolClasses={schoolClasses}
                  schoolSections={schoolSections}
                  students={students}
                  staffInvites={effectiveCounselors}
                  isSchoolAdmin={isSchoolAdmin}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'students-sessions' && isSchoolAdmin && (
                <AcademicSessionsModule
                  sessions={academicSessions}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'students-promotions' && isSchoolAdmin && (
                <StudentPromotionsModule
                  students={students}
                  sessions={academicSessions}
                  schoolClasses={schoolClasses}
                  schoolSections={schoolSections}
                  promotionLogs={promotionLogs}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'students-parents' && canViewStudents && (
                <ParentManagementModule
                  parents={parents}
                  students={students}
                  canEdit={canEditStudents || canAccessAdmissions}
                  onReload={loadAllAdminData}
                />
              )}

              {/* Phase 4: Faculty & Portals */}
              {activeTab === 'faculty-teachers' && (isSchoolAdmin || canViewStudents) && (
                <TeacherManagementModule
                  teachers={teachers}
                  subjects={subjects}
                  schoolClasses={schoolClasses}
                  schoolSections={schoolSections}
                  sessions={academicSessions}
                  canManage={isSchoolAdmin}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'faculty-academics' && (isSchoolAdmin || isTeacher) && (
                <SubjectsAndAcademicsAdminModule
                  subjects={subjects}
                  schoolClasses={schoolClasses}
                  teacherClassAssignments={teacherClassAssignments}
                  teacherSubjectAssignments={teacherSubjectAssignments}
                  canManage={isSchoolAdmin}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'faculty-queries' && (isSchoolAdmin || canAccessAdmissions) && (
                <ParentQueriesAdminModule
                  queries={parentQueries}
                  teachers={teachers}
                  staffInvites={staffInvites}
                  onReload={loadAllAdminData}
                />
              )}

              {/* Phase 3: Attendance Management */}
              {activeTab === 'attendance-dashboard' && canMarkAttendance && (
                <AttendanceDashboardModule
                  students={students}
                  sessions={academicSessions}
                  schoolClasses={schoolClasses}
                  schoolSections={schoolSections}
                  attendanceRecords={attendanceRecords}
                  attendanceAuditLogs={attendanceAuditLogs}
                  canManageAttendance={canManageAttendance}
                  assignedClasses={assignedClasses}
                  onNavigate={setActiveTab}
                  onSelectForMarking={(className, sectionName, date, session) => {
                    setAttendancePreset({ className, sectionName, date, session });
                    setActiveTab('attendance-daily');
                  }}
                />
              )}
              {activeTab === 'attendance-daily' && canMarkAttendance && (
                <DailyAttendanceModule
                  students={students}
                  sessions={academicSessions}
                  schoolClasses={schoolClasses}
                  schoolSections={schoolSections}
                  attendanceRecords={attendanceRecords}
                  attendanceSettings={attendanceSettings}
                  canManageAttendance={canManageAttendance}
                  canCorrectAttendance={canCorrectAttendance}
                  assignedClasses={assignedClasses}
                  initialSelection={attendancePreset}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'attendance-classes' && canMarkAttendance && (
                <ClassAttendanceModule
                  students={students}
                  sessions={academicSessions}
                  schoolClasses={schoolClasses}
                  schoolSections={schoolSections}
                  attendanceRecords={attendanceRecords}
                  attendanceCorrections={attendanceCorrections}
                  canManageAttendance={canManageAttendance}
                  assignedClasses={assignedClasses}
                />
              )}
              {activeTab === 'attendance-reports' && canMarkAttendance && (
                <AttendanceReportsModule
                  students={students}
                  sessions={academicSessions}
                  schoolClasses={schoolClasses}
                  schoolSections={schoolSections}
                  attendanceRecords={attendanceRecords}
                  canManageAttendance={canManageAttendance}
                  assignedClasses={assignedClasses}
                />
              )}
              {activeTab === 'attendance-settings' && (isSchoolAdmin || isAttendanceOfficer) && (
                <AttendanceSettingsModule settings={attendanceSettings} onReload={loadAllAdminData} />
              )}

              {/* Phase 3: Fees Management */}
              {activeTab === 'fees-dashboard' && canAccessFees && (
                <FeesDashboardModule
                  sessions={academicSessions}
                  schoolClasses={schoolClasses}
                  schoolSections={schoolSections}
                  assignments={feeAssignments}
                  installments={feeInstallments}
                  payments={feePayments}
                  refunds={feeRefunds}
                  concessionsTotalPaise={sumPaise(
                    studentConcessions.filter((c) => c.status === 'approved').map((c) => c.amountPaise),
                  )}
                  onNavigate={setActiveTab}
                  onCollectForStudent={(studentDocId) => {
                    setFeeCollectTarget({ studentDocId });
                    setActiveTab('fees-collect');
                  }}
                />
              )}
              {activeTab === 'fees-collect' && canCollectFees && (
                <FeeCollectionModule
                  students={students}
                  assignments={feeAssignments}
                  installments={feeInstallments}
                  paymentSettings={paymentSettings}
                  schoolSettings={settings}
                  initialStudentDocId={feeCollectTarget?.studentDocId}
                  initialInstallmentId={feeCollectTarget?.installmentId}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'fees-assignments' && canAccessFees && (
                <StudentFeeAssignmentModule
                  students={students}
                  sessions={academicSessions}
                  schoolClasses={schoolClasses}
                  schoolSections={schoolSections}
                  structures={feeStructures}
                  structureItems={feeStructureItems}
                  discounts={feeDiscounts}
                  assignments={feeAssignments}
                  canApproveConcessions={canApproveConcessions}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'fees-installments' && canAccessFees && (
                <InstallmentsAndDueFeesModule
                  installments={feeInstallments}
                  assignments={feeAssignments}
                  structures={feeStructures}
                  paymentSettings={paymentSettings}
                  canAdjustFees={canManageFeesMaster}
                  onCollectForStudent={(studentDocId, installmentId) => {
                    setFeeCollectTarget({ studentDocId, installmentId });
                    setActiveTab('fees-collect');
                  }}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'fees-receipts' && canAccessFees && (
                <FeeReceiptsModule
                  receipts={feeReceipts}
                  payments={feePayments}
                  refunds={feeRefunds}
                  assignments={feeAssignments}
                  allocations={paymentAllocations}
                  installments={feeInstallments}
                  schoolSettings={settings}
                  canProcessRefund={canManageFeesMaster}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'fees-defaulters' && canAccessFees && (
                <DefaultersModule
                  students={students}
                  parents={parents}
                  assignments={feeAssignments}
                  installments={feeInstallments}
                  reminders={feeReminders}
                  onCollectForStudent={(studentDocId) => {
                    setFeeCollectTarget({ studentDocId });
                    setActiveTab('fees-collect');
                  }}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'fees-discounts' && canAccessFees && (
                <DiscountsConcessionsModule
                  discounts={feeDiscounts}
                  concessions={studentConcessions}
                  assignments={feeAssignments}
                  installments={feeInstallments}
                  canManageRules={canManageFeesMaster}
                  canApproveConcessions={canApproveConcessions}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'fees-structures' && canAccessFees && (
                <FeeStructuresModule
                  structures={feeStructures}
                  structureItems={feeStructureItems}
                  categories={feeCategories}
                  sessions={academicSessions}
                  schoolClasses={schoolClasses}
                  paymentSettings={paymentSettings}
                  canEdit={canManageFeesMaster}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'fees-categories' && canAccessFees && (
                <FeeCategoriesModule
                  categories={feeCategories}
                  canEdit={canManageFeesMaster}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'fees-reports' && canAccessFees && (
                <FinancialReportsAndHistoryModule
                  sessions={academicSessions}
                  schoolClasses={schoolClasses}
                  schoolSections={schoolSections}
                  categories={feeCategories}
                  assignments={feeAssignments}
                  installments={feeInstallments}
                  payments={feePayments}
                  concessions={studentConcessions}
                  refunds={feeRefunds}
                  adjustments={feeAdjustments}
                  gatewayOrders={paymentGatewayOrders}
                  gatewayEvents={paymentGatewayEvents}
                  financialAuditLogs={financialAuditLogs}
                  canViewAuditLogs={isSchoolAdmin || isAccountant}
                />
              )}
              {activeTab === 'fees-settings' && canAccessFees && (
                <PaymentSettingsModule
                  settings={paymentSettings}
                  canEdit={canModifyPaymentSettings}
                  onReload={loadAllAdminData}
                />
              )}

              {/* Reports & Alerts */}
              {activeTab === 'reports' && (canViewStudents || canAccessAdmissions) && (
                <ReportsModule
                  enquiries={admissionEnquiries}
                  applications={admissionApplications}
                  followups={enquiryFollowups}
                  students={students}
                  schoolClasses={schoolClasses}
                  sessions={academicSessions}
                  canAccessAdmissions={canAccessAdmissions}
                  canViewStudents={canViewStudents}
                />
              )}
              {activeTab === 'notifications' && (
                <NotificationsModule
                  notifications={notifications}
                  currentUid={user.uid}
                  onReload={loadAllAdminData}
                />
              )}

              {/* Phase 1 CMS Modules */}
              {activeTab === 'pages' && canManageCms && (
                <WebsitePagesModule
                  pages={pages}
                  sections={sections}
                  canDelete={isSchoolAdmin}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'homepage' && isSchoolAdmin && (
                <HomepageSettingsModule homepage={homepage} onReload={loadAllAdminData} />
              )}
              {activeTab === 'about' && isSchoolAdmin && (
                <AboutUsModule
                  messages={messages}
                  management={management}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'academics' && isSchoolAdmin && (
                <AcademicsModule
                  programs={programs}
                  classes={classes}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'facilities' && isSchoolAdmin && (
                <FacilitiesModule facilities={facilities} onReload={loadAllAdminData} />
              )}
              {activeTab === 'gallery' && canManageCms && (
                <GalleryModule
                  categories={galleryCategories}
                  items={galleries}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'news' && canManageCms && (
                <NewsModule
                  articles={newsArticles}
                  canDelete={isSchoolAdmin}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'events' && canManageCms && (
                <EventsModule
                  events={events}
                  canDelete={isSchoolAdmin}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'notices' && canManageCms && (
                <NoticesModule
                  notices={notices}
                  canDelete={isSchoolAdmin}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'disclosure' && isSchoolAdmin && (
                <DocumentsModule
                  sectionFilter="disclosure"
                  title="Mandatory Public Disclosure"
                  documents={publicDocuments}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'downloads' && isSchoolAdmin && (
                <DocumentsModule
                  sectionFilter="downloads"
                  title="Downloads & School Circulars"
                  documents={publicDocuments}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'contact' && isSchoolAdmin && (
                <ContactEnquiriesModule
                  enquiries={contactEnquiries}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'media' && canManageCms && (
                <MediaLibraryModule
                  mediaFiles={mediaFiles}
                  referencedUrls={referencedUrls}
                  canDelete={isSchoolAdmin}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'seo' && isSchoolAdmin && (
                <SeoSettingsModule seoList={seoList} onReload={loadAllAdminData} />
              )}
              {activeTab === 'settings' && isSchoolAdmin && (
                <WebsiteSettingsModule settings={settings} onReload={loadAllAdminData} />
              )}
              {activeTab === 'users' && isSuperAdmin && (
                <UserManagementModule
                  staffInvites={staffInvites}
                  schoolClasses={schoolClasses}
                  onReload={loadAllAdminData}
                />
              )}
              {activeTab === 'audit' && isSchoolAdmin && (
                <AuditLogsModule logs={auditLogs} />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
