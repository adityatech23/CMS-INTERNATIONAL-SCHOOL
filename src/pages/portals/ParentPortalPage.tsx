import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  BookOpen,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  FileText,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Printer,
  Receipt,
  Send,
  Settings,
  ShieldCheck,
  Upload,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';
import { buildDefaultNotificationPreference } from '../../data/defaultSchoolSeed';
import { formatPaise, paiseToRupeesString, parseRupeesToPaise, sumPaise } from '../../lib/moneyUtils';
import {
  createGatewayOrderFlow,
  fetchGatewayStatusFromServer,
  GatewayStatusResponse,
  verifyGatewayOrderAndRecordPayment,
} from '../../services/phase3Service';
import {
  addQueryReply,
  createParentQuery,
  listAttachmentsForClasses,
  listHomeworkForClasses,
  listLinkedStudentsByIds,
  listMyNotificationDeliveryLogs,
  listMyUserNotifications,
  listParentAttendanceRecords,
  listParentEnrollments,
  listParentFeeBundle,
  listPublishedEvents,
  listPublishedNotices,
  listQueriesForParent,
  listQueryMessages,
  loadMyNotificationPreferences,
  markUserNotificationRead,
  saveMyNotificationPreferences,
  updateMyParentProfile,
  uploadPortalFile,
} from '../../services/phase4Service';
import {
  AssignmentAttachment,
  AttendanceRecord,
  AttendanceStatus,
  FeePayment,
  FeeReceipt,
  FeeReminder,
  HomeworkAssignment,
  Notice,
  NotificationDeliveryLog,
  NotificationPreference,
  ParentQuery,
  ParentQueryCategory,
  PaymentGatewayOrder,
  QueryMessage,
  SchoolEvent,
  StudentConcession,
  StudentEnrollment,
  StudentFeeAssignment,
  StudentFeeInstallment,
  StudentRecord,
  UserNotification,
} from '../../types/cms';
import {
  OfficialReceiptModal,
  SecureAttachmentButton,
  SecurePortalImage,
} from '../../components/portals/PortalMediaHelpers';

type ParentTab =
  | 'dashboard'
  | 'profile'
  | 'children'
  | 'attendance'
  | 'fees'
  | 'payments'
  | 'receipts'
  | 'online-pay'
  | 'homework'
  | 'assignments'
  | 'notices'
  | 'events'
  | 'communication'
  | 'notifications'
  | 'settings';

const ATT_STATUS_LABEL: Record<AttendanceStatus, string> = {
  present: 'Present',
  absent: 'Absent',
  late: 'Late',
  half_day: 'Half Day',
  on_leave: 'On Leave',
};

const ATT_CELL_STYLE: Record<AttendanceStatus, string> = {
  present: 'bg-emerald-50 border-emerald-300 text-emerald-900',
  absent: 'bg-red-50 border-red-300 text-red-900',
  late: 'bg-amber-50 border-amber-300 text-amber-900',
  half_day: 'bg-sky-50 border-sky-300 text-sky-900',
  on_leave: 'bg-slate-100 border-slate-300 text-slate-800',
};

const QUERY_CATEGORIES: ParentQueryCategory[] = [
  'Academics',
  'Attendance',
  'Fees',
  'Transport',
  'Student Information',
  'General',
];

function loadRazorpaySdk(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function ParentPortalPage() {
  const {
    user,
    authReady,
    isParent,
    canAccessParentPortal,
    parentAccount,
    sendPasswordReset,
    signOut,
    refreshRole,
  } = useAuth();
  const { settings } = useSchoolData();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<ParentTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const [linkedStudents, setLinkedStudents] = useState<StudentRecord[]>([]);
  const [activeStudentId, setActiveStudentId] = useState<string>('');
  const [enrollments, setEnrollments] = useState<StudentEnrollment[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);

  const [feeAssignments, setFeeAssignments] = useState<StudentFeeAssignment[]>([]);
  const [feeInstallments, setFeeInstallments] = useState<StudentFeeInstallment[]>([]);
  const [feePayments, setFeePayments] = useState<FeePayment[]>([]);
  const [feeReceipts, setFeeReceipts] = useState<FeeReceipt[]>([]);
  const [concessions, setConcessions] = useState<StudentConcession[]>([]);
  const [feeReminders, setFeeReminders] = useState<FeeReminder[]>([]);
  const [gatewayOrders, setGatewayOrders] = useState<PaymentGatewayOrder[]>([]);
  const [gatewayStatus, setGatewayStatus] = useState<GatewayStatusResponse | null>(null);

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

  // Local feature states
  const [childDetailTab, setChildDetailTab] = useState<'personal' | 'academic' | 'attendance' | 'fees'>('personal');
  const [attendanceMonth, setAttendanceMonth] = useState(new Date().toISOString().slice(0, 7));
  const [selectedDayRecord, setSelectedDayRecord] = useState<AttendanceRecord | null>(null);
  const [previewReceipt, setPreviewReceipt] = useState<FeeReceipt | null>(null);

  // Online pay state
  const [payAssignmentId, setPayAssignmentId] = useState('');
  const [payInstallmentId, setPayInstallmentId] = useState('');
  const [payRupees, setPayRupees] = useState('');
  const [paying, setPaying] = useState(false);
  const [payMsg, setPayMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Profile form state
  const [profileForm, setProfileForm] = useState({
    fullName: '',
    contactNumber: '',
    alternateNumber: '',
    address: '',
    occupation: '',
    photoUrl: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  // Query form & thread state
  const [qCategory, setQCategory] = useState<ParentQueryCategory>('General');
  const [qSubject, setQSubject] = useState('');
  const [qDescription, setQDescription] = useState('');
  const [qFile, setQFile] = useState<File | null>(null);
  const [submittingQuery, setSubmittingQuery] = useState(false);
  const [queryFeedback, setQueryFeedback] = useState<string | null>(null);

  const [selectedQueryId, setSelectedQueryId] = useState<string | null>(null);
  const [queryMessages, setQueryMessages] = useState<QueryMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const loadParentData = useCallback(async () => {
    if (!user?.email || !parentAccount) return;
    setLoading(true);
    try {
      const email = user.email.toLowerCase();
      const studentIds = parentAccount.linkedStudentDocIds || [];
      const [studentsList, notList, evtList, qList, uNotifs, dLogs, prefs, gwStat] = await Promise.all([
        listLinkedStudentsByIds(studentIds),
        listPublishedNotices(),
        listPublishedEvents(),
        listQueriesForParent(email),
        listMyUserNotifications(email),
        listMyNotificationDeliveryLogs(email),
        loadMyNotificationPreferences(email),
        fetchGatewayStatusFromServer().catch(() => null),
      ]);

      setLinkedStudents(studentsList);
      setNotices(notList);
      setEvents(evtList);
      setQueries(qList);
      setNotifications(uNotifs);
      setDeliveryLogs(dLogs);
      setNotifPrefs(prefs);
      setGatewayStatus(gwStat);

      const resolvedIds = studentsList.map((s) => s.id);
      const classNames = Array.from(new Set(studentsList.map((s) => s.className).filter(Boolean)));

      const [enrList, attList, feeBundle, hwList, attFiles] = await Promise.all([
        listParentEnrollments(resolvedIds),
        listParentAttendanceRecords(resolvedIds),
        listParentFeeBundle(resolvedIds),
        listHomeworkForClasses(classNames, true),
        listAttachmentsForClasses(classNames),
      ]);

      setEnrollments(enrList);
      setAttendanceRecords(attList);
      setFeeAssignments(feeBundle.assignments);
      setFeeInstallments(feeBundle.installments);
      setFeePayments(feeBundle.payments);
      setFeeReceipts(feeBundle.receipts);
      setConcessions(feeBundle.concessions);
      setFeeReminders(feeBundle.reminders);
      setGatewayOrders(feeBundle.gatewayOrders);
      setHomeworkItems(hwList);
      setAttachments(attFiles);
    } finally {
      setLoading(false);
    }
  }, [user?.email, parentAccount]);

  useEffect(() => {
    if (authReady && canAccessParentPortal && parentAccount) {
      void loadParentData();
    }
  }, [authReady, canAccessParentPortal, parentAccount, loadParentData]);

  useEffect(() => {
    if (parentAccount) {
      setProfileForm({
        fullName: parentAccount.fullName || '',
        contactNumber: parentAccount.contactNumber || '',
        alternateNumber: parentAccount.alternateNumber || '',
        address: parentAccount.address || '',
        occupation: '',
        photoUrl: parentAccount.photoUrl || '',
      });
    }
  }, [parentAccount]);

  useEffect(() => {
    if (linkedStudents.length > 0 && !linkedStudents.some((s) => s.id === activeStudentId)) {
      setActiveStudentId(linkedStudents[0].id);
    }
  }, [linkedStudents, activeStudentId]);

  const activeChild = useMemo(
    () => linkedStudents.find((s) => s.id === activeStudentId) || linkedStudents[0] || null,
    [linkedStudents, activeStudentId],
  );

  // Scoped computed slices for activeChild
  const childAttendance = useMemo(
    () => attendanceRecords.filter((r) => r.studentDocId === activeChild?.id),
    [attendanceRecords, activeChild],
  );
  const childAssignments = useMemo(
    () => feeAssignments.filter((a) => a.studentDocId === activeChild?.id),
    [feeAssignments, activeChild],
  );
  const childInstallments = useMemo(
    () => feeInstallments.filter((i) => i.studentDocId === activeChild?.id),
    [feeInstallments, activeChild],
  );
  const childPayments = useMemo(
    () => feePayments.filter((p) => p.studentDocId === activeChild?.id),
    [feePayments, activeChild],
  );
  const childReceipts = useMemo(
    () => feeReceipts.filter((r) => r.studentDocId === activeChild?.id),
    [feeReceipts, activeChild],
  );
  const childConcessions = useMemo(
    () => concessions.filter((c) => c.studentDocId === activeChild?.id),
    [concessions, activeChild],
  );
  const childHomework = useMemo(
    () =>
      homeworkItems.filter(
        (h) =>
          h.className === activeChild?.className &&
          (h.sectionName === 'All' || !h.sectionName || h.sectionName === activeChild?.sectionName),
      ),
    [homeworkItems, activeChild],
  );

  useEffect(() => {
    if (childAssignments.length === 0) {
      setPayAssignmentId('');
      setPayInstallmentId('');
      setPayRupees('');
      return;
    }
    const openAssign = childAssignments.find((a) => a.outstandingPaise > 0) || childAssignments[0];
    setPayAssignmentId(openAssign.id);
    const openInst = childInstallments.find(
      (i) => i.assignmentId === openAssign.id && i.balancePaise > 0,
    );
    setPayInstallmentId(openInst?.id || '');
    setPayRupees(paiseToRupeesString(openInst ? openInst.balancePaise : openAssign.outstandingPaise));
  }, [childAssignments, childInstallments]);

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
      viewerRole: 'parent',
      viewerEmail: user.email,
    })
      .then(setQueryMessages)
      .catch(() => setQueryMessages([]));
  }, [selectedQuery, user?.email]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6] text-sm text-slate-600">
        Verifying Parent Portal session...
      </div>
    );
  }

  if (!user || !isParent || !parentAccount) {
    return <Navigate to="/portal/login?portal=parent" replace />;
  }

  // Monthly Attendance Calendar Grid Calculations
  const [calYearStr, calMonthStr] = attendanceMonth.split('-');
  const calYear = Number(calYearStr) || new Date().getFullYear();
  const calMonthIdx = (Number(calMonthStr) || 1) - 1;
  const daysInMonth = new Date(calYear, calMonthIdx + 1, 0).getDate();
  const firstWeekday = new Date(calYear, calMonthIdx, 1).getDay();

  const monthRecordsMap = new Map<string, AttendanceRecord>();
  childAttendance.forEach((r) => {
    if (r.attendanceDate.startsWith(attendanceMonth)) {
      monthRecordsMap.set(r.attendanceDate, r);
    }
  });

  const attPresent = childAttendance.filter((r) => r.status === 'present').length;
  const attLate = childAttendance.filter((r) => r.status === 'late').length;
  const attHalf = childAttendance.filter((r) => r.status === 'half_day').length;
  const attAbsent = childAttendance.filter((r) => r.status === 'absent').length;
  const attLeave = childAttendance.filter((r) => r.status === 'on_leave').length;
  const attTotal = childAttendance.length;
  const attRate =
    attTotal > 0 ? (((attPresent + attLate + attHalf * 0.5) / attTotal) * 100).toFixed(1) : '0.0';

  const totalPendingBalancePaise = sumPaise(childAssignments.map((a) => a.outstandingPaise));
  const nextDueInstallment = childInstallments.find((i) => i.balancePaise > 0) || null;
  const unreadNotifs = notifications.filter((n) => !n.isRead).length;

  const navItems: Array<{ id: ParentTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'profile', label: 'My Profile', icon: User },
    { id: 'children', label: 'My Children', icon: Users },
    { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
    { id: 'fees', label: 'Fee Structure & Dues', icon: CreditCard },
    { id: 'payments', label: 'Payment History', icon: Wallet },
    { id: 'receipts', label: 'Fee Receipts', icon: Receipt },
    { id: 'online-pay', label: 'Online Payment', icon: ShieldCheck },
    { id: 'homework', label: 'Homework', icon: BookOpen },
    { id: 'assignments', label: 'Assignments', icon: ClipboardList },
    { id: 'notices', label: 'School Notices', icon: FileText },
    { id: 'events', label: 'Events', icon: Calendar },
    { id: 'communication', label: 'Queries & Messages', icon: MessageSquare },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const handleOnlinePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetAssignment = childAssignments.find((a) => a.id === payAssignmentId);
    if (!targetAssignment) return;
    setPayMsg(null);
    const amountPaise = parseRupeesToPaise(payRupees);
    if (amountPaise <= 0 || amountPaise > targetAssignment.outstandingPaise) {
      setPayMsg({
        type: 'err',
        text: 'Enter a valid payment amount greater than zero and within outstanding balance.',
      });
      return;
    }

    setPaying(true);
    try {
      if (!gatewayStatus?.gatewayConfigured) {
        throw new Error(
          'Online payment gateway is not configured on this server yet (RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET). Please contact the school accounts office or pay at the counter.',
        );
      }

      const order = await createGatewayOrderFlow({
        assignment: targetAssignment,
        installmentId: payInstallmentId || undefined,
        amountPaise,
      });

      const loaded = await loadRazorpaySdk();
      if (!loaded || !window.Razorpay) {
        throw new Error('Unable to load Razorpay Checkout SDK in browser.');
      }

      await new Promise<void>((resolve, reject) => {
        const rzp = new window.Razorpay!({
          key: order.keyId,
          amount: order.amountPaise,
          currency: order.currency,
          name: settings.schoolName,
          description: `${targetAssignment.feeStructureName} (${targetAssignment.studentId})`,
          order_id: order.providerOrderId,
          prefill: {
            name: parentAccount.fullName,
            email: parentAccount.email,
            contact: parentAccount.contactNumber,
          },
          handler: async (response: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            try {
              const res = await verifyGatewayOrderAndRecordPayment({
                orderDocId: order.orderDocId,
                assignment: targetAssignment,
                installmentsForAssignment: childInstallments.filter(
                  (i) => i.assignmentId === targetAssignment.id,
                ),
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                expectedAmountPaise: order.amountPaise,
                targetInstallmentId: payInstallmentId || undefined,
              });
              setPreviewReceipt(res.receipt);
              setPayMsg({
                type: 'ok',
                text: `Payment verified and receipt ${res.receipt.receiptNumber} generated!`,
              });
              await loadParentData();
              resolve();
            } catch (err) {
              reject(err);
            }
          },
          modal: {
            ondismiss: () =>
              reject(new Error('Online checkout window was closed before completing payment.')),
          },
        });
        rzp.open();
      });
    } catch (err) {
      setPayMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to initiate online fee payment.',
      });
    } finally {
      setPaying(false);
    }
  };

  const renderAcademicItems = (itemType: 'homework' | 'assignment') => {
    const items = childHomework.filter((h) => h.itemType === itemType);
    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            {itemType === 'homework' ? 'Class Homework' : 'Class Assignments'}
          </h2>
          <p className="text-sm text-slate-600">
            {activeChild
              ? `Published ${itemType} for ${activeChild.fullName} (${activeChild.className} - Sec ${activeChild.sectionName})`
              : 'Select a child to review homework and study worksheets.'}
          </p>
        </div>

        {items.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
            No published {itemType} found for {activeChild?.className || 'this student'} yet.
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const itemAtts = attachments.filter((a) => a.homeworkId === item.id);
              return (
                <div key={item.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-[11px] text-[#9A6B2F]">
                        {item.subjectName} · {item.className} ({item.sectionName}) · By{' '}
                        {item.createdByName}
                      </p>
                      <h3 className="font-display text-lg font-semibold text-slate-900">
                        {item.title}
                      </h3>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                      Due: {item.dueDate}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                    {item.description}
                  </p>
                  {item.instructions && (
                    <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
                      <strong>Instructions:</strong> {item.instructions}
                    </p>
                  )}
                  {itemAtts.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {itemAtts.map((att) => (
                        <SecureAttachmentButton
                          key={att.id}
                          secureUrl={att.secureUrl}
                          fileName={att.fileName}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] flex">
      {/* Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-white border-r border-slate-200 shrink-0 print:hidden">
        <div className="h-16 px-5 border-b border-slate-200 flex items-center gap-2.5">
          <span className="w-7 h-7 rounded bg-[#162C4E] text-white font-display font-semibold text-xs flex items-center justify-center">
            {settings.shortName?.charAt(0) || 'P'}
          </span>
          <div className="min-w-0">
            <span className="font-display font-semibold text-sm text-slate-900 block truncate">
              Parent Portal
            </span>
            <span className="text-[10px] font-mono text-[#9A6B2F] block truncate">
              {linkedStudents.length} LINKED CHILD(REN)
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
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200">
          <button
            type="button"
            onClick={async () => {
              await signOut();
              navigate('/portal/login?portal=parent', { replace: true });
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
              <span className="font-display font-semibold text-sm text-slate-900">Parent Portal</span>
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
            {linkedStudents.length > 0 && (
              <div className="flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-[#162C4E] hidden sm:block" />
                <select
                  aria-label="Active child selector"
                  value={activeChild?.id || ''}
                  onChange={(e) => setActiveStudentId(e.target.value)}
                  className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-[#FAF9F6] text-slate-900"
                >
                  {linkedStudents.map((stu) => (
                    <option key={stu.id} value={stu.id}>
                      {stu.fullName} ({stu.className}-{stu.sectionName})
                    </option>
                  ))}
                </select>
              </div>
            )}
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
              Loading your family portal records...
            </div>
          ) : (
            <>
              {/* 1. DASHBOARD */}
              {activeTab === 'dashboard' && (
                <div className="space-y-6">
                  <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <SecurePortalImage
                        src={parentAccount.photoUrl}
                        alt={parentAccount.fullName}
                        fallbackText={parentAccount.fullName}
                        className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
                      />
                      <div>
                        <p className="font-mono text-xs text-[#9A6B2F]">
                          PARENT PORTAL · {parentAccount.contactVerified ? 'VERIFIED CONTACT' : 'ACTIVE ACCOUNT'}
                        </p>
                        <h1 className="font-display text-2xl font-semibold text-slate-900">
                          Welcome, {parentAccount.fullName}
                        </h1>
                        <p className="text-xs text-slate-600">
                          {activeChild
                            ? `Viewing Student: ${activeChild.fullName} (${activeChild.studentId}) · ${activeChild.className} Sec ${activeChild.sectionName}`
                            : 'No students linked to your parent profile yet.'}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {totalPendingBalancePaise > 0 && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('online-pay')}
                          className="px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg whitespace-nowrap"
                        >
                          Pay Fees Online ({formatPaise(totalPendingBalancePaise)})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveTab('communication')}
                        className="px-4 py-2 text-xs font-semibold border border-slate-300 bg-white text-slate-800 rounded-lg whitespace-nowrap"
                      >
                        Message School Office
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    {[
                      { label: 'Attendance Rate', value: `${attRate}%` },
                      { label: 'Fee Outstanding', value: formatPaise(totalPendingBalancePaise) },
                      {
                        label: 'Next Due Installment',
                        value: nextDueInstallment ? formatPaise(nextDueInstallment.balancePaise) : 'Cleared',
                      },
                      { label: 'Active Homework', value: childHomework.length },
                      {
                        label: 'Open Queries',
                        value: queries.filter((q) => q.status !== 'resolved' && q.status !== 'closed').length,
                      },
                      { label: 'Unread Alerts', value: unreadNotifs },
                    ].map((kpi) => (
                      <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
                        <p className="text-[11px] font-medium text-slate-500">{kpi.label}</p>
                        <p className="font-display text-xl font-semibold text-slate-900 mt-1 tabular-nums">
                          {kpi.value}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold text-sm text-slate-900">Recent Homework &amp; Tasks</h3>
                        <button
                          type="button"
                          onClick={() => setActiveTab('homework')}
                          className="text-xs font-semibold text-[#162C4E] hover:underline"
                        >
                          View All &rarr;
                        </button>
                      </div>
                      {childHomework.length === 0 ? (
                        <p className="text-xs text-slate-500">No published homework yet.</p>
                      ) : (
                        <div className="divide-y divide-slate-100 text-xs">
                          {childHomework.slice(0, 5).map((h) => (
                            <div key={h.id} className="py-2.5 flex items-center justify-between gap-2">
                              <div>
                                <p className="font-semibold text-slate-900">{h.title}</p>
                                <p className="text-slate-500">{h.subjectName}</p>
                              </div>
                              <span className="font-mono text-[11px] text-[#9A6B2F] tabular-nums">
                                Due {h.dueDate}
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
                          All Notices &rarr;
                        </button>
                      </div>
                      {notices.length === 0 ? (
                        <p className="text-xs text-slate-500">No active notices right now.</p>
                      ) : (
                        <div className="divide-y divide-slate-100 text-xs">
                          {notices.slice(0, 5).map((n) => (
                            <div key={n.id} className="py-2.5 flex items-center justify-between gap-2">
                              <p className="font-semibold text-slate-900 truncate">{n.title}</p>
                              <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                                {n.noticeDate}
                              </span>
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
                    <h2 className="font-display text-2xl font-semibold text-slate-900">
                      My Guardian Profile
                    </h2>
                    <p className="text-sm text-slate-600">
                      Review verified school records and keep your emergency contact details up to date.
                    </p>
                  </div>

                  {profileMsg && (
                    <p className="text-xs bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-2.5 rounded-xl">
                      {profileMsg}
                    </p>
                  )}

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setSavingProfile(true);
                      setProfileMsg(null);
                      try {
                        await updateMyParentProfile({
                          parentAccount,
                          ...profileForm,
                        });
                        await refreshRole();
                        setProfileMsg('Parent profile updated successfully.');
                      } finally {
                        setSavingProfile(false);
                      }
                    }}
                    className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
                      <div className="flex items-center gap-4">
                        <SecurePortalImage
                          src={profileForm.photoUrl || parentAccount.photoUrl}
                          alt={parentAccount.fullName}
                          fallbackText={parentAccount.fullName}
                          className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                        <div>
                          <p className="font-mono text-xs text-[#9A6B2F]">{parentAccount.email}</p>
                          <h3 className="font-display text-xl font-semibold text-slate-900">
                            {parentAccount.fullName}
                          </h3>
                          <p className="text-xs text-slate-600">
                            Contact Verification:{' '}
                            <strong className={parentAccount.contactVerified ? 'text-emerald-700' : 'text-amber-700'}>
                              {parentAccount.contactVerified ? 'Verified' : 'Pending Verification'}
                            </strong>
                          </p>
                        </div>
                      </div>
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Photo</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            const res = await uploadPortalFile('parent-photo', f);
                            setProfileForm((prev) => ({ ...prev, photoUrl: res.secureUrl }));
                          }}
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Full Name</label>
                        <input
                          type="text"
                          required
                          value={profileForm.fullName}
                          onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Primary Phone</label>
                        <input
                          type="text"
                          required
                          value={profileForm.contactNumber}
                          onChange={(e) =>
                            setProfileForm({ ...profileForm, contactNumber: e.target.value })
                          }
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Alternate Phone</label>
                        <input
                          type="text"
                          value={profileForm.alternateNumber}
                          onChange={(e) =>
                            setProfileForm({ ...profileForm, alternateNumber: e.target.value })
                          }
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Occupation</label>
                        <input
                          type="text"
                          value={profileForm.occupation}
                          onChange={(e) =>
                            setProfileForm({ ...profileForm, occupation: e.target.value })
                          }
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-slate-700 mb-1">Residential Address</label>
                        <input
                          type="text"
                          required
                          value={profileForm.address}
                          onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="px-5 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
                    >
                      {savingProfile ? 'Saving...' : 'Save Contact Updates'}
                    </button>
                  </form>
                </div>
              )}

              {/* 3. MY CHILDREN */}
              {activeTab === 'children' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="font-display text-2xl font-semibold text-slate-900">My Children</h2>
                      <p className="text-sm text-slate-600">
                        Verified student profile, academic placement, attendance summary, and fee ledger snapshot.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setQCategory('Student Information');
                        setQSubject(`Profile Update Request — ${activeChild?.studentId || ''}`);
                        setActiveTab('communication');
                      }}
                      className="px-4 py-2 text-xs font-semibold border border-slate-300 bg-white rounded-lg hover:bg-slate-50"
                    >
                      Request Profile Correction
                    </button>
                  </div>

                  {linkedStudents.length > 1 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {linkedStudents.map((stu) => (
                        <button
                          key={stu.id}
                          type="button"
                          onClick={() => setActiveStudentId(stu.id)}
                          className={`text-left p-4 rounded-xl border transition-colors ${
                            activeChild?.id === stu.id
                              ? 'bg-[#162C4E] text-white border-[#162C4E]'
                              : 'bg-white border-slate-200 text-slate-900 hover:bg-slate-50'
                          }`}
                        >
                          <p className="font-mono text-[11px] opacity-80">{stu.studentId}</p>
                          <p className="font-semibold text-sm">{stu.fullName}</p>
                          <p className="text-xs opacity-90">
                            {stu.className} - Sec {stu.sectionName}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}

                  {activeChild ? (
                    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg w-fit text-xs">
                        {(
                          [
                            ['personal', 'Personal Details'],
                            ['academic', 'Academic & Enrollment'],
                            ['attendance', 'Attendance Overview'],
                            ['fees', 'Fee Summary'],
                          ] as const
                        ).map(([k, label]) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => setChildDetailTab(k)}
                            className={`px-3.5 py-1.5 font-semibold rounded-md ${
                              childDetailTab === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>

                      {childDetailTab === 'personal' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                          <div>
                            <p className="text-slate-500">Student Name</p>
                            <p className="font-semibold text-slate-900 mt-0.5">{activeChild.fullName}</p>
                          </div>
                          <div>
                            <p className="text-slate-500">Student ID &amp; Admission #</p>
                            <p className="font-mono font-semibold text-slate-900 mt-0.5">
                              {activeChild.studentId} / {activeChild.admissionNumber}
                            </p>
                          </div>
                          <div>
                            <p className="text-slate-500">Date of Birth &amp; Gender</p>
                            <p className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                              {activeChild.dateOfBirth} · {activeChild.gender}
                            </p>
                          </div>
                          <div>
                            <p className="text-slate-500">Blood Group</p>
                            <p className="font-semibold text-slate-900 mt-0.5">
                              {activeChild.bloodGroup || 'Not recorded'}
                            </p>
                          </div>
                          <div>
                            <p className="text-slate-500">Parent / Guardian Names</p>
                            <p className="font-semibold text-slate-900 mt-0.5">
                              {activeChild.fatherName} / {activeChild.motherName}
                            </p>
                          </div>
                          <div>
                            <p className="text-slate-500">Emergency Contact</p>
                            <p className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                              {activeChild.emergencyContact || activeChild.parentPhone}
                            </p>
                          </div>
                        </div>
                      )}

                      {childDetailTab === 'academic' && (
                        <div className="space-y-4 text-xs">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div>
                              <p className="text-slate-500">Current Class &amp; Section</p>
                              <p className="font-semibold text-slate-900 mt-0.5">
                                {activeChild.className} — Section {activeChild.sectionName}
                              </p>
                            </div>
                            <div>
                              <p className="text-slate-500">Academic Session</p>
                              <p className="font-semibold text-slate-900 mt-0.5">{activeChild.academicSession}</p>
                            </div>
                            <div>
                              <p className="text-slate-500">Roll Number</p>
                              <p className="font-mono font-semibold text-slate-900 mt-0.5">
                                {activeChild.rollNumber || 'Pending assignment'}
                              </p>
                            </div>
                          </div>
                          <div className="border-t border-slate-200 pt-3">
                            <p className="font-semibold text-slate-700 mb-2">Enrollment History</p>
                            {enrollments
                              .filter((e) => e.studentDocId === activeChild.id)
                              .map((e) => (
                                <div key={e.id} className="py-1.5 flex justify-between border-b border-slate-100">
                                  <span>
                                    {e.academicSession} — {e.className} Sec {e.sectionName}
                                  </span>
                                  <span className="uppercase font-semibold text-emerald-700">
                                    {e.enrollmentStatus}
                                  </span>
                                </div>
                              ))}
                          </div>
                        </div>
                      )}

                      {childDetailTab === 'attendance' && (
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                          <div className="border border-slate-200 rounded-lg p-3">
                            <p className="text-slate-500">Attendance Rate</p>
                            <p className="font-display text-xl font-semibold text-[#162C4E] mt-1">{attRate}%</p>
                          </div>
                          <div className="border border-slate-200 rounded-lg p-3">
                            <p className="text-slate-500">Present</p>
                            <p className="font-display text-xl font-semibold text-emerald-700 mt-1">{attPresent}</p>
                          </div>
                          <div className="border border-slate-200 rounded-lg p-3">
                            <p className="text-slate-500">Absent</p>
                            <p className="font-display text-xl font-semibold text-red-700 mt-1">{attAbsent}</p>
                          </div>
                          <div className="border border-slate-200 rounded-lg p-3">
                            <p className="text-slate-500">Late</p>
                            <p className="font-display text-xl font-semibold text-amber-700 mt-1">{attLate}</p>
                          </div>
                          <div className="border border-slate-200 rounded-lg p-3">
                            <p className="text-slate-500">On Leave</p>
                            <p className="font-display text-xl font-semibold text-slate-700 mt-1">{attLeave}</p>
                          </div>
                        </div>
                      )}

                      {childDetailTab === 'fees' && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                          <div className="border border-slate-200 rounded-lg p-3">
                            <p className="text-slate-500">Total Net Fee</p>
                            <p className="font-display text-xl font-semibold text-slate-900 mt-1 tabular-nums">
                              {formatPaise(sumPaise(childAssignments.map((a) => a.netPayablePaise)))}
                            </p>
                          </div>
                          <div className="border border-slate-200 rounded-lg p-3">
                            <p className="text-slate-500">Total Paid</p>
                            <p className="font-display text-xl font-semibold text-emerald-700 mt-1 tabular-nums">
                              {formatPaise(sumPaise(childAssignments.map((a) => a.paidPaise)))}
                            </p>
                          </div>
                          <div className="border border-slate-200 rounded-lg p-3">
                            <p className="text-slate-500">Balance Due</p>
                            <p className="font-display text-xl font-semibold text-red-700 mt-1 tabular-nums">
                              {formatPaise(totalPendingBalancePaise)}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                      No children linked to your account. Contact school admissions to link your student ID.
                    </div>
                  )}
                </div>
              )}

              {/* 4. INTERACTIVE MONTHLY ATTENDANCE CALENDAR & HISTORY */}
              {activeTab === 'attendance' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="font-display text-2xl font-semibold text-slate-900">
                        Student Attendance Calendar
                      </h2>
                      <p className="text-sm text-slate-600">
                        {activeChild
                          ? `Monthly attendance view for ${activeChild.fullName} (${activeChild.className} - Sec ${activeChild.sectionName})`
                          : 'Select a child to review attendance.'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <input
                        type="month"
                        value={attendanceMonth}
                        onChange={(e) => {
                          setAttendanceMonth(e.target.value);
                          setSelectedDayRecord(null);
                        }}
                        className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setQCategory('Attendance');
                          setQSubject(`Attendance Discrepancy Inquiry — ${attendanceMonth}`);
                          setActiveTab('communication');
                        }}
                        className="px-3.5 py-1.5 text-xs font-semibold border border-slate-300 bg-white rounded-lg hover:bg-slate-50 whitespace-nowrap"
                      >
                        Report Discrepancy
                      </button>
                    </div>
                  </div>

                  {/* Summary Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                    {[
                      { label: 'Rate', value: `${attRate}%` },
                      { label: 'Present', value: attPresent },
                      { label: 'Absent', value: attAbsent },
                      { label: 'Late', value: attLate },
                      { label: 'Half Day', value: attHalf },
                      { label: 'On Leave', value: attLeave },
                    ].map((s) => (
                      <div key={s.label} className="bg-white border border-slate-200 rounded-xl p-3.5">
                        <p className="text-[11px] text-slate-500">{s.label}</p>
                        <p className="font-display text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
                          {s.value}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Monthly Calendar Grid */}
                  <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-semibold text-sm text-slate-900">
                        Calendar View — {attendanceMonth}
                      </h3>
                      <div className="flex flex-wrap gap-2 text-[11px]">
                        {(Object.keys(ATT_STATUS_LABEL) as AttendanceStatus[]).map((st) => (
                          <span key={st} className={`px-2 py-0.5 border rounded font-medium ${ATT_CELL_STYLE[st]}`}>
                            {ATT_STATUS_LABEL[st]}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-slate-500">
                      {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                        <div key={d} className="py-1">
                          {d}
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-7 gap-1.5">
                      {Array.from({ length: firstWeekday }).map((_, i) => (
                        <div key={`empty-${i}`} className="h-16 rounded-lg bg-slate-50/60" />
                      ))}
                      {Array.from({ length: daysInMonth }).map((_, idx) => {
                        const dayNum = idx + 1;
                        const dateStr = `${attendanceMonth}-${String(dayNum).padStart(2, '0')}`;
                        const rec = monthRecordsMap.get(dateStr);
                        return (
                          <button
                            key={dateStr}
                            type="button"
                            onClick={() => setSelectedDayRecord(rec || null)}
                            className={`h-16 rounded-lg border p-1.5 text-left flex flex-col justify-between transition-colors ${
                              rec
                                ? ATT_CELL_STYLE[rec.status]
                                : 'bg-white border-slate-200 text-slate-400'
                            }`}
                          >
                            <span className="font-mono text-xs font-semibold tabular-nums">{dayNum}</span>
                            <span className="text-[10px] font-semibold truncate">
                              {rec ? ATT_STATUS_LABEL[rec.status] : '—'}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {selectedDayRecord && (
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs flex flex-wrap justify-between gap-2">
                        <span>
                          <strong>{selectedDayRecord.attendanceDate}:</strong>{' '}
                          {ATT_STATUS_LABEL[selectedDayRecord.status]}
                          {selectedDayRecord.remarks ? ` — ${selectedDayRecord.remarks}` : ''}
                        </span>
                        <span className="text-slate-500">Marked by {selectedDayRecord.markedByEmail}</span>
                      </div>
                    )}
                  </div>

                  {/* Chronological Log Table */}
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
                      <h3 className="font-semibold text-sm text-slate-900">
                        Attendance History Log ({childAttendance.length})
                      </h3>
                    </div>
                    <div className="overflow-x-auto max-h-80 overflow-y-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 bg-slate-50">
                          <tr>
                            <th className="py-2.5 px-4 font-semibold">Date</th>
                            <th className="py-2.5 px-4 font-semibold">Status</th>
                            <th className="py-2.5 px-4 font-semibold">Remarks</th>
                            <th className="py-2.5 px-4 font-semibold">Class</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {childAttendance.map((r) => (
                            <tr key={r.id}>
                              <td className="py-2.5 px-4 font-mono tabular-nums">{r.attendanceDate}</td>
                              <td className="py-2.5 px-4 font-semibold">{ATT_STATUS_LABEL[r.status]}</td>
                              <td className="py-2.5 px-4 text-slate-600">{r.remarks || '—'}</td>
                              <td className="py-2.5 px-4 text-slate-600">
                                {r.className} - Sec {r.sectionName}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* 5. FEE STRUCTURE & INSTALLMENT SCHEDULE */}
              {activeTab === 'fees' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-slate-900">
                      Fee Structure &amp; Installment Schedule
                    </h2>
                    <p className="text-sm text-slate-600">
                      Assigned fee breakdown, approved concessions, and upcoming or overdue installment due dates.
                    </p>
                  </div>

                  {childAssignments.length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                      No fee structures assigned to {activeChild?.fullName || 'this student'} yet.
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {childAssignments.map((a) => (
                          <div key={a.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                            <div className="flex items-start justify-between">
                              <div>
                                <p className="font-mono text-[11px] text-[#9A6B2F]">{a.academicSession}</p>
                                <h3 className="font-display text-lg font-semibold text-slate-900">
                                  {a.feeStructureName}
                                </h3>
                              </div>
                              <span className="text-xs font-semibold uppercase text-slate-700">
                                {a.status.replace('_', ' ')}
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs border-t border-slate-100 pt-3 tabular-nums">
                              <p className="text-slate-600">
                                Assigned Fee: <strong>{formatPaise(a.totalAssignedPaise)}</strong>
                              </p>
                              <p className="text-slate-600">
                                Concessions: <strong>{formatPaise(a.discountPaise)}</strong>
                              </p>
                              <p className="text-slate-600">
                                Late Fees: <strong>{formatPaise(a.lateFeePaise)}</strong>
                              </p>
                              <p className="text-emerald-700">
                                Paid: <strong>{formatPaise(a.paidPaise)}</strong>
                              </p>
                              <p className="text-red-700 col-span-2 text-sm">
                                Outstanding Balance: <strong>{formatPaise(a.outstandingPaise)}</strong>
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>

                      {childConcessions.length > 0 && (
                        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
                          <h3 className="font-semibold text-slate-900">Concessions &amp; Scholarships</h3>
                          {childConcessions.map((c) => (
                            <div key={c.id} className="flex justify-between py-1 border-b border-slate-100">
                              <span>
                                {c.discountName} ({c.status.replace('_', ' ')})
                              </span>
                              <span className="font-mono font-semibold tabular-nums">
                                {formatPaise(c.amountPaise)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
                          <h3 className="font-semibold text-sm text-slate-900">Installment Schedule</h3>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-50">
                              <tr>
                                <th className="py-2.5 px-4 font-semibold">Installment</th>
                                <th className="py-2.5 px-4 font-semibold">Due Date</th>
                                <th className="py-2.5 px-4 font-semibold text-right">Amount</th>
                                <th className="py-2.5 px-4 font-semibold text-right">Late Fee</th>
                                <th className="py-2.5 px-4 font-semibold text-right">Paid</th>
                                <th className="py-2.5 px-4 font-semibold text-right">Balance</th>
                                <th className="py-2.5 px-4 font-semibold">Status</th>
                                <th className="py-2.5 px-4 font-semibold text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {childInstallments.map((inst) => (
                                <tr key={inst.id}>
                                  <td className="py-2.5 px-4 font-semibold text-slate-900">
                                    {inst.installmentName}
                                  </td>
                                  <td className="py-2.5 px-4 font-mono tabular-nums">{inst.dueDate}</td>
                                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                                    {formatPaise(inst.amountPaise)}
                                  </td>
                                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                                    {formatPaise(inst.lateFeePaise)}
                                  </td>
                                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700">
                                    {formatPaise(inst.paidPaise)}
                                  </td>
                                  <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                                    {formatPaise(inst.balancePaise)}
                                  </td>
                                  <td className="py-2.5 px-4 uppercase font-semibold">{inst.status}</td>
                                  <td className="py-2.5 px-4 text-right">
                                    {inst.balancePaise > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setPayAssignmentId(inst.assignmentId);
                                          setPayInstallmentId(inst.id);
                                          setPayRupees(paiseToRupeesString(inst.balancePaise));
                                          setActiveTab('online-pay');
                                        }}
                                        className="text-xs font-semibold text-[#162C4E] hover:underline"
                                      >
                                        Pay Now &rarr;
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* 6. PAYMENT HISTORY */}
              {activeTab === 'payments' && (
                <div className="space-y-6">
                  <h2 className="font-display text-2xl font-semibold text-slate-900">
                    Fee Payment History
                  </h2>
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    {childPayments.length === 0 ? (
                      <p className="p-8 text-center text-sm text-slate-500">
                        No fee payments recorded for {activeChild?.fullName || 'this student'} yet.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                            <tr>
                              <th className="py-3 px-4 font-semibold">Payment Code</th>
                              <th className="py-3 px-4 font-semibold">Date</th>
                              <th className="py-3 px-4 font-semibold">Mode</th>
                              <th className="py-3 px-4 font-semibold">Reference</th>
                              <th className="py-3 px-4 font-semibold text-right">Amount</th>
                              <th className="py-3 px-4 font-semibold">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {childPayments.map((p) => (
                              <tr key={p.id}>
                                <td className="py-3 px-4 font-mono font-semibold text-[#162C4E]">
                                  {p.paymentCode}
                                </td>
                                <td className="py-3 px-4 font-mono tabular-nums">{p.paymentDate}</td>
                                <td className="py-3 px-4 uppercase">{p.paymentMethod.replace('_', ' ')}</td>
                                <td className="py-3 px-4 font-mono">{p.transactionRef || '—'}</td>
                                <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-emerald-700">
                                  {formatPaise(p.amountPaise)}
                                </td>
                                <td className="py-3 px-4 uppercase font-semibold">{p.status}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {feeReminders.filter((r) => r.studentDocId === activeChild?.id).length > 0 && (
                    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
                      <h3 className="font-semibold text-slate-900">Fee Reminders Sent</h3>
                      {feeReminders
                        .filter((r) => r.studentDocId === activeChild?.id)
                        .map((rem) => (
                          <p key={rem.id} className="text-slate-600">
                            [{rem.channel}] {rem.message}
                          </p>
                        ))}
                    </div>
                  )}
                </div>
              )}

              {/* 7. OFFICIAL FEE RECEIPTS */}
              {activeTab === 'receipts' && (
                <div className="space-y-6">
                  <h2 className="font-display text-2xl font-semibold text-slate-900">
                    Download &amp; Print Official Receipts
                  </h2>
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    {childReceipts.length === 0 ? (
                      <p className="p-8 text-center text-sm text-slate-500">
                        No official receipts generated yet.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                            <tr>
                              <th className="py-3 px-4 font-semibold">Receipt #</th>
                              <th className="py-3 px-4 font-semibold">Date</th>
                              <th className="py-3 px-4 font-semibold">Particulars</th>
                              <th className="py-3 px-4 font-semibold text-right">Amount Paid</th>
                              <th className="py-3 px-4 font-semibold text-right">Print / PDF</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {childReceipts.map((rcpt) => (
                              <tr key={rcpt.id}>
                                <td className="py-3 px-4 font-mono font-semibold text-[#162C4E]">
                                  {rcpt.receiptNumber}
                                </td>
                                <td className="py-3 px-4 font-mono tabular-nums">{rcpt.paymentDate}</td>
                                <td className="py-3 px-4 text-slate-700">{rcpt.feeCategorySummary}</td>
                                <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-emerald-700">
                                  {formatPaise(rcpt.amountPaise)}
                                </td>
                                <td className="py-3 px-4 text-right">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewReceipt(rcpt)}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#162C4E] hover:underline"
                                  >
                                    <Printer className="w-3.5 h-3.5" />
                                    <span>View / Print PDF</span>
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 8. ONLINE FEE PAYMENT */}
              {activeTab === 'online-pay' && (
                <div className="space-y-6 max-w-2xl">
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-slate-900">
                      Online Fee Payment
                    </h2>
                    <p className="text-sm text-slate-600">
                      Pay school fees securely via Razorpay Checkout with automatic HMAC signature verification and instant receipt generation.
                    </p>
                  </div>

                  <div
                    className={`rounded-xl border p-4 text-xs flex items-start gap-2.5 ${
                      gatewayStatus?.gatewayConfigured
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                        : 'bg-amber-50 border-amber-200 text-amber-950'
                    }`}
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">
                        {gatewayStatus?.gatewayConfigured
                          ? `Razorpay Gateway Ready (${gatewayStatus.testMode ? 'Test Mode' : 'Live Mode'})`
                          : 'Online Gateway Credentials Not Configured on Server'}
                      </p>
                      <p className="mt-0.5">
                        {gatewayStatus?.gatewayConfigured
                          ? 'Every payment order is verified server-side via HMAC-SHA256 before posting to your student fee ledger.'
                          : 'Configure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in server environment variables to enable live Razorpay Checkout, or contact the school accounts counter.'}
                      </p>
                    </div>
                  </div>

                  {payMsg && (
                    <div
                      className={`p-4 rounded-xl border text-xs flex items-center gap-2 ${
                        payMsg.type === 'ok'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-red-50 border-red-200 text-red-900'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{payMsg.text}</span>
                    </div>
                  )}

                  {childAssignments.filter((a) => a.outstandingPaise > 0).length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
                      All assigned fees for {activeChild?.fullName || 'this student'} are fully paid!
                    </div>
                  ) : (
                    <form
                      onSubmit={handleOnlinePayment}
                      className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs"
                    >
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Select Fee Plan
                        </label>
                        <select
                          value={payAssignmentId}
                          onChange={(e) => setPayAssignmentId(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                        >
                          {childAssignments
                            .filter((a) => a.outstandingPaise > 0)
                            .map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.feeStructureName} ({a.academicSession}) — Balance:{' '}
                                {formatPaise(a.outstandingPaise)}
                              </option>
                            ))}
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Installment (Optional Target)
                        </label>
                        <select
                          value={payInstallmentId}
                          onChange={(e) => {
                            const id = e.target.value;
                            setPayInstallmentId(id);
                            const found = childInstallments.find((i) => i.id === id);
                            if (found) setPayRupees(paiseToRupeesString(found.balancePaise));
                          }}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="">Auto-allocate from oldest due installment</option>
                          {childInstallments
                            .filter((i) => i.assignmentId === payAssignmentId && i.balancePaise > 0)
                            .map((i) => (
                              <option key={i.id} value={i.id}>
                                {i.installmentName} (Due {i.dueDate}) — {formatPaise(i.balancePaise)}
                              </option>
                            ))}
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Payment Amount (INR)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="1"
                          required
                          value={payRupees}
                          onChange={(e) => setPayRupees(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={paying || !gatewayStatus?.gatewayConfigured}
                        className="w-full py-2.5 font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-50"
                      >
                        {paying ? 'Launching Secure Checkout...' : 'Proceed to Razorpay Checkout'}
                      </button>
                    </form>
                  )}

                  {gatewayOrders.length > 0 && (
                    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
                      <h3 className="font-semibold text-slate-900">Your Online Order Attempts</h3>
                      {gatewayOrders.slice(0, 6).map((ord) => (
                        <div key={ord.id} className="flex justify-between py-1.5 border-b border-slate-100">
                          <span className="font-mono">
                            {ord.orderCode} ({ord.studentName})
                          </span>
                          <span className="tabular-nums">
                            {formatPaise(ord.amountPaise)} · <strong className="uppercase">{ord.status}</strong>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 9 & 10. HOMEWORK & ASSIGNMENTS */}
              {activeTab === 'homework' && renderAcademicItems('homework')}
              {activeTab === 'assignments' && renderAcademicItems('assignment')}

              {/* 11. NOTICES */}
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

              {/* 12. EVENTS */}
              {activeTab === 'events' && (
                <div className="space-y-6">
                  <h2 className="font-display text-2xl font-semibold text-slate-900">
                    Upcoming School Events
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

              {/* 13. COMMUNICATION & QUERIES */}
              {activeTab === 'communication' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-slate-900">
                      Parent Communication &amp; Support Queries
                    </h2>
                    <p className="text-sm text-slate-600">
                      Submit structured queries regarding academics, attendance, fees, transport, or student details and track faculty responses.
                    </p>
                  </div>

                  {queryFeedback && (
                    <p className="text-xs bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-2.5 rounded-xl">
                      {queryFeedback}
                    </p>
                  )}

                  {activeChild && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setSubmittingQuery(true);
                        setQueryFeedback(null);
                        try {
                          const created = await createParentQuery({
                            parentAccount,
                            student: activeChild,
                            category: qCategory,
                            subject: qSubject,
                            description: qDescription,
                            attachmentFile: qFile,
                          });
                          setQSubject('');
                          setQDescription('');
                          setQFile(null);
                          setSelectedQueryId(created.id);
                          setQueryFeedback(
                            `Submitted query ${created.queryCode}. School administration will review and respond shortly.`,
                          );
                          await loadParentData();
                        } finally {
                          setSubmittingQuery(false);
                        }
                      }}
                      className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs"
                    >
                      <h3 className="font-semibold text-sm text-slate-900">Submit a New Query</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Category</label>
                          <select
                            value={qCategory}
                            onChange={(e) => setQCategory(e.target.value as ParentQueryCategory)}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                          >
                            {QUERY_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block font-semibold text-slate-700 mb-1">Subject *</label>
                          <input
                            type="text"
                            required
                            value={qSubject}
                            onChange={(e) => setQSubject(e.target.value)}
                            placeholder="Brief summary of your request or question..."
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Details *</label>
                        <textarea
                          rows={3}
                          required
                          value={qDescription}
                          onChange={(e) => setQDescription(e.target.value)}
                          placeholder="Provide dates, installment reference, or student details..."
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <input
                          type="file"
                          accept=".pdf,image/jpeg,image/png,image/webp"
                          onChange={(e) => setQFile(e.target.files?.[0] || null)}
                          className="text-xs text-slate-600"
                        />
                        <button
                          type="submit"
                          disabled={submittingQuery}
                          className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-50"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>{submittingQuery ? 'Submitting...' : 'Submit Query'}</span>
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Existing Queries & Thread */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 max-h-[540px] overflow-y-auto">
                      {queries.length === 0 ? (
                        <p className="p-8 text-center text-sm text-slate-500">
                          You have not submitted any queries yet.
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
                            <div className="flex justify-between text-[11px]">
                              <span className="font-mono font-semibold text-[#9A6B2F]">
                                {q.queryCode} · {q.category}
                              </span>
                              <span className="uppercase font-semibold text-slate-700">
                                {q.status.replace('_', ' ')}
                              </span>
                            </div>
                            <p className="font-semibold text-sm text-slate-900">{q.subject}</p>
                            <p className="text-xs text-slate-600">{q.studentName}</p>
                          </button>
                        ))
                      )}
                    </div>

                    <div className="lg:col-span-7">
                      {selectedQuery ? (
                        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                          <div className="border-b border-slate-200 pb-3">
                            <p className="font-mono text-xs text-[#9A6B2F]">
                              {selectedQuery.queryCode} · {selectedQuery.category} ·{' '}
                              {selectedQuery.status.replace('_', ' ').toUpperCase()}
                            </p>
                            <h3 className="font-display text-xl font-semibold text-slate-900">
                              {selectedQuery.subject}
                            </h3>
                            {selectedQuery.assignedToName && (
                              <p className="text-xs text-slate-500 mt-0.5">
                                Assigned to: {selectedQuery.assignedToName}
                              </p>
                            )}
                          </div>

                          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs space-y-2">
                            <p className="whitespace-pre-wrap text-slate-800">{selectedQuery.description}</p>
                            {selectedQuery.attachmentSecureUrl && (
                              <SecureAttachmentButton
                                secureUrl={selectedQuery.attachmentSecureUrl}
                                fileName={selectedQuery.attachmentFileName || 'attachment'}
                              />
                            )}
                          </div>

                          <div className="space-y-2 max-h-60 overflow-y-auto">
                            {queryMessages.map((m) => (
                              <div
                                key={m.id}
                                className={`p-3 rounded-lg border text-xs ${
                                  m.senderRole === 'parent'
                                    ? 'bg-white border-slate-200'
                                    : 'bg-[#FAF9F6] border-[#9A6B2F]/30'
                                }`}
                              >
                                <div className="flex justify-between font-semibold mb-1">
                                  <span>
                                    {m.senderName} ({m.senderRole})
                                  </span>
                                </div>
                                <p className="text-slate-700 whitespace-pre-wrap">{m.message}</p>
                              </div>
                            ))}
                          </div>

                          {selectedQuery.status !== 'closed' && (
                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                if (!replyText.trim() || !user.email) return;
                                setSendingReply(true);
                                try {
                                  await addQueryReply({
                                    queryItem: selectedQuery,
                                    senderRole: 'parent',
                                    senderName: parentAccount.fullName,
                                    message: replyText,
                                  });
                                  setReplyText('');
                                  const msgs = await listQueryMessages({
                                    queryId: selectedQuery.id,
                                    viewerRole: 'parent',
                                    viewerEmail: user.email,
                                  });
                                  setQueryMessages(msgs);
                                  await loadParentData();
                                } finally {
                                  setSendingReply(false);
                                }
                              }}
                              className="space-y-2"
                            >
                              <textarea
                                rows={2}
                                required
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder="Add a follow-up message..."
                                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                              />
                              <button
                                type="submit"
                                disabled={sendingReply || !replyText.trim()}
                                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>{sendingReply ? 'Sending...' : 'Send Reply'}</span>
                              </button>
                            </form>
                          )}
                        </div>
                      ) : (
                        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                          Select a query to view responses or submit a new enquiry above.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* 14A. NOTIFICATIONS */}
              {activeTab === 'notifications' && (
                <div className="space-y-6">
                  <h2 className="font-display text-2xl font-semibold text-slate-900">
                    Notification Center
                  </h2>
                  <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <p className="p-8 text-center text-sm text-slate-500">
                        No unread notifications in your Parent Portal inbox.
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
                                await loadParentData();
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
                    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
                      <h3 className="font-semibold uppercase tracking-wider text-slate-500 text-[11px]">
                        Channel Delivery Log
                      </h3>
                      {deliveryLogs.slice(0, 6).map((d) => (
                        <p key={d.id} className="text-slate-600">
                          [{d.channel}] {d.eventType} — {d.status}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 14B. SETTINGS */}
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
                          ['inAppEnabled', 'In-App Parent Portal Notifications'],
                          ['emailEnabled', 'Email Notifications'],
                          ['smsEnabled', 'SMS Alerts'],
                          ['whatsappEnabled', 'WhatsApp Updates'],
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
                          ['attendanceAlertsEnabled', 'Daily Attendance & Absence Alerts'],
                          ['feeRemindersEnabled', 'Fee Installment Due Reminders & Receipts'],
                          ['homeworkAlertsEnabled', 'New Homework & Class Assignments'],
                          ['queryRepliesEnabled', 'Faculty Replies to Queries'],
                          ['noticesEnabled', 'School Notices & Circulars'],
                          ['eventsEnabled', 'Upcoming School Events'],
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
                          setProfileMsg('Notification preferences saved.');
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

      {previewReceipt && (
        <OfficialReceiptModal
          receipt={previewReceipt}
          schoolSettings={settings}
          onClose={() => setPreviewReceipt(null)}
        />
      )}
    </div>
  );
}
