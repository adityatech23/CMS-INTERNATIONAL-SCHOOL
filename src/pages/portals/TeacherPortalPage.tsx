import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  Bell,
  BookOpen,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  FileText,
  KeyRound,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Search,
  Send,
  Settings,
  Trash2,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';
import { buildDefaultNotificationPreference, DEFAULT_ATTENDANCE_SETTINGS } from '../../data/defaultSchoolSeed';
import { DEFAULT_SCHOOL_ID } from '../../lib/firebase';
import { makeSafeId } from '../../services/cmsService';
import { listSchoolCollection, listStudentsForRole } from '../../services/phase2Service';
import {
  listAttendanceCorrectionsForRole,
  listAttendanceRecordsForRole,
  loadAttendanceSettings,
} from '../../services/phase3Service';
import {
  addHomeworkAttachment,
  addQueryReply,
  deleteHomeworkAssignment,
  deleteHomeworkAttachment,
  listAttachmentsForClasses,
  listHomeworkForClasses,
  listMyNotificationDeliveryLogs,
  listMyUserNotifications,
  listPublishedEvents,
  listPublishedNotices,
  listQueriesForTeacher,
  listQueryMessages,
  listSchoolSectionsForPortal,
  listSubjects,
  listTeacherClassAssignments,
  listTeacherSubjectAssignments,
  loadMyNotificationPreferences,
  markUserNotificationRead,
  saveHomeworkAssignment,
  saveMyNotificationPreferences,
  updateMyTeacherProfile,
  updateParentQueryStatus,
  uploadPortalFile,
} from '../../services/phase4Service';
import {
  AcademicSession,
  AssignmentAttachment,
  AttendanceCorrection,
  AttendanceRecord,
  AttendanceSettings,
  HomeworkAssignment,
  Notice,
  NotificationDeliveryLog,
  NotificationPreference,
  ParentQuery,
  ParentQueryStatus,
  QueryMessage,
  SchoolClass,
  SchoolEvent,
  SchoolSection,
  StudentRecord,
  SubjectItem,
  TeacherClassAssignment,
  TeacherSubjectAssignment,
  UserNotification,
} from '../../types/cms';
import { ClassAttendanceModule, DailyAttendanceModule } from '../../components/admin/AttendanceModules';
import { SecureAttachmentButton, SecurePortalImage } from '../../components/portals/PortalMediaHelpers';

type TeacherTab =
  | 'dashboard'
  | 'profile'
  | 'classes'
  | 'students'
  | 'attendance'
  | 'homework'
  | 'assignments'
  | 'notices'
  | 'events'
  | 'notifications'
  | 'queries'
  | 'settings';

export function TeacherPortalPage() {
  const {
    user,
    role,
    assignedClasses,
    teacherProfile,
    authReady,
    isSchoolAdmin,
    canAccessTeacherPortal,
    sendPasswordReset,
    signOut,
    refreshRole,
  } = useAuth();
  const { settings } = useSchoolData();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<TeacherTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const [schoolClasses, setSchoolClasses] = useState<SchoolClass[]>([]);
  const [schoolSections, setSchoolSections] = useState<SchoolSection[]>([]);
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [classAssignments, setClassAssignments] = useState<TeacherClassAssignment[]>([]);
  const [subjectAssignments, setSubjectAssignments] = useState<TeacherSubjectAssignment[]>([]);

  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [attendanceCorrections, setAttendanceCorrections] = useState<AttendanceCorrection[]>([]);
  const [attendanceSettings, setAttendanceSettings] = useState<AttendanceSettings>(DEFAULT_ATTENDANCE_SETTINGS);

  const [homeworkItems, setHomeworkItems] = useState<HomeworkAssignment[]>([]);
  const [attachments, setAttachments] = useState<AssignmentAttachment[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [events, setEvents] = useState<SchoolEvent[]>([]);
  const [queries, setQueries] = useState<ParentQuery[]>([]);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [deliveryLogs, setDeliveryLogs] = useState<NotificationDeliveryLog[]>([]);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreference>(() =>
    buildDefaultNotificationPreference(user?.email || ''),
  );

  // Scoped class list (teachers see strictly their assigned classes; school_admin previews all classes)
  const effectiveClasses = useMemo(() => {
    if (teacherProfile?.assignedClasses?.length) return teacherProfile.assignedClasses;
    if (assignedClasses.length > 0) return assignedClasses;
    if (isSchoolAdmin) return schoolClasses.map((c) => c.className);
    return [];
  }, [teacherProfile, assignedClasses, isSchoolAdmin, schoolClasses]);

  const loadTeacherData = useCallback(async () => {
    if (!user?.email || !canAccessTeacherPortal) return;
    setLoading(true);
    try {
      const email = user.email.toLowerCase();
      const [clsList, secList, sesList, subList, tcAsg, tsAsg, attCfg, notList, evtList, qList, uNotifs, dLogs, prefs] =
        await Promise.all([
          listSchoolCollection<SchoolClass>('schoolClasses', 100),
          listSchoolSectionsForPortal(),
          listSchoolCollection<AcademicSession>('academicSessions', 30),
          listSubjects(),
          listTeacherClassAssignments(isSchoolAdmin && !teacherProfile ? undefined : email),
          listTeacherSubjectAssignments(isSchoolAdmin && !teacherProfile ? undefined : email),
          loadAttendanceSettings(),
          listPublishedNotices(),
          listPublishedEvents(),
          listQueriesForTeacher(email),
          listMyUserNotifications(email),
          listMyNotificationDeliveryLogs(email),
          loadMyNotificationPreferences(email),
        ]);

      const sortedClasses = clsList.sort((a, b) => a.displayOrder - b.displayOrder);
      setSchoolClasses(sortedClasses);
      setSchoolSections(secList);
      setSessions(sesList.sort((a, b) => a.label.localeCompare(b.label)));
      setSubjects(subList);
      setClassAssignments(tcAsg);
      setSubjectAssignments(tsAsg);
      setAttendanceSettings(attCfg);
      setNotices(notList);
      setEvents(evtList);
      setQueries(qList);
      setNotifications(uNotifs);
      setDeliveryLogs(dLogs);
      setNotifPrefs(prefs);

      const scopeClasses =
        teacherProfile?.assignedClasses?.length
          ? teacherProfile.assignedClasses
          : assignedClasses.length > 0
            ? assignedClasses
            : isSchoolAdmin
              ? sortedClasses.map((c) => c.className)
              : [];

      const scopedRole = isSchoolAdmin ? 'school_admin' : 'teacher';
      const [stuList, attRecs, attCorr, hwList, attList] = await Promise.all([
        listStudentsForRole(scopedRole, scopeClasses),
        listAttendanceRecordsForRole(scopedRole, scopeClasses),
        listAttendanceCorrectionsForRole(scopedRole, scopeClasses),
        listHomeworkForClasses(scopeClasses, false),
        listAttachmentsForClasses(scopeClasses),
      ]);
      setStudents(stuList);
      setAttendanceRecords(attRecs);
      setAttendanceCorrections(attCorr);
      setHomeworkItems(hwList);
      setAttachments(attList);
    } finally {
      setLoading(false);
    }
  }, [user?.email, canAccessTeacherPortal, isSchoolAdmin, teacherProfile, assignedClasses]);

  useEffect(() => {
    if (authReady && canAccessTeacherPortal) {
      void loadTeacherData();
    }
  }, [authReady, canAccessTeacherPortal, loadTeacherData]);

  // --- Sub-module local states ---
  const [profileForm, setProfileForm] = useState({
    mobileNumber: '',
    qualification: '',
    bio: '',
    photoUrl: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  useEffect(() => {
    if (teacherProfile) {
      setProfileForm({
        mobileNumber: teacherProfile.mobileNumber || '',
        qualification: teacherProfile.qualification || '',
        bio: teacherProfile.bio || '',
        photoUrl: teacherProfile.photoUrl || '',
      });
    }
  }, [teacherProfile]);

  const [studentSearch, setStudentSearch] = useState('');
  const [studentClassFilter, setStudentClassFilter] = useState('all');
  const [attendanceSubTab, setAttendanceSubTab] = useState<'daily' | 'class'>('daily');

  // Homework / Assignment composer
  const [hwTitle, setHwTitle] = useState('');
  const [hwClass, setHwClass] = useState('');
  const [hwSection, setHwSection] = useState('All');
  const [hwSubject, setHwSubject] = useState('');
  const [hwDueDate, setHwDueDate] = useState(new Date().toISOString().split('T')[0]);
  const [hwDescription, setHwDescription] = useState('');
  const [hwInstructions, setHwInstructions] = useState('');
  const [hwStatus, setHwStatus] = useState<'published' | 'draft' | 'closed'>('published');
  const [hwFile, setHwFile] = useState<File | null>(null);
  const [savingHw, setSavingHw] = useState(false);
  const [hwMsg, setHwMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!hwClass && effectiveClasses.length > 0) {
      setHwClass(effectiveClasses[0]);
    }
    const preferredSubject =
      teacherProfile?.assignedSubjects?.[0] || subjects[0]?.name || 'General';
    if (!hwSubject && preferredSubject) {
      setHwSubject(preferredSubject);
    }
  }, [effectiveClasses, teacherProfile, subjects, hwClass, hwSubject]);

  // Queries conversation
  const [selectedQueryId, setSelectedQueryId] = useState<string | null>(null);
  const [queryMessages, setQueryMessages] = useState<QueryMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const selectedQuery = useMemo(
    () => queries.find((q) => q.id === selectedQueryId) || queries[0] || null,
    [queries, selectedQueryId],
  );

  useEffect(() => {
    if (!selectedQuery || !user?.email) {
      setQueryMessages([]);
      return;
    }
    void listQueryMessages({
      queryId: selectedQuery.id,
      viewerRole: 'teacher',
      viewerEmail: user.email,
    })
      .then(setQueryMessages)
      .catch(() => setQueryMessages([]));
  }, [selectedQuery, user?.email]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6] text-sm text-slate-600">
        Verifying Teacher Portal session...
      </div>
    );
  }

  if (!user || !canAccessTeacherPortal) {
    return <Navigate to="/portal/login?portal=teacher" replace />;
  }

  const currentSession = sessions.find((s) => s.isCurrent)?.label || sessions[0]?.label || '2026-2027';
  const todayStr = new Date().toISOString().split('T')[0];
  const todayAttendanceCount = attendanceRecords.filter((r) => r.attendanceDate === todayStr).length;
  const unreadNotifs = notifications.filter((n) => !n.readByUids?.includes(user.uid) && !n.isRead).length;
  const openQueriesCount = queries.filter((q) => q.status !== 'resolved' && q.status !== 'closed').length;

  const navItems: Array<{ id: TeacherTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'profile', label: 'My Profile', icon: User },
    { id: 'classes', label: 'My Classes', icon: Layers },
    { id: 'students', label: 'My Students', icon: Users },
    { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
    { id: 'homework', label: 'Homework', icon: BookOpen },
    { id: 'assignments', label: 'Assignments', icon: ClipboardList },
    { id: 'notices', label: 'Notices', icon: FileText },
    { id: 'events', label: 'Events', icon: Calendar },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'queries', label: 'Parent Queries', icon: MessageSquare },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const handleSaveHomework = async (itemType: 'homework' | 'assignment', e: React.FormEvent) => {
    e.preventDefault();
    setSavingHw(true);
    setHwMsg(null);
    try {
      const matchedSub = subjects.find((s) => s.name === hwSubject);
      const saved = await saveHomeworkAssignment({
        item: {
          id: makeSafeId('hw'),
          schoolId: DEFAULT_SCHOOL_ID,
          title: hwTitle,
          itemType,
          academicSession: currentSession,
          className: hwClass,
          sectionName: hwSection || 'All',
          subjectId: matchedSub?.id,
          subjectName: hwSubject,
          description: hwDescription,
          instructions: hwInstructions,
          dueDate: hwDueDate,
          status: hwStatus,
          attachmentCount: 0,
        },
        isNew: true,
      });
      if (hwFile) {
        await addHomeworkAttachment({ homework: saved, file: hwFile });
      }
      setHwTitle('');
      setHwDescription('');
      setHwInstructions('');
      setHwFile(null);
      setHwMsg(`${itemType === 'homework' ? 'Homework' : 'Assignment'} published for ${hwClass}.`);
      await loadTeacherData();
    } catch (err) {
      setHwMsg(err instanceof Error ? err.message : 'Unable to save item.');
    } finally {
      setSavingHw(false);
    }
  };

  const renderHomeworkSection = (itemType: 'homework' | 'assignment') => {
    const items = homeworkItems.filter((h) => h.itemType === itemType);
    const titleLabel = itemType === 'homework' ? 'Homework Management' : 'Class Assignments';
    const subjectChoices =
      teacherProfile?.assignedSubjects?.length
        ? teacherProfile.assignedSubjects
        : subjects.map((s) => s.name);

    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">{titleLabel}</h2>
          <p className="text-sm text-slate-600">
            Create, attach worksheets or reference PDFs, and publish {itemType} to your assigned classes.
          </p>
        </div>

        {hwMsg && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs px-4 py-2.5 rounded-xl">
            {hwMsg}
          </div>
        )}

        <form
          onSubmit={(e) => void handleSaveHomework(itemType, e)}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <h3 className="font-semibold text-sm text-slate-900 flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#162C4E]" />
            <span>Create New {itemType === 'homework' ? 'Homework' : 'Assignment'}</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Title *</label>
              <input
                type="text"
                required
                value={hwTitle}
                onChange={(e) => setHwTitle(e.target.value)}
                placeholder={
                  itemType === 'homework'
                    ? 'Chapter 4 Algebra Practice Worksheet'
                    : 'Term Science Lab Investigation Report'
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Class *</label>
              <select
                required
                value={hwClass}
                onChange={(e) => setHwClass(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {effectiveClasses.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Section</label>
              <input
                type="text"
                value={hwSection}
                onChange={(e) => setHwSection(e.target.value)}
                placeholder="All / A / B"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Subject *</label>
              <select
                required
                value={hwSubject}
                onChange={(e) => setHwSubject(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {subjectChoices.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Due Date *</label>
              <input
                type="date"
                required
                value={hwDueDate}
                onChange={(e) => setHwDueDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Status</label>
              <select
                value={hwStatus}
                onChange={(e) => setHwStatus(e.target.value as 'published' | 'draft' | 'closed')}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="published">Published (Visible to Parents)</option>
                <option value="draft">Draft</option>
                <option value="closed">Closed</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Attachment (PDF/Image)</label>
              <input
                type="file"
                accept=".pdf,image/jpeg,image/png,image/webp"
                onChange={(e) => setHwFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Description *</label>
              <textarea
                rows={3}
                required
                value={hwDescription}
                onChange={(e) => setHwDescription(e.target.value)}
                placeholder="Learning objectives, pages, or questions..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Submission Instructions
              </label>
              <textarea
                rows={3}
                value={hwInstructions}
                onChange={(e) => setHwInstructions(e.target.value)}
                placeholder="Notebook formatting, rubric, or submission deadline details..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingHw || effectiveClasses.length === 0}
            className="px-5 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-50"
          >
            {savingHw ? 'Publishing...' : `Save ${itemType === 'homework' ? 'Homework' : 'Assignment'}`}
          </button>
        </form>

        {/* Published List */}
        <div className="space-y-3">
          {items.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              No {itemType} entries created for your assigned classes yet.
            </div>
          ) : (
            items.map((item) => {
              const itemAtts = attachments.filter((a) => a.homeworkId === item.id);
              return (
                <div key={item.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-[11px] text-[#9A6B2F]">
                        {item.className} ({item.sectionName}) · {item.subjectName} · Due{' '}
                        <span className="tabular-nums">{item.dueDate}</span>
                      </p>
                      <h4 className="font-display text-lg font-semibold text-slate-900">
                        {item.title}
                      </h4>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={item.status}
                        onChange={async (e) => {
                          await saveHomeworkAssignment({
                            item: {
                              ...item,
                              status: e.target.value as 'published' | 'draft' | 'closed',
                            },
                            isNew: false,
                          });
                          await loadTeacherData();
                        }}
                        className="px-2.5 py-1 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="published">Published</option>
                        <option value="draft">Draft</option>
                        <option value="closed">Closed</option>
                      </select>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteHomeworkAssignment(item.id);
                          await loadTeacherData();
                        }}
                        className="p-1.5 text-red-700 hover:bg-red-50 rounded-lg"
                        aria-label="Delete item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                    {item.description}
                  </p>
                  {item.instructions && (
                    <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
                      <strong>Instructions:</strong> {item.instructions}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {itemAtts.map((att) => (
                      <div key={att.id} className="inline-flex items-center gap-1">
                        <SecureAttachmentButton secureUrl={att.secureUrl} fileName={att.fileName} />
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteHomeworkAttachment(att);
                            await loadTeacherData();
                          }}
                          className="p-1 text-slate-400 hover:text-red-700"
                          title="Remove attachment"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-dashed border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50 text-slate-700">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Attach File</span>
                      <input
                        type="file"
                        accept=".pdf,image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          await addHomeworkAttachment({ homework: item, file: f });
                          await loadTeacherData();
                        }}
                      />
                    </label>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] flex">
      {/* Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-white border-r border-slate-200 shrink-0 print:hidden">
        <div className="h-16 px-5 border-b border-slate-200 flex items-center gap-2.5">
          <span className="w-7 h-7 rounded bg-[#162C4E] text-white font-display font-semibold text-xs flex items-center justify-center">
            {settings.shortName?.charAt(0) || 'T'}
          </span>
          <div className="min-w-0">
            <span className="font-display font-semibold text-sm text-slate-900 block truncate">
              Teacher Portal
            </span>
            <span className="text-[10px] font-mono text-[#9A6B2F] block truncate">
              {teacherProfile?.teacherCode || 'FACULTY'}
            </span>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItems.map((item) => {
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
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'notifications' && unreadNotifs > 0 && (
                  <span className="text-[10px] font-mono font-semibold tabular-nums text-amber-400">
                    {unreadNotifs}
                  </span>
                )}
                {item.id === 'queries' && openQueriesCount > 0 && (
                  <span className="text-[10px] font-mono font-semibold tabular-nums text-amber-400">
                    {openQueriesCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-1">
          {isSchoolAdmin && (
            <Link
              to="/admin/dashboard"
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#162C4E] hover:bg-slate-100 rounded-lg"
            >
              <Settings className="w-4 h-4" />
              <span>Admin Dashboard</span>
            </Link>
          )}
          <button
            type="button"
            onClick={async () => {
              await signOut();
              navigate('/portal/login?portal=teacher', { replace: true });
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} />
          <aside className="relative z-10 w-64 bg-white h-full flex flex-col border-r border-slate-200">
            <div className="h-16 px-4 border-b border-slate-200 flex items-center justify-between">
              <span className="font-display font-semibold text-sm text-slate-900">Teacher Portal</span>
              <button type="button" onClick={() => setSidebarOpen(false)} className="p-1.5">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {navItems.map((item) => {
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
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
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
              <span className="font-semibold text-slate-900">
                {navItems.find((i) => i.id === activeTab)?.label}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-xs text-slate-600">
              {teacherProfile?.fullName || user.displayName || user.email}
            </span>
            <Link
              to="/"
              className="px-3.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              School Website
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {loading ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Loading faculty workspace...
            </div>
          ) : (
            <>
              {/* 1. DASHBOARD */}
              {activeTab === 'dashboard' && (
                <div className="space-y-6">
                  <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <SecurePortalImage
                        src={teacherProfile?.photoUrl}
                        alt={teacherProfile?.fullName || user.email || 'Teacher'}
                        fallbackText={teacherProfile?.fullName || 'T'}
                        className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
                      />
                      <div>
                        <p className="font-mono text-xs text-[#9A6B2F]">
                          {teacherProfile?.teacherCode || role.toUpperCase()} · {teacherProfile?.designation || 'Faculty'}
                        </p>
                        <h1 className="font-display text-2xl font-semibold text-slate-900">
                          Welcome, {teacherProfile?.fullName || user.displayName || user.email}
                        </h1>
                        <p className="text-xs text-slate-600">
                          Assigned Classes: {effectiveClasses.join(', ') || 'None assigned yet'}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab('attendance')}
                        className="px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg whitespace-nowrap"
                      >
                        Mark Today&apos;s Attendance
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('homework')}
                        className="px-4 py-2 text-xs font-semibold border border-slate-300 bg-white text-slate-800 rounded-lg whitespace-nowrap"
                      >
                        Assign Homework
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                    {[
                      { label: 'Assigned Classes', value: effectiveClasses.length },
                      { label: 'Students in Scope', value: students.filter((s) => s.status === 'active').length },
                      { label: "Today's Marks Logged", value: todayAttendanceCount },
                      { label: 'Active Homework/Tasks', value: homeworkItems.filter((h) => h.status === 'published').length },
                      { label: 'Open Parent Queries', value: openQueriesCount },
                    ].map((kpi) => (
                      <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
                        <p className="text-[11px] font-medium text-slate-500">{kpi.label}</p>
                        <p className="font-display text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                          {kpi.value}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold text-sm text-slate-900">Recent Assigned Queries</h3>
                        <button
                          type="button"
                          onClick={() => setActiveTab('queries')}
                          className="text-xs font-semibold text-[#162C4E] hover:underline"
                        >
                          Open Inbox &rarr;
                        </button>
                      </div>
                      {queries.length === 0 ? (
                        <p className="text-xs text-slate-500">No parent queries assigned to you yet.</p>
                      ) : (
                        <div className="divide-y divide-slate-100 text-xs">
                          {queries.slice(0, 5).map((q) => (
                            <div key={q.id} className="py-2.5 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 truncate">{q.subject}</p>
                                <p className="text-slate-500">
                                  {q.studentName} ({q.className}) · {q.parentName}
                                </p>
                              </div>
                              <span className="font-mono uppercase text-[11px] text-[#9A6B2F] shrink-0">
                                {q.status.replace('_', ' ')}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold text-sm text-slate-900">School Notices</h3>
                        <button
                          type="button"
                          onClick={() => setActiveTab('notices')}
                          className="text-xs font-semibold text-[#162C4E] hover:underline"
                        >
                          View All &rarr;
                        </button>
                      </div>
                      {notices.length === 0 ? (
                        <p className="text-xs text-slate-500">No published notices.</p>
                      ) : (
                        <div className="divide-y divide-slate-100 text-xs">
                          {notices.slice(0, 5).map((n) => (
                            <div key={n.id} className="py-2.5">
                              <p className="font-semibold text-slate-900">{n.title}</p>
                              <p className="text-slate-500 tabular-nums">
                                {n.noticeDate} · {n.category}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* 2. MY PROFILE */}
              {activeTab === 'profile' && (
                <div className="space-y-6 max-w-3xl">
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-slate-900">My Faculty Profile</h2>
                    <p className="text-sm text-slate-600">
                      Review your official appointment record and update permitted contact details.
                    </p>
                  </div>

                  {profileMsg && (
                    <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs px-4 py-2.5 rounded-xl">
                      {profileMsg}
                    </div>
                  )}

                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
                      <div className="flex items-center gap-4">
                        <SecurePortalImage
                          src={profileForm.photoUrl || teacherProfile?.photoUrl}
                          alt={teacherProfile?.fullName || 'Teacher'}
                          fallbackText={teacherProfile?.fullName || 'T'}
                          className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                        <div>
                          <p className="font-mono text-xs text-[#9A6B2F]">
                            {teacherProfile?.teacherCode || 'ADMIN-FACULTY'}
                          </p>
                          <h3 className="font-display text-xl font-semibold text-slate-900">
                            {teacherProfile?.fullName || user.displayName || user.email}
                          </h3>
                          <p className="text-xs text-slate-600">{user.email}</p>
                        </div>
                      </div>
                      {teacherProfile && (
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Update Photo</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              if (!f) return;
                              const res = await uploadPortalFile('teacher-photo', f);
                              setProfileForm((prev) => ({ ...prev, photoUrl: res.secureUrl }));
                            }}
                          />
                        </label>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <div>
                        <p className="text-slate-500">Designation</p>
                        <p className="font-semibold text-slate-900 mt-0.5">
                          {teacherProfile?.designation || 'School Administrator'}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Joining Date</p>
                        <p className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                          {teacherProfile?.joiningDate || '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Assigned Classes</p>
                        <p className="font-semibold text-slate-900 mt-0.5">
                          {effectiveClasses.join(', ') || 'None'}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Assigned Subjects</p>
                        <p className="font-semibold text-slate-900 mt-0.5">
                          {teacherProfile?.assignedSubjects?.join(', ') || 'All Subjects'}
                        </p>
                      </div>
                    </div>

                    {teacherProfile && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          setSavingProfile(true);
                          setProfileMsg(null);
                          try {
                            await updateMyTeacherProfile(teacherProfile.id, profileForm);
                            await refreshRole();
                            setProfileMsg('Profile details saved.');
                          } finally {
                            setSavingProfile(false);
                          }
                        }}
                        className="space-y-4 border-t border-slate-200 pt-4 text-xs"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">Mobile Number</label>
                            <input
                              type="text"
                              required
                              value={profileForm.mobileNumber}
                              onChange={(e) =>
                                setProfileForm({ ...profileForm, mobileNumber: e.target.value })
                              }
                              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">Qualification</label>
                            <input
                              type="text"
                              required
                              value={profileForm.qualification}
                              onChange={(e) =>
                                setProfileForm({ ...profileForm, qualification: e.target.value })
                              }
                              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Faculty Bio</label>
                          <textarea
                            rows={3}
                            value={profileForm.bio}
                            onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={savingProfile}
                          className="px-4 py-2 font-semibold bg-[#162C4E] text-white rounded-lg"
                        >
                          {savingProfile ? 'Saving...' : 'Save Profile Changes'}
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              )}

              {/* 3. MY CLASSES */}
              {activeTab === 'classes' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-slate-900">
                      My Assigned Classes &amp; Subjects
                    </h2>
                    <p className="text-sm text-slate-600">
                      Classes, sections, and academic subjects assigned to your faculty account.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {effectiveClasses.length === 0 ? (
                      <div className="col-span-full bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                        No classes have been assigned to your account yet.
                      </div>
                    ) : (
                      effectiveClasses.map((clsName) => {
                        const clsStudents = students.filter(
                          (s) => s.status === 'active' && s.className === clsName,
                        );
                        const clsLinks = classAssignments.filter((a) => a.className === clsName);
                        const subLinks = subjectAssignments.filter((a) => a.className === clsName);
                        return (
                          <div key={clsName} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                            <div className="flex items-center justify-between">
                              <h3 className="font-display text-lg font-semibold text-slate-900">
                                {clsName}
                              </h3>
                              <span className="font-mono text-xs text-[#162C4E] font-semibold tabular-nums">
                                {clsStudents.length} Students
                              </span>
                            </div>
                            <p className="text-xs text-slate-600">
                              Sections:{' '}
                              {clsLinks.length > 0
                                ? Array.from(new Set(clsLinks.map((l) => l.sectionName))).join(', ')
                                : teacherProfile?.assignedSections?.join(', ') || 'All'}
                            </p>
                            <p className="text-xs text-slate-600">
                              Subjects:{' '}
                              {subLinks.length > 0
                                ? Array.from(new Set(subLinks.map((s) => s.subjectName))).join(', ')
                                : teacherProfile?.assignedSubjects?.join(', ') || 'General'}
                            </p>
                            <div className="pt-2 flex gap-2">
                              <button
                                type="button"
                                onClick={() => setActiveTab('attendance')}
                                className="px-3 py-1.5 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
                              >
                                Attendance
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setStudentClassFilter(clsName);
                                  setActiveTab('students');
                                }}
                                className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg"
                              >
                                View Roster
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* 4. MY STUDENTS (Strictly Scoped, Zero Financial/Sensitive Data) */}
              {activeTab === 'students' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-slate-900">
                      My Class Students Roster
                    </h2>
                    <p className="text-sm text-slate-600">
                      Student directory scoped strictly to your assigned classes ({effectiveClasses.join(', ') || 'None'}).
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 justify-between">
                    <select
                      value={studentClassFilter}
                      onChange={(e) => setStudentClassFilter(e.target.value)}
                      className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="all">All Assigned Classes</option>
                      {effectiveClasses.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <div className="relative w-full sm:w-80">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        value={studentSearch}
                        onChange={(e) => setStudentSearch(e.target.value)}
                        placeholder="Search student name, ID, roll no..."
                        className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                          <tr>
                            <th className="py-3 px-4 font-semibold">Student ID</th>
                            <th className="py-3 px-4 font-semibold">Name</th>
                            <th className="py-3 px-4 font-semibold">Class / Section</th>
                            <th className="py-3 px-4 font-semibold">Roll No</th>
                            <th className="py-3 px-4 font-semibold">Guardian Contact</th>
                            <th className="py-3 px-4 font-semibold">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {students
                            .filter((s) => studentClassFilter === 'all' || s.className === studentClassFilter)
                            .filter((s) => {
                              const q = studentSearch.trim().toLowerCase();
                              if (!q) return true;
                              return `${s.fullName} ${s.studentId} ${s.rollNumber || ''}`
                                .toLowerCase()
                                .includes(q);
                            })
                            .map((s) => (
                              <tr key={s.id} className="hover:bg-slate-50">
                                <td className="py-3 px-4 font-mono text-slate-700 tabular-nums">
                                  {s.studentId}
                                </td>
                                <td className="py-3 px-4 font-semibold text-slate-900">{s.fullName}</td>
                                <td className="py-3 px-4 text-slate-700">
                                  {s.className} - Sec {s.sectionName}
                                </td>
                                <td className="py-3 px-4 font-mono text-slate-600 tabular-nums">
                                  {s.rollNumber || '—'}
                                </td>
                                <td className="py-3 px-4 text-slate-600">
                                  {s.fatherName} · {s.parentPhone}
                                </td>
                                <td className="py-3 px-4 capitalize font-semibold text-emerald-700">
                                  {s.status}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* 5. ATTENDANCE */}
              {activeTab === 'attendance' && (
                <div className="space-y-4">
                  <div className="flex gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
                    <button
                      type="button"
                      onClick={() => setAttendanceSubTab('daily')}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-md ${
                        attendanceSubTab === 'daily' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      Daily Attendance Register
                    </button>
                    <button
                      type="button"
                      onClick={() => setAttendanceSubTab('class')}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-md ${
                        attendanceSubTab === 'class' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      Class Monthly Summary
                    </button>
                  </div>

                  {attendanceSubTab === 'daily' ? (
                    <DailyAttendanceModule
                      students={students}
                      sessions={sessions}
                      schoolClasses={schoolClasses}
                      schoolSections={schoolSections}
                      attendanceRecords={attendanceRecords}
                      attendanceSettings={attendanceSettings}
                      canManageAttendance={false}
                      canCorrectAttendance={false}
                      assignedClasses={effectiveClasses}
                      onReload={loadTeacherData}
                    />
                  ) : (
                    <ClassAttendanceModule
                      students={students}
                      sessions={sessions}
                      schoolClasses={schoolClasses}
                      schoolSections={schoolSections}
                      attendanceRecords={attendanceRecords}
                      attendanceCorrections={attendanceCorrections}
                      canManageAttendance={false}
                      assignedClasses={effectiveClasses}
                    />
                  )}
                </div>
              )}

              {/* 6 & 7. HOMEWORK & ASSIGNMENTS */}
              {activeTab === 'homework' && renderHomeworkSection('homework')}
              {activeTab === 'assignments' && renderHomeworkSection('assignment')}

              {/* 8. NOTICES */}
              {activeTab === 'notices' && (
                <div className="space-y-6">
                  <h2 className="font-display text-2xl font-semibold text-slate-900">
                    School Notices &amp; Circulars
                  </h2>
                  {notices.length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                      No published notices right now.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {notices.map((n) => (
                        <div key={n.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                          <div className="flex items-center justify-between text-xs text-slate-500">
                            <span className="font-mono uppercase text-[#9A6B2F]">{n.category}</span>
                            <span className="tabular-nums">{n.noticeDate}</span>
                          </div>
                          <h3 className="font-display text-lg font-semibold text-slate-900">{n.title}</h3>
                          <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                            {n.description}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 9. EVENTS */}
              {activeTab === 'events' && (
                <div className="space-y-6">
                  <h2 className="font-display text-2xl font-semibold text-slate-900">
                    School Events &amp; Calendar
                  </h2>
                  {events.length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                      No upcoming school events published.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {events.map((ev) => (
                        <div key={ev.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                          <p className="font-mono text-xs text-[#9A6B2F] tabular-nums">
                            {ev.eventDate} · {ev.eventTime} · {ev.location}
                          </p>
                          <h3 className="font-display text-lg font-semibold text-slate-900">{ev.title}</h3>
                          <p className="text-xs text-slate-700 leading-relaxed">{ev.description}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 10. NOTIFICATIONS */}
              {activeTab === 'notifications' && (
                <div className="space-y-6">
                  <h2 className="font-display text-2xl font-semibold text-slate-900">
                    Teacher Notifications
                  </h2>
                  <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <p className="p-8 text-center text-sm text-slate-500">
                        No direct notifications in your inbox.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className="p-4 flex items-start justify-between gap-4 text-xs">
                          <div className="space-y-1">
                            <p className="font-semibold text-slate-900">{n.title}</p>
                            <p className="text-slate-600">{n.message}</p>
                          </div>
                          {!n.isRead && (
                            <button
                              type="button"
                              onClick={async () => {
                                await markUserNotificationRead(n.id);
                                await loadTeacherData();
                              }}
                              className="px-2.5 py-1 border border-slate-300 rounded font-semibold hover:bg-slate-50 shrink-0"
                            >
                              Mark Read
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                  {deliveryLogs.length > 0 && (
                    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                      <h3 className="font-semibold text-xs uppercase tracking-wider text-slate-500">
                        Recent Alert Delivery Receipts
                      </h3>
                      {deliveryLogs.slice(0, 6).map((d) => (
                        <p key={d.id} className="text-xs text-slate-600">
                          [{d.channel}] {d.eventType} — {d.status}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 11. ASSIGNED PARENT QUERIES */}
              {activeTab === 'queries' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-slate-900">
                      Assigned Parent Queries
                    </h2>
                    <p className="text-sm text-slate-600">
                      Queries explicitly routed to you by school administration.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 max-h-[600px] overflow-y-auto">
                      {queries.length === 0 ? (
                        <p className="p-8 text-center text-sm text-slate-500">
                          No parent queries are assigned to your account right now.
                        </p>
                      ) : (
                        queries.map((q) => (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => setSelectedQueryId(q.id)}
                            className={`w-full text-left p-4 hover:bg-slate-50 space-y-1 ${
                              selectedQuery?.id === q.id ? 'bg-slate-50 ring-1 ring-inset ring-[#162C4E]/30' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-mono font-semibold text-[#9A6B2F]">
                                {q.queryCode} · {q.category}
                              </span>
                              <span className="uppercase font-semibold text-slate-700">
                                {q.status.replace('_', ' ')}
                              </span>
                            </div>
                            <p className="font-semibold text-sm text-slate-900">{q.subject}</p>
                            <p className="text-xs text-slate-600">
                              {q.studentName} ({q.className}-{q.sectionName}) · {q.parentName}
                            </p>
                          </button>
                        ))
                      )}
                    </div>

                    <div className="lg:col-span-7">
                      {selectedQuery ? (
                        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                            <div>
                              <p className="font-mono text-xs text-[#9A6B2F]">
                                {selectedQuery.queryCode} · {selectedQuery.category}
                              </p>
                              <h3 className="font-display text-xl font-semibold text-slate-900">
                                {selectedQuery.subject}
                              </h3>
                              <p className="text-xs text-slate-600 mt-1">
                                Parent: <strong>{selectedQuery.parentName}</strong> · Student:{' '}
                                <strong>{selectedQuery.studentName}</strong> ({selectedQuery.className})
                              </p>
                            </div>
                            <select
                              value={selectedQuery.status}
                              onChange={async (e) => {
                                await updateParentQueryStatus(
                                  selectedQuery,
                                  e.target.value as ParentQueryStatus,
                                );
                                await loadTeacherData();
                              }}
                              className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                            >
                              <option value="under_review">Under Review</option>
                              <option value="responded">Responded</option>
                              <option value="resolved">Resolved</option>
                            </select>
                          </div>

                          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3 text-xs">
                            <p className="text-slate-800 whitespace-pre-wrap leading-relaxed">
                              {selectedQuery.description}
                            </p>
                            {selectedQuery.attachmentSecureUrl && (
                              <SecureAttachmentButton
                                secureUrl={selectedQuery.attachmentSecureUrl}
                                fileName={selectedQuery.attachmentFileName || 'attachment'}
                              />
                            )}
                          </div>

                          <div className="space-y-2.5 max-h-64 overflow-y-auto">
                            {queryMessages.map((m) => (
                              <div
                                key={m.id}
                                className={`p-3 rounded-lg border text-xs ${
                                  m.senderRole === 'parent'
                                    ? 'bg-white border-slate-200'
                                    : 'bg-[#FAF9F6] border-[#9A6B2F]/30'
                                }`}
                              >
                                <div className="flex justify-between mb-1 font-semibold text-slate-900">
                                  <span>
                                    {m.senderName} ({m.senderRole})
                                  </span>
                                  <span className="text-[11px] font-normal text-slate-500">
                                    {m.senderEmail}
                                  </span>
                                </div>
                                <p className="text-slate-700 whitespace-pre-wrap">{m.message}</p>
                              </div>
                            ))}
                          </div>

                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              if (!replyText.trim() || !user.email) return;
                              setSendingReply(true);
                              try {
                                await addQueryReply({
                                  queryItem: selectedQuery,
                                  senderRole: 'teacher',
                                  senderName: teacherProfile?.fullName || user.displayName || user.email,
                                  message: replyText,
                                });
                                setReplyText('');
                                const msgs = await listQueryMessages({
                                  queryId: selectedQuery.id,
                                  viewerRole: 'teacher',
                                  viewerEmail: user.email,
                                });
                                setQueryMessages(msgs);
                                await loadTeacherData();
                              } finally {
                                setSendingReply(false);
                              }
                            }}
                            className="space-y-2.5"
                          >
                            <textarea
                              rows={3}
                              required
                              value={replyText}
                              onChange={(e) => setReplyText(e.target.value)}
                              placeholder="Write your reply to the parent..."
                              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                            />
                            <button
                              type="submit"
                              disabled={sendingReply || !replyText.trim()}
                              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-50"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>{sendingReply ? 'Sending...' : 'Send Reply'}</span>
                            </button>
                          </form>
                        </div>
                      ) : (
                        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                          Select an assigned query to view details and reply.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* 12. SETTINGS */}
              {activeTab === 'settings' && (
                <div className="space-y-6 max-w-2xl">
                  <h2 className="font-display text-2xl font-semibold text-slate-900">
                    Notification &amp; Account Settings
                  </h2>
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 text-xs">
                    <div className="space-y-2">
                      <p className="font-semibold uppercase tracking-wider text-slate-500 text-[11px]">
                        Preferred Delivery Channels
                      </p>
                      {(
                        [
                          ['inAppEnabled', 'In-App Teacher Portal Notifications'],
                          ['emailEnabled', 'Email Alerts'],
                          ['smsEnabled', 'SMS Alerts'],
                          ['whatsappEnabled', 'WhatsApp Notifications'],
                        ] as const
                      ).map(([k, label]) => (
                        <label key={k} className="flex items-center gap-2 text-slate-800">
                          <input
                            type="checkbox"
                            checked={notifPrefs[k]}
                            onChange={(e) => setNotifPrefs({ ...notifPrefs, [k]: e.target.checked })}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>

                    <div className="space-y-2 border-t border-slate-200 pt-4">
                      <p className="font-semibold uppercase tracking-wider text-slate-500 text-[11px]">
                        Alert Categories
                      </p>
                      {(
                        [
                          ['queryRepliesEnabled', 'Parent Query Assignments & Replies'],
                          ['noticesEnabled', 'School Notices & Circulars'],
                          ['eventsEnabled', 'Upcoming School Events'],
                          ['attendanceAlertsEnabled', 'Attendance Policy & Reminder Alerts'],
                        ] as const
                      ).map(([k, label]) => (
                        <label key={k} className="flex items-center gap-2 text-slate-800">
                          <input
                            type="checkbox"
                            checked={notifPrefs[k]}
                            onChange={(e) => setNotifPrefs({ ...notifPrefs, [k]: e.target.checked })}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-3 pt-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await saveMyNotificationPreferences(notifPrefs);
                          setProfileMsg('Notification preferences updated.');
                        }}
                        className="px-4 py-2 font-semibold bg-[#162C4E] text-white rounded-lg"
                      >
                        Save Preferences
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (user.email) {
                            await sendPasswordReset(user.email);
                            setProfileMsg(`Password reset link sent to ${user.email}.`);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold border border-slate-300 rounded-lg hover:bg-slate-50"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Send Password Reset Email</span>
                      </button>
                    </div>
                    {profileMsg && (
                      <p className="text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{profileMsg}</span>
                      </p>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
