import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FilePlus2,
  Plus,
  Search,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AcademicSession,
  AttendanceCorrection,
  AttendanceRecord,
  AttendanceSettings,
  AttendanceStatus,
  FeePayment,
  FeeReceipt,
  ParentRecord,
  ProtectedDocType,
  SchoolClass,
  SchoolSection,
  StaffInvite,
  StudentActivityLog,
  StudentConcession,
  StudentDocument,
  StudentEnrollment,
  StudentFeeAssignment,
  StudentFeeInstallment,
  StudentPromotion,
  StudentRecord,
  StudentStatus,
} from '../../types/cms';
import { DEFAULT_SCHOOL_ID } from '../../lib/firebase';
import { adminDeleteDoc, makeSafeId } from '../../services/cmsService';
import {
  addStudentProtectedDocument,
  deleteStudentDocument,
  executeBulkStudentPromotion,
  registerStudentManually,
  saveAcademicSession,
  saveSchoolClass,
  saveSchoolSection,
  updateStudentProfile,
  uploadPrivateDocument,
  UploadedPrivateDocResult,
} from '../../services/phase2Service';
import { correctAttendanceRecord } from '../../services/phase3Service';
import { DEFAULT_ATTENDANCE_SETTINGS } from '../../data/defaultSchoolSeed';
import { formatPaise, sumPaise } from '../../lib/moneyUtils';
import { exportRowsToCsv } from '../../lib/exportUtils';
import { ProtectedAvatar, ProtectedDocumentButton } from './ProtectedDocumentViewer';
import { HorizontalBarChart } from './Phase2Charts';

export function StudentDashboardModule({
  students,
  sessions,
  onNavigate,
}: {
  students: StudentRecord[];
  sessions: AcademicSession[];
  onNavigate: (tab: string) => void;
}) {
  const today = new Date();
  const thirtyDaysAgo = new Date(today.getTime() - 30 * 86400000).toISOString().split('T')[0];

  const activeStudents = students.filter((s) => s.status === 'active');
  const newlyAdmitted = students.filter((s) => s.admissionDate >= thirtyDaysAgo);
  const inactiveCount = students.filter(
    (s) => s.status === 'inactive' || s.status === 'transferred' || s.status === 'graduated',
  );

  const classDistribution = useMemo(() => {
    const map = new Map<string, number>();
    activeStudents.forEach((s) => {
      const key = `${s.className} (${s.sectionName})`;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);
  }, [activeStudents]);

  const genderBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    students.forEach((s) => map.set(s.gender, (map.get(s.gender) || 0) + 1));
    return Array.from(map.entries()).map(([label, value]) => ({ label, value }));
  }, [students]);

  const sessionBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    sessions.forEach((ses) => map.set(ses.label, 0));
    students.forEach((s) => map.set(s.academicSession, (map.get(s.academicSession) || 0) + 1));
    return Array.from(map.entries()).map(([label, value]) => ({ label, value }));
  }, [students, sessions]);

  const kpis = [
    { label: 'Total Students', value: students.length },
    { label: 'Active Enrolled', value: activeStudents.length },
    { label: 'Newly Admitted (30d)', value: newlyAdmitted.length },
    { label: 'Inactive / Transferred', value: inactiveCount.length },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            Student Management Dashboard
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Live student enrollment overview across active classes, sections, and academic sessions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('students-directory')}
          className="px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
        >
          Open Student Directory
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <button
            key={k.label}
            type="button"
            onClick={() => onNavigate('students-directory')}
            className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-400 transition-colors"
          >
            <p className="text-xs font-medium text-slate-500">{k.label}</p>
            <p className="font-display text-3xl font-semibold text-slate-900 mt-1.5 tabular-nums">
              {k.value}
            </p>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <HorizontalBarChart
          title="Class & Section Enrollment Counts"
          subtitle="Active students grouped by class and section"
          data={classDistribution}
        />
        <div className="space-y-6">
          <HorizontalBarChart
            title="Academic Session Breakdown"
            data={sessionBreakdown}
            barColor="#9A6B2F"
          />
          <HorizontalBarChart title="Gender Breakdown" data={genderBreakdown} barColor="#334155" />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-slate-900">Recently Added Students</h3>
          <button
            type="button"
            onClick={() => onNavigate('students-directory')}
            className="text-xs font-semibold text-[#162C4E] hover:underline"
          >
            View All &rarr;
          </button>
        </div>
        {students.length === 0 ? (
          <p className="text-sm text-slate-500">
            No students enrolled yet. Convert an approved application or register a student manually.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {students.slice(0, 6).map((s) => (
              <div key={s.id} className="py-2.5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{s.fullName}</p>
                  <p className="text-xs text-slate-500">
                    {s.className} - Section {s.sectionName} · {s.academicSession}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-xs text-slate-700 tabular-nums">{s.studentId}</p>
                  <p className="text-xs capitalize text-slate-500">{s.status}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function StudentDirectoryModule({
  students,
  parents,
  enrollments,
  studentDocuments,
  activityLogs,
  schoolClasses,
  schoolSections,
  sessions,
  canEditStudents,
  canAccessProtectedFiles,
  isSchoolAdmin,
  isSuperAdmin,
  isTeacher,
  canViewAttendanceTab = false,
  canCorrectAttendance = false,
  attendanceRecords = [],
  attendanceCorrections = [],
  attendanceSettings = DEFAULT_ATTENDANCE_SETTINGS,
  canViewFeesTab = false,
  feeAssignments = [],
  feeInstallments = [],
  feePayments = [],
  feeReceipts = [],
  studentConcessions = [],
  onOpenFeeCollection,
  onReload,
}: {
  students: StudentRecord[];
  parents: ParentRecord[];
  enrollments: StudentEnrollment[];
  studentDocuments: StudentDocument[];
  activityLogs: StudentActivityLog[];
  schoolClasses: SchoolClass[];
  schoolSections: SchoolSection[];
  sessions: AcademicSession[];
  canEditStudents: boolean;
  canAccessProtectedFiles: boolean;
  isSchoolAdmin: boolean;
  isSuperAdmin: boolean;
  isTeacher: boolean;
  canViewAttendanceTab?: boolean;
  canCorrectAttendance?: boolean;
  attendanceRecords?: AttendanceRecord[];
  attendanceCorrections?: AttendanceCorrection[];
  attendanceSettings?: AttendanceSettings;
  canViewFeesTab?: boolean;
  feeAssignments?: StudentFeeAssignment[];
  feeInstallments?: StudentFeeInstallment[];
  feePayments?: FeePayment[];
  feeReceipts?: FeeReceipt[];
  studentConcessions?: StudentConcession[];
  onOpenFeeCollection?: (studentDocId: string) => void;
  onReload: () => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [sessionFilter, setSessionFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [profileTab, setProfileTab] = useState<
    'personal' | 'guardian' | 'academic' | 'documents' | 'activity' | 'attendance' | 'fees'
  >('personal');
  const [editMode, setEditMode] = useState(false);

  // Student Attendance Tab State
  const [attMonthFilter, setAttMonthFilter] = useState(new Date().toISOString().slice(0, 7));
  const [attCorrRecord, setAttCorrRecord] = useState<AttendanceRecord | null>(null);
  const [attCorrStatus, setAttCorrStatus] = useState<AttendanceStatus>('present');
  const [attCorrReason, setAttCorrReason] = useState('');
  const [attCorrBusy, setAttCorrBusy] = useState(false);

  // Manual Registration Modal
  const [regOpen, setRegOpen] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [regBusy, setRegBusy] = useState(false);
  const [regPhoto, setRegPhoto] = useState<UploadedPrivateDocResult | null>(null);
  const [regForm, setRegForm] = useState({
    fullName: '',
    dob: '',
    gender: 'Female' as 'Female' | 'Male' | 'Other',
    nationality: 'Indian',
    bloodGroup: '',
    address: '',
    city: '',
    state: '',
    postalCode: '',
    studentContact: '',
    fatherName: '',
    motherName: '',
    guardianName: '',
    parentPhone: '',
    alternatePhone: '',
    parentEmail: '',
    relationship: 'Father' as 'Father' | 'Mother' | 'Guardian',
    admissionDate: new Date().toISOString().split('T')[0],
    academicSession: sessions.find((s) => s.isCurrent)?.label || sessions[0]?.label || '2026-2027',
    className: schoolClasses[0]?.className || 'Grade I',
    sectionName: 'A',
    previousSchool: '',
  });

  // Edit profile state
  const [editForm, setEditForm] = useState({
    fullName: '',
    dob: '',
    gender: 'Female' as 'Female' | 'Male' | 'Other',
    nationality: 'Indian',
    bloodGroup: '',
    address: '',
    city: '',
    state: '',
    postalCode: '',
    studentContact: '',
    fatherName: '',
    motherName: '',
    guardianName: '',
    parentPhone: '',
    alternatePhone: '',
    parentEmail: '',
    className: '',
    sectionName: '',
    academicSession: '',
    status: 'active' as StudentStatus,
  });

  // Protected document upload state inside student profile
  const [docType, setDocType] = useState<ProtectedDocType>('birth_certificate');
  const [docLabel, setDocLabel] = useState('');
  const [docUploading, setDocUploading] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  const selected = useMemo(
    () => students.find((s) => s.id === selectedId) || null,
    [students, selectedId],
  );

  const openStudent = (stu: StudentRecord) => {
    setSelectedId(stu.id);
    setEditMode(false);
    setProfileTab('personal');
    setProfileMsg(null);
    setEditForm({
      fullName: stu.fullName,
      dob: stu.dob,
      gender: stu.gender,
      nationality: stu.nationality || 'Indian',
      bloodGroup: stu.bloodGroup || '',
      address: stu.address || '',
      city: stu.city || '',
      state: stu.state || '',
      postalCode: stu.postalCode || '',
      studentContact: stu.studentContact || '',
      fatherName: stu.fatherName,
      motherName: stu.motherName,
      guardianName: stu.guardianName || '',
      parentPhone: stu.parentPhone,
      alternatePhone: stu.alternatePhone || '',
      parentEmail: stu.parentEmail,
      className: stu.className,
      sectionName: stu.sectionName,
      academicSession: stu.academicSession,
      status: stu.status,
    });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (classFilter !== 'all' && s.className !== classFilter) return false;
      if (sectionFilter !== 'all' && s.sectionName !== sectionFilter) return false;
      if (sessionFilter !== 'all' && s.academicSession !== sessionFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (q) {
        const hay = `${s.studentId} ${s.admissionNumber} ${s.fullName} ${s.fatherName} ${s.parentPhone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [students, search, classFilter, sectionFilter, sessionFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const selectedParent = useMemo(() => {
    if (!selected) return null;
    return (
      parents.find((p) => p.id === selected.primaryParentId) ||
      parents.find((p) => (p.linkedStudentDocIds || []).includes(selected.id)) ||
      null
    );
  }, [parents, selected]);

  const selectedEnrollments = useMemo(
    () => enrollments.filter((e) => e.studentDocId === selected?.id),
    [enrollments, selected],
  );
  const selectedDocs = useMemo(
    () => studentDocuments.filter((d) => d.studentDocId === selected?.id),
    [studentDocuments, selected],
  );
  const selectedActivities = useMemo(
    () => activityLogs.filter((a) => a.studentDocId === selected?.id),
    [activityLogs, selected],
  );

  const handleManualRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    if (regForm.fullName.trim().length < 2 || !regForm.dob) {
      setRegError('Student name and date of birth are required.');
      return;
    }
    if (!regForm.fatherName.trim() || !regForm.motherName.trim() || !regForm.parentPhone.trim()) {
      setRegError('Parent names and contact number are required.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regForm.parentEmail.trim())) {
      setRegError('Please provide a valid parent email address.');
      return;
    }

    setRegBusy(true);
    try {
      const clsObj = schoolClasses.find((c) => c.className === regForm.className);
      const secObj = schoolSections.find(
        (s) => s.className === regForm.className && s.sectionName === regForm.sectionName,
      );
      const sesObj = sessions.find((s) => s.label === regForm.academicSession);
      await registerStudentManually({
        ...regForm,
        classId: clsObj?.id,
        sectionId: secObj?.id,
        academicSessionId: sesObj?.id,
        photoDoc: regPhoto,
      });
      setRegOpen(false);
      setRegPhoto(null);
      await onReload();
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Unable to register student.');
    } finally {
      setRegBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setProfileMsg(null);
    const clsObj = schoolClasses.find((c) => c.className === editForm.className);
    const secObj = schoolSections.find(
      (s) => s.className === editForm.className && s.sectionName === editForm.sectionName,
    );
    const sesObj = sessions.find((s) => s.label === editForm.academicSession);

    await updateStudentProfile(selected, {
      ...editForm,
      classId: clsObj?.id,
      sectionId: secObj?.id,
      academicSessionId: sesObj?.id,
    });
    setEditMode(false);
    setProfileMsg('Student record updated and logged to activity history.');
    await onReload();
  };

  const handleUploadDocForStudent = async (file: File | null) => {
    if (!file || !selected) return;
    setDocUploading(true);
    setProfileMsg(null);
    try {
      const uploaded = await uploadPrivateDocument(file, 'student');
      await addStudentProtectedDocument({
        student: selected,
        docType,
        docLabel: docLabel.trim() || docType.replace('_', ' '),
        uploaded,
      });
      setDocLabel('');
      setProfileMsg(`Uploaded protected document "${uploaded.fileName}".`);
      await onReload();
    } catch (err) {
      setProfileMsg(err instanceof Error ? err.message : 'Document upload failed.');
    } finally {
      setDocUploading(false);
    }
  };

  const handleExportCsv = () => {
    exportRowsToCsv(
      `students-${new Date().toISOString().split('T')[0]}.csv`,
      [
        'Student ID',
        'Admission No',
        'Full Name',
        'DOB',
        'Gender',
        'Class',
        'Section',
        'Session',
        'Status',
        'Father Name',
        'Parent Phone',
        'Parent Email',
      ],
      filtered.map((s) => [
        s.studentId,
        s.admissionNumber,
        s.fullName,
        s.dob,
        s.gender,
        s.className,
        s.sectionName,
        s.academicSession,
        s.status,
        s.fatherName,
        s.parentPhone,
        s.parentEmail,
      ]),
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            Student Directory &amp; Profiles
          </h2>
          <p className="text-sm text-slate-600">
            {isTeacher
              ? 'Read-only class roster scoped to your assigned teaching classes.'
              : 'Search student records, inspect 5-part institutional profiles, and register students directly.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV ({filtered.length})</span>
          </button>
          {canEditStudents && (
            <button
              type="button"
              onClick={() => {
                setRegError(null);
                setRegOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Register Student</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, STU ID, ADM #, parent..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={classFilter}
          onChange={(e) => {
            setClassFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">All Classes</option>
          {Array.from(new Set(students.map((s) => s.className))).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={sectionFilter}
          onChange={(e) => {
            setSectionFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">All Sections</option>
          {Array.from(new Set(students.map((s) => s.sectionName))).map((sec) => (
            <option key={sec} value={sec}>
              Section {sec}
            </option>
          ))}
        </select>
        <select
          value={sessionFilter}
          onChange={(e) => {
            setSessionFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">All Sessions</option>
          {Array.from(new Set(students.map((s) => s.academicSession))).map((ses) => (
            <option key={ses} value={ses}>
              {ses}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="retained">Retained</option>
          <option value="transferred">Transferred</option>
          <option value="inactive">Inactive</option>
          <option value="graduated">Graduated</option>
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Directory List */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          {paged.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No students match these filters.</p>
          ) : (
            <div className="divide-y divide-slate-200">
              {paged.map((stu) => (
                <button
                  key={stu.id}
                  type="button"
                  onClick={() => openStudent(stu)}
                  className={`w-full text-left p-4 hover:bg-slate-50 flex items-center justify-between gap-3 ${
                    selected?.id === stu.id ? 'bg-slate-50 border-l-4 border-l-[#162C4E]' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-mono text-xs text-slate-500 tabular-nums">
                      {stu.studentId} · {stu.admissionNumber}
                    </p>
                    <p className="text-sm font-semibold text-slate-900 truncate mt-0.5">
                      {stu.fullName}
                    </p>
                    <p className="text-xs text-slate-600">
                      {stu.className} - Section {stu.sectionName} · {stu.academicSession}
                    </p>
                  </div>
                  <span className="text-xs font-semibold capitalize text-[#162C4E] shrink-0">
                    {stu.status}
                  </span>
                </button>
              ))}
            </div>
          )}
          {totalPages > 1 && (
            <div className="p-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="px-2.5 py-1 border border-slate-300 rounded disabled:opacity-40"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-2.5 py-1 border border-slate-300 rounded disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 5-Section Comprehensive Student Profile */}
        <div className="lg:col-span-7">
          {selected ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-3.5">
                  <ProtectedAvatar
                    secureUrl={selected.photoSecureUrl}
                    name={selected.fullName}
                    canLoadProtected={canAccessProtectedFiles}
                  />
                  <div>
                    <p className="font-mono text-xs text-[#9A6B2F] font-semibold tabular-nums">
                      {selected.studentId} · {selected.admissionNumber}
                    </p>
                    <h3 className="font-display text-xl font-semibold text-slate-900">
                      {selected.fullName}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {selected.className} - Section {selected.sectionName} ·{' '}
                      {selected.academicSession} ·{' '}
                      <span className="capitalize font-semibold">{selected.status}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {canEditStudents && (
                    <button
                      type="button"
                      onClick={() => setEditMode((v) => !v)}
                      className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      {editMode ? 'Cancel Edit' : 'Edit Profile'}
                    </button>
                  )}
                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={async () => {
                        await adminDeleteDoc(
                          'students',
                          selected.id,
                          `Deleted student ${selected.studentId}`,
                        );
                        setSelectedId(null);
                        await onReload();
                      }}
                      className="p-1.5 text-red-600 border border-red-200 rounded-lg hover:bg-red-50"
                      title="Delete Student (Super Admin)"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {profileMsg && (
                <p className="text-xs bg-emerald-50 border border-emerald-200 text-emerald-900 p-3 rounded-lg">
                  {profileMsg}
                </p>
              )}

              {/* Profile Section Tabs */}
              <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    ['personal', 'A. Personal'],
                    ['guardian', 'B. Parents'],
                    ['academic', 'C. Academic'],
                    ['documents', 'D. Documents'],
                    ['activity', 'E. Activity'],
                    ...(canViewAttendanceTab ? ([['attendance', 'F. Attendance']] as const) : []),
                    ...(canViewFeesTab ? ([['fees', 'G. Fees']] as const) : []),
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setProfileTab(key)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
                      profileTab === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {editMode && canEditStudents ? (
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={editForm.fullName}
                        onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Date of Birth
                      </label>
                      <input
                        type="date"
                        required
                        value={editForm.dob}
                        onChange={(e) => setEditForm({ ...editForm, dob: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Class
                      </label>
                      <select
                        value={editForm.className}
                        onChange={(e) => setEditForm({ ...editForm, className: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      >
                        {schoolClasses.map((c) => (
                          <option key={c.id} value={c.className}>
                            {c.className}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Section
                      </label>
                      <select
                        value={editForm.sectionName}
                        onChange={(e) => setEditForm({ ...editForm, sectionName: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      >
                        {['A', 'B', 'C', 'D', 'Science', 'Commerce', 'Humanities'].map((sec) => (
                          <option key={sec} value={sec}>
                            {sec}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Status
                      </label>
                      <select
                        value={editForm.status}
                        onChange={(e) =>
                          setEditForm({ ...editForm, status: e.target.value as StudentStatus })
                        }
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      >
                        <option value="active">Active</option>
                        <option value="retained">Retained</option>
                        <option value="transferred">Transferred</option>
                        <option value="inactive">Inactive</option>
                        <option value="graduated">Graduated</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Parent Phone
                      </label>
                      <input
                        type="text"
                        required
                        value={editForm.parentPhone}
                        onChange={(e) => setEditForm({ ...editForm, parentPhone: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Parent Email
                      </label>
                      <input
                        type="email"
                        required
                        value={editForm.parentEmail}
                        onChange={(e) => setEditForm({ ...editForm, parentEmail: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Blood Group
                      </label>
                      <input
                        type="text"
                        value={editForm.bloodGroup}
                        onChange={(e) => setEditForm({ ...editForm, bloodGroup: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Residential Address
                    </label>
                    <input
                      type="text"
                      value={editForm.address}
                      onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-5 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
                  >
                    Save Profile Changes
                  </button>
                </form>
              ) : (
                <>
                  {profileTab === 'personal' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-slate-700">
                      <div>
                        <p className="text-slate-500">Full Name</p>
                        <p className="font-semibold text-slate-900 mt-0.5">{selected.fullName}</p>
                      </div>
                      <div>
                        <p className="text-slate-500">Date of Birth &amp; Gender</p>
                        <p className="font-semibold text-slate-900 mt-0.5">
                          {selected.dob} · {selected.gender}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Nationality &amp; Blood Group</p>
                        <p className="font-semibold text-slate-900 mt-0.5">
                          {selected.nationality || 'Indian'} · {selected.bloodGroup || 'Not recorded'}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Address</p>
                        <p className="font-semibold text-slate-900 mt-0.5">
                          {selected.address || 'On file'}{' '}
                          {selected.city ? `(${selected.city}, ${selected.state || ''})` : ''}
                        </p>
                      </div>
                    </div>
                  )}

                  {profileTab === 'guardian' && (
                    <div className="space-y-3 text-xs text-slate-700">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <p className="text-slate-500">Father&apos;s Name</p>
                          <p className="font-semibold text-slate-900">{selected.fatherName}</p>
                        </div>
                        <div>
                          <p className="text-slate-500">Mother&apos;s Name</p>
                          <p className="font-semibold text-slate-900">{selected.motherName}</p>
                        </div>
                        <div>
                          <p className="text-slate-500">Primary Phone</p>
                          <p className="font-semibold text-slate-900">{selected.parentPhone}</p>
                        </div>
                        <div>
                          <p className="text-slate-500">Parent Email</p>
                          <p className="font-semibold text-slate-900">{selected.parentEmail}</p>
                        </div>
                      </div>
                      {selectedParent && (
                        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                          <p className="font-semibold text-slate-900">
                            Linked Parent Record: {selectedParent.parentCode} (
                            {selectedParent.fullName})
                          </p>
                          <p className="text-slate-600 mt-0.5">
                            Contact Verified: {selectedParent.contactVerified ? 'Yes' : 'Pending'} ·{' '}
                            Total Linked Children: {selectedParent.linkedStudentDocIds.length}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {profileTab === 'academic' && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200">
                        <div>
                          <p className="text-slate-500">Admission Date</p>
                          <p className="font-mono font-semibold">{selected.admissionDate}</p>
                        </div>
                        <div>
                          <p className="text-slate-500">Current Session</p>
                          <p className="font-semibold">{selected.academicSession}</p>
                        </div>
                        <div>
                          <p className="text-slate-500">Class</p>
                          <p className="font-semibold">{selected.className}</p>
                        </div>
                        <div>
                          <p className="text-slate-500">Section</p>
                          <p className="font-semibold">{selected.sectionName}</p>
                        </div>
                      </div>

                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                          Session Enrollment History ({selectedEnrollments.length})
                        </p>
                        {selectedEnrollments.length === 0 ? (
                          <p className="text-xs text-slate-500">No historical enrollments logged.</p>
                        ) : (
                          <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                            {selectedEnrollments.map((enr) => (
                              <div
                                key={enr.id}
                                className="px-3.5 py-2.5 text-xs flex items-center justify-between"
                              >
                                <span>
                                  <span className="font-semibold">{enr.academicSession}</span> ·{' '}
                                  {enr.className} - Section {enr.sectionName}
                                </span>
                                <span className="font-mono capitalize text-[#162C4E]">
                                  {enr.enrollmentStatus} ({enr.enrolledAt})
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {profileTab === 'documents' && (
                    <div className="space-y-4">
                      {!canAccessProtectedFiles ? (
                        <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-4">
                          Protected student verification documents are restricted to authorized
                          School Administration, Admissions, and Data Entry personnel.
                        </p>
                      ) : (
                        <>
                          {canEditStudents && (
                            <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50 space-y-2.5">
                              <p className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                                <FilePlus2 className="w-3.5 h-3.5" />
                                <span>Upload Protected Student Document</span>
                              </p>
                              <div className="flex flex-wrap gap-2">
                                <select
                                  value={docType}
                                  onChange={(e) => setDocType(e.target.value as ProtectedDocType)}
                                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                                >
                                  <option value="student_photo">Student Photo</option>
                                  <option value="birth_certificate">Birth Certificate</option>
                                  <option value="transfer_certificate">Transfer Certificate</option>
                                  <option value="marksheet">Previous Marksheet</option>
                                  <option value="address_proof">Address Proof</option>
                                  <option value="other">Other Record</option>
                                </select>
                                <input
                                  type="text"
                                  value={docLabel}
                                  onChange={(e) => setDocLabel(e.target.value)}
                                  placeholder="Document title (optional)"
                                  className="flex-1 min-w-[140px] px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                                />
                                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#162C4E] text-white rounded">
                                  <Upload className="w-3.5 h-3.5" />
                                  <span>{docUploading ? 'Uploading...' : 'Select File'}</span>
                                  <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp,application/pdf"
                                    disabled={docUploading}
                                    className="hidden"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0] || null;
                                      void handleUploadDocForStudent(f);
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                              </div>
                            </div>
                          )}

                          {selectedDocs.length === 0 ? (
                            <p className="text-xs text-slate-500">
                              No protected documents attached to this student yet.
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {selectedDocs.map((d) => (
                                <div
                                  key={d.id}
                                  className="border border-slate-200 rounded-lg p-3 flex items-center justify-between gap-3"
                                >
                                  <div>
                                    <p className="text-xs font-semibold text-slate-900">
                                      {d.docLabel}
                                    </p>
                                    <p className="text-[11px] font-mono text-slate-500">
                                      {d.fileName} · {(d.sizeBytes / 1024).toFixed(0)} KB
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <ProtectedDocumentButton
                                      secureUrl={d.secureUrl}
                                      fileName={d.fileName}
                                      mimeType={d.mimeType}
                                    />
                                    {isSchoolAdmin && (
                                      <button
                                        type="button"
                                        onClick={() => void deleteStudentDocument(d).then(onReload)}
                                        className="p-1.5 text-red-600 hover:bg-red-50 rounded border border-slate-200"
                                        title="Delete Protected Document"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {profileTab === 'activity' && (
                    <div className="space-y-2">
                      {selectedActivities.length === 0 ? (
                        <p className="text-xs text-slate-500">No activity logs recorded yet.</p>
                      ) : (
                        selectedActivities.map((act) => (
                          <div
                            key={act.id}
                            className="border border-slate-200 rounded-lg p-3 text-xs flex justify-between gap-3"
                          >
                            <div>
                              <span className="font-mono text-[11px] uppercase text-[#9A6B2F] font-semibold">
                                {act.activityType.replace('_', ' ')}
                              </span>
                              <p className="text-slate-800 mt-0.5">{act.description}</p>
                            </div>
                            <span className="text-[11px] text-slate-400 shrink-0">
                              {act.performedByEmail}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {profileTab === 'attendance' && canViewAttendanceTab && (() => {
                    const stuAtt = attendanceRecords.filter((r) => r.studentDocId === selected.id);
                    const stuMonthAtt = stuAtt.filter((r) => !attMonthFilter || r.attendanceDate.startsWith(attMonthFilter));
                    const totalDays = stuAtt.length;
                    const presentDays = stuAtt.filter((r) => r.status === 'present').length;
                    const absentDays = stuAtt.filter((r) => r.status === 'absent').length;
                    const lateDays = stuAtt.filter((r) => r.status === 'late').length;
                    const leaveDays = stuAtt.filter((r) => r.status === 'on_leave').length;
                    const halfDays = stuAtt.filter((r) => r.status === 'half_day').length;
                    const eff = presentDays + lateDays + halfDays * 0.5;
                    const pct = totalDays > 0 ? ((eff / totalDays) * 100).toFixed(1) : '0.0';
                    const stuCorrs = attendanceCorrections.filter((c) => c.studentDocId === selected.id);

                    return (
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                            <p className="text-slate-500">Marked Days</p>
                            <p className="font-mono text-lg font-semibold tabular-nums">{totalDays}</p>
                          </div>
                          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                            <p className="text-emerald-700">Present</p>
                            <p className="font-mono text-lg font-semibold tabular-nums">{presentDays}</p>
                          </div>
                          <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                            <p className="text-red-700">Absent</p>
                            <p className="font-mono text-lg font-semibold tabular-nums">{absentDays}</p>
                          </div>
                          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                            <p className="text-amber-700">Late / Leave</p>
                            <p className="font-mono text-lg font-semibold tabular-nums">{lateDays + leaveDays}</p>
                          </div>
                          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                            <p className="text-slate-500">Rate</p>
                            <p className="font-mono text-lg font-semibold tabular-nums">{pct}%</p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-slate-800">
                            Monthly Calendar &amp; Daily Attendance Log
                          </p>
                          <input
                            type="month"
                            value={attMonthFilter}
                            onChange={(e) => setAttMonthFilter(e.target.value)}
                            className="px-2.5 py-1 text-xs border border-slate-300 rounded-lg"
                          />
                        </div>

                        {stuMonthAtt.length === 0 ? (
                          <p className="text-xs text-slate-500">
                            No attendance records logged for this student in {attMonthFilter || 'selected period'}.
                          </p>
                        ) : (
                          <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg text-xs max-h-64 overflow-y-auto">
                            {stuMonthAtt.map((rec) => (
                              <div key={rec.id} className="px-3.5 py-2 flex items-center justify-between gap-2">
                                <div>
                                  <span className="font-mono font-semibold text-slate-900">{rec.attendanceDate}</span>
                                  <span className="text-slate-500 ml-2">({rec.academicSession})</span>
                                  {rec.remarks && <p className="text-[11px] text-slate-500">{rec.remarks}</p>}
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="uppercase font-mono text-[11px] font-semibold text-slate-800">
                                    {rec.status.replace('_', ' ')}
                                  </span>
                                  {canCorrectAttendance && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setAttCorrRecord(rec);
                                        setAttCorrStatus(rec.status);
                                        setAttCorrReason('');
                                      }}
                                      className="px-2 py-0.5 text-[11px] border border-slate-300 rounded hover:bg-slate-100"
                                    >
                                      Correct
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {stuCorrs.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-xs font-semibold text-slate-700">
                              Correction Audit Trail ({stuCorrs.length})
                            </p>
                            {stuCorrs.map((c) => (
                              <div key={c.id} className="border border-slate-200 rounded-lg p-2.5 text-[11px] bg-slate-50">
                                <span className="font-mono font-semibold">{c.attendanceDate}</span>:{' '}
                                {c.previousStatus} &rarr; {c.newStatus} · {c.reason} ({c.correctedByEmail})
                              </div>
                            ))}
                          </div>
                        )}

                        {attCorrRecord && canCorrectAttendance && (
                          <div className="border border-slate-300 rounded-lg p-3.5 bg-slate-50 space-y-2.5">
                            <p className="text-xs font-semibold text-slate-900">
                              Correct Attendance ({attCorrRecord.attendanceDate})
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <select
                                value={attCorrStatus}
                                onChange={(e) => setAttCorrStatus(e.target.value as AttendanceStatus)}
                                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                              >
                                <option value="present">Present</option>
                                <option value="absent">Absent</option>
                                <option value="late">Late</option>
                                <option value="half_day">Half Day</option>
                                <option value="on_leave">On Leave</option>
                              </select>
                              <input
                                type="text"
                                value={attCorrReason}
                                onChange={(e) => setAttCorrReason(e.target.value)}
                                placeholder="Mandatory audit reason..."
                                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                              />
                              <button
                                type="button"
                                disabled={attCorrBusy || !attCorrReason.trim()}
                                onClick={async () => {
                                  setAttCorrBusy(true);
                                  try {
                                    await correctAttendanceRecord({
                                      record: attCorrRecord,
                                      newStatus: attCorrStatus,
                                      newRemarks: attCorrRecord.remarks || '',
                                      reason: attCorrReason,
                                      settings: attendanceSettings,
                                    });
                                    setAttCorrRecord(null);
                                    setProfileMsg('Attendance record corrected and logged.');
                                    await onReload();
                                  } finally {
                                    setAttCorrBusy(false);
                                  }
                                }}
                                className="px-3 py-1.5 text-xs font-semibold bg-[#162C4E] text-white rounded disabled:opacity-50"
                              >
                                {attCorrBusy ? 'Saving...' : 'Save'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setAttCorrRecord(null)}
                                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {profileTab === 'fees' && canViewFeesTab && (() => {
                    const stuAssigns = feeAssignments.filter((a) => a.studentDocId === selected.id);
                    const stuInsts = feeInstallments.filter((i) => i.studentDocId === selected.id);
                    const stuPays = feePayments.filter((p) => p.studentDocId === selected.id);
                    const stuRcpts = feeReceipts.filter((r) => r.studentDocId === selected.id);
                    const stuConcs = studentConcessions.filter((c) => c.studentDocId === selected.id);

                    const totalFee = sumPaise(stuAssigns.map((a) => a.netPayablePaise));
                    const totalPaid = sumPaise(stuAssigns.map((a) => a.paidPaise));
                    const totalBal = sumPaise(stuAssigns.map((a) => a.outstandingPaise));
                    const totalDisc = sumPaise(stuAssigns.map((a) => a.discountPaise));

                    return (
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                            <p className="text-slate-500">Net Payable</p>
                            <p className="font-mono text-base font-semibold tabular-nums">{formatPaise(totalFee)}</p>
                          </div>
                          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                            <p className="text-emerald-700">Paid</p>
                            <p className="font-mono text-base font-semibold tabular-nums">{formatPaise(totalPaid)}</p>
                          </div>
                          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                            <p className="text-amber-800">Outstanding</p>
                            <p className="font-mono text-base font-semibold tabular-nums">{formatPaise(totalBal)}</p>
                          </div>
                          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                            <p className="text-slate-500">Concessions</p>
                            <p className="font-mono text-base font-semibold tabular-nums">{formatPaise(totalDisc)}</p>
                          </div>
                        </div>

                        {onOpenFeeCollection && totalBal > 0 && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => onOpenFeeCollection(selected.id)}
                              className="px-4 py-1.5 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
                            >
                              Collect Fee for {selected.fullName}
                            </button>
                          </div>
                        )}

                        <div>
                          <p className="text-xs font-semibold text-slate-800 mb-1.5">
                            Assigned Fee Schedules &amp; Installments ({stuInsts.length})
                          </p>
                          {stuInsts.length === 0 ? (
                            <p className="text-xs text-slate-500">No fee structures assigned to this student yet.</p>
                          ) : (
                            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg text-xs max-h-52 overflow-y-auto">
                              {stuInsts.map((inst) => (
                                <div key={inst.id} className="px-3 py-2 flex items-center justify-between gap-2">
                                  <div>
                                    <p className="font-semibold text-slate-900">
                                      {inst.installmentName} · {inst.categoryName}
                                    </p>
                                    <p className="text-[11px] text-slate-500">
                                      Due {inst.dueDate} · Late fee {formatPaise(inst.lateFeePaise)}
                                    </p>
                                  </div>
                                  <div className="text-right font-mono tabular-nums">
                                    <p className="font-semibold text-slate-900">
                                      Bal: {formatPaise(inst.balancePaise)}
                                    </p>
                                    <p className="text-[11px] uppercase text-slate-500">{inst.status.replace('_', ' ')}</p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <p className="text-xs font-semibold text-slate-800 mb-1.5">
                              Receipts &amp; Payments ({stuPays.length})
                            </p>
                            {stuRcpts.length === 0 ? (
                              <p className="text-xs text-slate-500">No payments recorded yet.</p>
                            ) : (
                              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg text-xs">
                                {stuRcpts.map((rc) => (
                                  <div key={rc.id} className="px-3 py-2 flex items-center justify-between">
                                    <div>
                                      <p className="font-mono font-semibold text-slate-900">{rc.receiptNumber}</p>
                                      <p className="text-[11px] text-slate-500">
                                        {rc.paymentDate} · {rc.paymentMethod.replace('_', ' ')}
                                      </p>
                                    </div>
                                    <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                                      {formatPaise(rc.amountPaise)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          <div>
                            <p className="text-xs font-semibold text-slate-800 mb-1.5">
                              Applied Concessions ({stuConcs.length})
                            </p>
                            {stuConcs.length === 0 ? (
                              <p className="text-xs text-slate-500">No discounts or scholarships granted.</p>
                            ) : (
                              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg text-xs">
                                {stuConcs.map((c) => (
                                  <div key={c.id} className="px-3 py-2 flex items-center justify-between">
                                    <div>
                                      <p className="font-semibold text-slate-900">{c.discountName}</p>
                                      <p className="text-[11px] text-slate-500 capitalize">
                                        {c.status.replace('_', ' ')}
                                      </p>
                                    </div>
                                    <span className="font-mono font-semibold text-slate-800 tabular-nums">
                                      {formatPaise(c.amountPaise)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </>
              )}
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Select a student from the directory to inspect their personal, guardian, academic,
              document, activity, attendance, and fee profile.
            </div>
          )}
        </div>
      </div>

      {/* Manual Student Registration Modal */}
      {regOpen && canEditStudents && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white max-w-2xl w-full rounded-xl p-6 max-h-[90vh] overflow-y-auto space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-xl font-semibold text-slate-900">
                Register New Student
              </h3>
              <button
                type="button"
                onClick={() => setRegOpen(false)}
                className="p-1.5 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {regError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 p-3 rounded-lg">
                {regError}
              </p>
            )}
            <form onSubmit={handleManualRegister} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Student Full Name *"
                  value={regForm.fullName}
                  onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="date"
                  required
                  value={regForm.dob}
                  onChange={(e) => setRegForm({ ...regForm, dob: e.target.value })}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <select
                  value={regForm.gender}
                  onChange={(e) =>
                    setRegForm({
                      ...regForm,
                      gender: e.target.value as 'Female' | 'Male' | 'Other',
                    })
                  }
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
                <input
                  type="date"
                  required
                  value={regForm.admissionDate}
                  onChange={(e) => setRegForm({ ...regForm, admissionDate: e.target.value })}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <select
                  value={regForm.academicSession}
                  onChange={(e) => setRegForm({ ...regForm, academicSession: e.target.value })}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  {sessions.map((s) => (
                    <option key={s.id} value={s.label}>
                      Session {s.label}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={regForm.className}
                    onChange={(e) => setRegForm({ ...regForm, className: e.target.value })}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  >
                    {schoolClasses.map((c) => (
                      <option key={c.id} value={c.className}>
                        {c.className}
                      </option>
                    ))}
                  </select>
                  <select
                    value={regForm.sectionName}
                    onChange={(e) => setRegForm({ ...regForm, sectionName: e.target.value })}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  >
                    {['A', 'B', 'C', 'D'].map((sec) => (
                      <option key={sec} value={sec}>
                        Sec {sec}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  required
                  placeholder="Father Name *"
                  value={regForm.fatherName}
                  onChange={(e) => setRegForm({ ...regForm, fatherName: e.target.value })}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  placeholder="Mother Name *"
                  value={regForm.motherName}
                  onChange={(e) => setRegForm({ ...regForm, motherName: e.target.value })}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="tel"
                  required
                  placeholder="Parent Contact Number *"
                  value={regForm.parentPhone}
                  onChange={(e) => setRegForm({ ...regForm, parentPhone: e.target.value })}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="email"
                  required
                  placeholder="Parent Email *"
                  value={regForm.parentEmail}
                  onChange={(e) => setRegForm({ ...regForm, parentEmail: e.target.value })}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <input
                type="text"
                placeholder="Residential Address"
                value={regForm.address}
                onChange={(e) => setRegForm({ ...regForm, address: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="cursor-pointer inline-flex items-center gap-2 px-3 py-1.5 text-xs border border-slate-300 rounded-lg">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{regPhoto ? `Photo: ${regPhoto.fileName}` : 'Upload Student Photo (Optional)'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      try {
                        const up = await uploadPrivateDocument(f, 'student');
                        setRegPhoto(up);
                      } catch (err) {
                        setRegError(err instanceof Error ? err.message : 'Photo upload failed.');
                      }
                    }}
                  />
                </label>
                <button
                  type="submit"
                  disabled={regBusy}
                  className="px-5 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-50"
                >
                  {regBusy ? 'Registering...' : 'Register Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function ClassesSectionsModule({
  schoolClasses,
  schoolSections,
  students,
  staffInvites,
  isSchoolAdmin,
  onReload,
}: {
  schoolClasses: SchoolClass[];
  schoolSections: SchoolSection[];
  students: StudentRecord[];
  staffInvites: StaffInvite[];
  isSchoolAdmin: boolean;
  onReload: () => Promise<void>;
}) {
  const [selectedClassId, setSelectedClassId] = useState<string>(schoolClasses[0]?.id || '');
  const [newClassName, setNewClassName] = useState('');
  const [newProgramName, setNewProgramName] = useState('Primary');
  const [newSecName, setNewSecName] = useState('');
  const [newSecRoom, setNewSecRoom] = useState('');
  const [newSecCap, setNewSecCap] = useState(30);
  const [newSecTeacher, setNewSecTeacher] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedClass = useMemo(
    () => schoolClasses.find((c) => c.id === selectedClassId) || schoolClasses[0] || null,
    [schoolClasses, selectedClassId],
  );

  const sectionsForSelected = useMemo(
    () => schoolSections.filter((s) => s.classId === selectedClass?.id),
    [schoolSections, selectedClass],
  );

  const classStudents = useMemo(
    () => students.filter((s) => s.className === selectedClass?.className && s.status === 'active'),
    [students, selectedClass],
  );

  const teachers = staffInvites.filter((s) => s.active && (s.role === 'teacher' || s.role === 'school_admin'));

  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!newClassName.trim()) return;
    await saveSchoolClass({
      id: makeSafeId('sc'),
      schoolId: DEFAULT_SCHOOL_ID,
      className: newClassName.trim(),
      programName: newProgramName,
      displayOrder: schoolClasses.length + 1,
      status: 'active',
    });
    setNewClassName('');
    await onReload();
  };

  const handleAddSection = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!selectedClass || !newSecName.trim()) return;
    const tObj = teachers.find((t) => t.email === newSecTeacher);
    await saveSchoolSection({
      id: makeSafeId('sec'),
      schoolId: DEFAULT_SCHOOL_ID,
      classId: selectedClass.id,
      className: selectedClass.className,
      sectionName: newSecName.trim(),
      roomNumber: newSecRoom.trim(),
      capacity: newSecCap,
      classTeacherEmail: tObj?.email || '',
      classTeacherName: tObj?.name || '',
      status: 'active',
    });
    setNewSecName('');
    setNewSecRoom('');
    await onReload();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">
          Classes, Sections &amp; Rosters
        </h2>
        <p className="text-sm text-slate-600">
          Configure school classes, sections, room capacities, class teachers, and inspect active class rosters.
        </p>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-900 text-xs p-3.5 rounded-lg flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-4">
          {isSchoolAdmin && (
            <form onSubmit={handleAddClass} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Add New Class
              </p>
              <input
                type="text"
                required
                placeholder="Class Name (e.g. Grade VI)"
                value={newClassName}
                onChange={(e) => setNewClassName(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <div className="flex gap-2">
                <select
                  value={newProgramName}
                  onChange={(e) => setNewProgramName(e.target.value)}
                  className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Pre-Primary">Pre-Primary</option>
                  <option value="Primary">Primary</option>
                  <option value="Middle School">Middle School</option>
                  <option value="Secondary">Secondary</option>
                  <option value="Senior Secondary">Senior Secondary</option>
                </select>
                <button
                  type="submit"
                  className="px-3.5 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
                >
                  Add
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
            {schoolClasses.map((cls) => {
              const stuCount = students.filter(
                (s) => s.className === cls.className && s.status === 'active',
              ).length;
              return (
                <div
                  key={cls.id}
                  onClick={() => setSelectedClassId(cls.id)}
                  className={`p-3.5 cursor-pointer flex items-center justify-between gap-2 hover:bg-slate-50 ${
                    selectedClass?.id === cls.id ? 'bg-slate-50 border-l-4 border-l-[#162C4E]' : ''
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{cls.className}</p>
                    <p className="text-[11px] text-slate-500">
                      {cls.programName} · <span className="tabular-nums">{stuCount} students</span>
                    </p>
                  </div>
                  {isSchoolAdmin && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setErrorMsg(null);
                        void saveSchoolClass(cls).catch(() => {});
                        import('../../services/phase2Service').then(({ deleteSchoolClassSafely }) =>
                          deleteSchoolClassSafely(cls)
                            .then(onReload)
                            .catch((err) =>
                              setErrorMsg(err instanceof Error ? err.message : 'Delete blocked.'),
                            ),
                        );
                      }}
                      className="p-1 text-slate-400 hover:text-red-600"
                      title="Delete Class"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-8 space-y-6">
          {selectedClass && (
            <>
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-display text-xl font-semibold text-slate-900">
                      {selectedClass.className} — Sections ({sectionsForSelected.length})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Division: {selectedClass.programName} · Total Active Students:{' '}
                      {classStudents.length}
                    </p>
                  </div>
                </div>

                {isSchoolAdmin && (
                  <form
                    onSubmit={handleAddSection}
                    className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 bg-slate-50 p-3.5 rounded-lg border border-slate-200"
                  >
                    <input
                      type="text"
                      required
                      placeholder="Section (A, B...)"
                      value={newSecName}
                      onChange={(e) => setNewSecName(e.target.value)}
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                    <input
                      type="text"
                      placeholder="Room #"
                      value={newSecRoom}
                      onChange={(e) => setNewSecRoom(e.target.value)}
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={newSecCap}
                      onChange={(e) => setNewSecCap(Number(e.target.value))}
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                    <select
                      value={newSecTeacher}
                      onChange={(e) => setNewSecTeacher(e.target.value)}
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    >
                      <option value="">Class Teacher (Opt)</option>
                      {teachers.map((t) => (
                        <option key={t.email} value={t.email}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#162C4E] text-white rounded"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Section</span>
                    </button>
                  </form>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {sectionsForSelected.map((sec) => {
                    const count = classStudents.filter(
                      (s) => s.sectionName === sec.sectionName,
                    ).length;
                    return (
                      <div
                        key={sec.id}
                        className="border border-slate-200 rounded-lg p-4 flex items-start justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            Section {sec.sectionName}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Enrolled: <span className="font-mono">{count}/{sec.capacity}</span>
                            {sec.roomNumber ? ` · ${sec.roomNumber}` : ''}
                          </p>
                          {sec.classTeacherName && (
                            <p className="text-xs text-[#162C4E] mt-1">
                              Teacher: {sec.classTeacherName}
                            </p>
                          )}
                        </div>
                        {isSchoolAdmin && (
                          <button
                            type="button"
                            onClick={() => {
                              setErrorMsg(null);
                              import('../../services/phase2Service').then(
                                ({ deleteSchoolSectionSafely }) =>
                                  deleteSchoolSectionSafely(sec)
                                    .then(onReload)
                                    .catch((err) =>
                                      setErrorMsg(
                                        err instanceof Error ? err.message : 'Delete blocked.',
                                      ),
                                    ),
                              );
                            }}
                            className="text-xs text-red-600 hover:underline"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Class Roster with Section Reassignment */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h3 className="font-semibold text-slate-900">
                  Class Roster ({classStudents.length})
                </h3>
                {classStudents.length === 0 ? (
                  <p className="text-xs text-slate-500">No active students enrolled in this class.</p>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {classStudents.map((stu) => (
                      <div key={stu.id} className="py-2.5 flex items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-semibold text-slate-900">{stu.fullName}</p>
                          <p className="font-mono text-xs text-slate-500">
                            {stu.studentId} · Section {stu.sectionName}
                          </p>
                        </div>
                        {isSchoolAdmin && sectionsForSelected.length > 0 && (
                          <select
                            value={stu.sectionName}
                            onChange={async (e) => {
                              const nextSecName = e.target.value;
                              const nextSecObj = sectionsForSelected.find(
                                (x) => x.sectionName === nextSecName,
                              );
                              await updateStudentProfile(stu, {
                                fullName: stu.fullName,
                                dob: stu.dob,
                                gender: stu.gender,
                                fatherName: stu.fatherName,
                                motherName: stu.motherName,
                                parentPhone: stu.parentPhone,
                                parentEmail: stu.parentEmail,
                                classId: stu.classId,
                                className: stu.className,
                                sectionId: nextSecObj?.id,
                                sectionName: nextSecName,
                                academicSessionId: stu.academicSessionId,
                                academicSession: stu.academicSession,
                                status: stu.status,
                              });
                              await onReload();
                            }}
                            className="px-2.5 py-1 text-xs border border-slate-300 rounded bg-white"
                          >
                            {sectionsForSelected.map((sec) => (
                              <option key={sec.id} value={sec.sectionName}>
                                Section {sec.sectionName}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function AcademicSessionsModule({
  sessions,
  onReload,
}: {
  sessions: AcademicSession[];
  onReload: () => Promise<void>;
}) {
  const [label, setLabel] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [status, setStatus] = useState<AcademicSession['status']>('upcoming');
  const [isCurrent, setIsCurrent] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || !startDate || !endDate) return;
    await saveAcademicSession(
      {
        id: `session-${label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        schoolId: DEFAULT_SCHOOL_ID,
        label: label.trim(),
        startDate,
        endDate,
        isCurrent,
        status,
      },
      sessions,
    );
    setLabel('');
    setStartDate('');
    setEndDate('');
    setIsCurrent(false);
    await onReload();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">Academic Sessions</h2>
        <p className="text-sm text-slate-600">
          Manage annual academic sessions (e.g. 2026-2027, 2027-2028) for admissions, enrollments, and promotions.
        </p>
      </div>

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h3 className="font-semibold text-slate-900 text-sm">Add Academic Session</h3>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            required
            placeholder="Label (e.g. 2029-2030)"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
          <input
            type="date"
            required
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
          <input
            type="date"
            required
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as AcademicSession['status'])}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="active">Active</option>
            <option value="upcoming">Upcoming</option>
            <option value="completed">Completed</option>
          </select>
        </div>
        <div className="flex items-center justify-between">
          <label className="text-xs flex items-center gap-2">
            <input
              type="checkbox"
              checked={isCurrent}
              onChange={(e) => setIsCurrent(e.target.checked)}
            />
            <span>Mark as Current Active School Session</span>
          </label>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
          >
            Save Session
          </button>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        {sessions.map((s) => (
          <div key={s.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Session {s.label}{' '}
                {s.isCurrent && (
                  <span className="ml-2 text-xs font-mono text-emerald-700 font-semibold">
                    (Current Active)
                  </span>
                )}
              </p>
              <p className="text-xs text-slate-500 font-mono">
                {s.startDate} to {s.endDate} · Status: {s.status}
              </p>
            </div>
            {!s.isCurrent && (
              <button
                type="button"
                onClick={() =>
                  void saveAcademicSession(
                    { ...s, isCurrent: true, status: 'active' },
                    sessions,
                  ).then(onReload)
                }
                className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Set Current
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function StudentPromotionsModule({
  students,
  sessions,
  schoolClasses,
  schoolSections,
  promotionLogs,
  onReload,
}: {
  students: StudentRecord[];
  sessions: AcademicSession[];
  schoolClasses: SchoolClass[];
  schoolSections: SchoolSection[];
  promotionLogs: StudentPromotion[];
  onReload: () => Promise<void>;
}) {
  const [fromSession, setFromSession] = useState(
    sessions.find((s) => s.isCurrent)?.label || sessions[0]?.label || '2026-2027',
  );
  const [fromClass, setFromClass] = useState(schoolClasses[0]?.className || 'Grade I');

  const [targetSessionLabel, setTargetSessionLabel] = useState(
    sessions.find((s) => !s.isCurrent)?.label || sessions[0]?.label || '2027-2028',
  );
  const [targetClassName, setTargetClassName] = useState(
    schoolClasses[1]?.className || schoolClasses[0]?.className || 'Grade II',
  );
  const [targetSectionName, setTargetSectionName] = useState('A');

  const [actionsMap, setActionsMap] = useState<
    Record<string, 'promote' | 'retain' | 'transfer' | 'inactive'>
  >({});
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const eligibleStudents = useMemo(
    () =>
      students.filter(
        (s) =>
          s.academicSession === fromSession &&
          s.className === fromClass &&
          (s.status === 'active' || s.status === 'retained'),
      ),
    [students, fromSession, fromClass],
  );

  const selectedItems = eligibleStudents
    .filter((s) => selectedIds[s.id] !== false)
    .map((s) => ({
      student: s,
      action: actionsMap[s.id] || ('promote' as const),
    }));

  const targetSections = useMemo(
    () => schoolSections.filter((sec) => sec.className === targetClassName),
    [schoolSections, targetClassName],
  );

  const handleExecute = async () => {
    setErrorMsg(null);
    setResultMsg(null);
    const targetSessionObj = sessions.find((s) => s.label === targetSessionLabel);
    const targetClassObj = schoolClasses.find((c) => c.className === targetClassName);
    const targetSectionObj = targetSections.find((sec) => sec.sectionName === targetSectionName);
    if (!targetSessionObj) {
      setErrorMsg('Please select a valid target academic session.');
      return;
    }

    setExecuting(true);
    try {
      const count = await executeBulkStudentPromotion({
        items: selectedItems,
        fromSession,
        targetSession: targetSessionObj,
        targetClass: targetClassObj,
        targetSection: targetSectionObj,
      });
      setConfirmOpen(false);
      setResultMsg(
        `Successfully processed ${count} student promotion/retention/status updates while preserving historical session enrollments.`,
      );
      await onReload();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Promotion execution failed.');
    } finally {
      setExecuting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">
          Student Promotion System
        </h2>
        <p className="text-sm text-slate-600">
          Promote, retain, transfer, or mark students inactive between academic sessions while
          preserving complete historical enrollment records.
        </p>
      </div>

      {resultMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-950 p-4 rounded-xl text-sm flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
          <span>{resultMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-900 p-4 rounded-xl text-sm">
          {errorMsg}
        </div>
      )}

      {/* Step 1 & Step 3 Configuration */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 grid grid-cols-1 md:grid-cols-5 gap-4">
        <div>
          <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
            1. Source Session
          </label>
          <select
            value={fromSession}
            onChange={(e) => setFromSession(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.label}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
            2. Source Class
          </label>
          <select
            value={fromClass}
            onChange={(e) => setFromClass(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            {schoolClasses.map((c) => (
              <option key={c.id} value={c.className}>
                {c.className}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
            3. Target Session
          </label>
          <select
            value={targetSessionLabel}
            onChange={(e) => setTargetSessionLabel(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.label}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
            4. Promote To Class
          </label>
          <select
            value={targetClassName}
            onChange={(e) => setTargetClassName(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            {schoolClasses.map((c) => (
              <option key={c.id} value={c.className}>
                {c.className}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
            5. Target Section
          </label>
          <select
            value={targetSectionName}
            onChange={(e) => setTargetSectionName(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            {targetSections.length > 0 ? (
              targetSections.map((sec) => (
                <option key={sec.id} value={sec.sectionName}>
                  Section {sec.sectionName}
                </option>
              ))
            ) : (
              <>
                <option value="A">Section A</option>
                <option value="B">Section B</option>
              </>
            )}
          </select>
        </div>
      </div>

      {/* Eligible Students List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <p className="text-sm font-semibold text-slate-900">
            Eligible Students in {fromClass} ({fromSession}): {eligibleStudents.length}
          </p>
          <button
            type="button"
            disabled={selectedItems.length === 0}
            onClick={() => setConfirmOpen(true)}
            className="px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-40"
          >
            Review &amp; Execute ({selectedItems.length})
          </button>
        </div>

        {eligibleStudents.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            No active students found in {fromClass} for session {fromSession}.
          </p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-5 py-3 font-semibold">Include</th>
                <th className="px-5 py-3 font-semibold">Student ID</th>
                <th className="px-5 py-3 font-semibold">Student Name</th>
                <th className="px-5 py-3 font-semibold">Current Section</th>
                <th className="px-5 py-3 font-semibold">Promotion Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {eligibleStudents.map((stu) => {
                const checked = selectedIds[stu.id] !== false;
                const action = actionsMap[stu.id] || 'promote';
                return (
                  <tr key={stu.id}>
                    <td className="px-5 py-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setSelectedIds((prev) => ({ ...prev, [stu.id]: e.target.checked }))
                        }
                      />
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-600">{stu.studentId}</td>
                    <td className="px-5 py-3 font-semibold text-slate-900">{stu.fullName}</td>
                    <td className="px-5 py-3 text-xs text-slate-600">Section {stu.sectionName}</td>
                    <td className="px-5 py-3">
                      <select
                        value={action}
                        onChange={(e) =>
                          setActionsMap((prev) => ({
                            ...prev,
                            [stu.id]: e.target.value as 'promote' | 'retain' | 'transfer' | 'inactive',
                          }))
                        }
                        className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                      >
                        <option value="promote">Promote to {targetClassName}</option>
                        <option value="retain">Retain in {fromClass}</option>
                        <option value="transfer">Mark Transferred</option>
                        <option value="inactive">Mark Inactive</option>
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Recent Promotions Log */}
      {promotionLogs.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <h3 className="font-semibold text-slate-900 text-sm">
            Recent Promotion &amp; Session Transition History ({promotionLogs.length})
          </h3>
          <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
            {promotionLogs.slice(0, 15).map((p) => (
              <div key={p.id} className="py-2 text-xs flex items-center justify-between gap-4">
                <span>
                  <span className="font-semibold text-slate-900">{p.studentName}</span> (
                  <span className="font-mono">{p.studentId}</span>) · {p.fromClassName} (
                  {p.fromSession}) &rarr; {p.toClassName} ({p.toSession})
                </span>
                <span className="font-mono uppercase text-[#162C4E] font-semibold">{p.action}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white max-w-md w-full rounded-xl p-6 space-y-4 shadow-2xl">
            <h3 className="font-display text-xl font-semibold text-slate-900">
              Confirm Promotion Execution
            </h3>
            <div className="text-xs text-slate-700 space-y-1.5 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
              <p>
                Total Students Selected:{' '}
                <span className="font-semibold">{selectedItems.length}</span>
              </p>
              <p>
                Promote: {selectedItems.filter((i) => i.action === 'promote').length} &rarr;{' '}
                {targetClassName} ({targetSessionLabel})
              </p>
              <p>Retain: {selectedItems.filter((i) => i.action === 'retain').length}</p>
              <p>
                Transfer / Inactive:{' '}
                {selectedItems.filter((i) => i.action === 'transfer' || i.action === 'inactive').length}
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 text-xs border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={executing}
                onClick={() => void handleExecute()}
                className="px-5 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
              >
                {executing ? 'Processing...' : 'Confirm & Execute'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
