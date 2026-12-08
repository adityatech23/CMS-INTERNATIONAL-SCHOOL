import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Download,
  FileCheck2,
  MessageSquarePlus,
  Search,
  Settings2,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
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
  SchoolClass,
  SchoolSection,
  StaffInvite,
} from '../../types/cms';
import { adminDeleteDoc } from '../../services/cmsService';
import {
  addEnquiryFollowup,
  addEnquiryNote,
  convertApplicationToStudent,
  reviewAdmissionApplication,
  saveAdmissionSettings,
  toggleApplicationDocVerified,
  updateEnquiryWorkflow,
  updateFollowupStatus,
} from '../../services/phase2Service';
import { exportRowsToCsv } from '../../lib/exportUtils';
import { ProtectedDocumentButton } from './ProtectedDocumentViewer';
import { HorizontalBarChart, MonthlyTrendChart } from './Phase2Charts';

export function formatRecordDate(item: { submittedDate?: string; createdAt?: unknown }): string {
  if (item.submittedDate) return item.submittedDate;
  const ts = item.createdAt as { toDate?: () => Date } | undefined;
  if (ts && typeof ts.toDate === 'function') {
    return ts.toDate().toISOString().split('T')[0];
  }
  return new Date().toISOString().split('T')[0];
}

const ENQUIRY_STATUS_OPTIONS: Array<{ value: AdmissionEnquiryStatus; label: string }> = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'followup_required', label: 'Follow-up Required' },
  { value: 'application_sent', label: 'Application Sent' },
  { value: 'application_received', label: 'Application Received' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'converted_to_student', label: 'Converted to Student' },
  { value: 'archived', label: 'Archived' },
];

const STATUS_LABEL_MAP: Record<string, string> = {
  new: 'New',
  contacted: 'Contacted',
  followup_required: 'Follow-up Required',
  application_sent: 'Application Sent',
  application_received: 'Application Received',
  under_review: 'Under Review',
  approved: 'Approved',
  rejected: 'Rejected',
  converted_to_student: 'Converted to Student',
  shortlisted: 'Shortlisted',
  enrolled: 'Enrolled',
  archived: 'Archived',
  submitted: 'Submitted',
  documents_pending: 'Documents Pending',
  converted: 'Converted to Student',
};

export function AdmissionDashboardModule({
  enquiries,
  applications,
  followups,
  onNavigate,
}: {
  enquiries: AdmissionEnquiry[];
  applications: AdmissionApplication[];
  followups: EnquiryFollowup[];
  onNavigate: (tab: string) => void;
}) {
  const pendingFollowups = followups.filter((f) => f.status === 'pending');

  const kpis = [
    { label: 'Total Enquiries', value: enquiries.length, tab: 'admissions-enquiries' },
    {
      label: 'New Enquiries',
      value: enquiries.filter((e) => e.status === 'new').length,
      tab: 'admissions-enquiries',
    },
    {
      label: 'Contacted Enquiries',
      value: enquiries.filter((e) => e.status === 'contacted').length,
      tab: 'admissions-enquiries',
    },
    {
      label: 'Pending Follow-ups',
      value: pendingFollowups.length,
      tab: 'admissions-followups',
    },
    {
      label: 'Applications Received',
      value: applications.length,
      tab: 'admissions-applications',
    },
    {
      label: 'Under Review',
      value:
        applications.filter((a) => a.status === 'under_review').length +
        enquiries.filter((e) => e.status === 'under_review').length,
      tab: 'admissions-applications',
    },
    {
      label: 'Approved Admissions',
      value:
        applications.filter((a) => a.status === 'approved').length +
        enquiries.filter((e) => e.status === 'approved').length,
      tab: 'admissions-applications',
    },
    {
      label: 'Rejected Applications',
      value:
        applications.filter((a) => a.status === 'rejected').length +
        enquiries.filter((e) => e.status === 'rejected').length,
      tab: 'admissions-applications',
    },
    {
      label: 'Converted Students',
      value: applications.filter((a) => a.status === 'converted').length,
      tab: 'students-directory',
    },
  ];

  const classDistribution = useMemo(() => {
    const counts = new Map<string, number>();
    enquiries.forEach((e) => {
      counts.set(e.classApplyingFor, (counts.get(e.classApplyingFor) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  }, [enquiries]);

  const monthlyTrend = useMemo(() => {
    const months: Array<{ key: string; label: string; enquiries: number; applications: number }> = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short' });
      months.push({ key, label, enquiries: 0, applications: 0 });
    }
    enquiries.forEach((e) => {
      const ym = formatRecordDate(e).slice(0, 7);
      const m = months.find((x) => x.key === ym);
      if (m) m.enquiries += 1;
    });
    applications.forEach((a) => {
      const ym = formatRecordDate(a).slice(0, 7);
      const m = months.find((x) => x.key === ym);
      if (m) m.applications += 1;
    });
    return months;
  }, [enquiries, applications]);

  const upcomingFollowups = useMemo(
    () =>
      [...pendingFollowups]
        .sort((a, b) => a.followUpDate.localeCompare(b.followUpDate))
        .slice(0, 6),
    [pendingFollowups],
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            Admission Management Dashboard
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Live funnel metrics from enquiries and online applications through student enrollment.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('admissions-enquiries')}
            className="px-4 py-2 text-xs font-semibold border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50"
          >
            View Enquiries
          </button>
          <button
            type="button"
            onClick={() => onNavigate('admissions-applications')}
            className="px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
          >
            Review Applications
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpis.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => onNavigate(item.tab)}
            className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-400 transition-colors"
          >
            <p className="text-xs font-medium text-slate-500">{item.label}</p>
            <p className="font-display text-3xl font-semibold text-slate-900 mt-1.5 tabular-nums">
              {item.value}
            </p>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <MonthlyTrendChart
          title="Monthly Enquiry & Application Trends"
          subtitle="6-month admissions pipeline activity"
          data={monthlyTrend}
        />
        <HorizontalBarChart
          title="Class-Wise Enquiry Distribution"
          subtitle="Prospective demand across grades"
          data={classDistribution}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Recent Enquiries</h3>
            <button
              type="button"
              onClick={() => onNavigate('admissions-enquiries')}
              className="text-xs font-semibold text-[#162C4E] hover:underline"
            >
              All Enquiries &rarr;
            </button>
          </div>
          {enquiries.length === 0 ? (
            <p className="text-sm text-slate-500">No enquiries submitted yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {enquiries.slice(0, 6).map((enq) => (
                <div key={enq.id} className="py-2.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{enq.studentName}</p>
                    <p className="text-xs text-slate-500">
                      {enq.classApplyingFor} · {enq.parentName} · {enq.phone}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-xs text-slate-600 tabular-nums">
                      {enq.enquiryCode}
                    </p>
                    <p className="text-xs text-slate-500">
                      {STATUS_LABEL_MAP[enq.status] || enq.status}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Upcoming Follow-Ups</h3>
            <button
              type="button"
              onClick={() => onNavigate('admissions-followups')}
              className="text-xs font-semibold text-[#162C4E] hover:underline"
            >
              Follow-Up Queue &rarr;
            </button>
          </div>
          {upcomingFollowups.length === 0 ? (
            <p className="text-sm text-slate-500">No pending follow-ups scheduled.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {upcomingFollowups.map((fup) => (
                <div key={fup.id} className="py-2.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {fup.studentName || fup.enquiryCode}
                    </p>
                    <p className="text-xs text-slate-500">
                      Channel: {fup.channel.replace('_', ' ')} · {fup.remarks || 'Scheduled call'}
                    </p>
                  </div>
                  <span className="font-mono text-xs text-[#9A6B2F] font-semibold tabular-nums shrink-0">
                    {fup.followUpDate}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function AdmissionEnquiriesModule({
  enquiries,
  followups,
  notes,
  statusHistory,
  staffInvites,
  schoolClasses,
  sessions,
  isSuperAdmin,
  onReload,
}: {
  enquiries: AdmissionEnquiry[];
  followups: EnquiryFollowup[];
  notes: EnquiryNote[];
  statusHistory: AdmissionStatusHistory[];
  staffInvites: StaffInvite[];
  schoolClasses: SchoolClass[];
  sessions: AcademicSession[];
  isSuperAdmin: boolean;
  onReload: () => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [classFilter, setClassFilter] = useState('all');
  const [sessionFilter, setSessionFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = useMemo(
    () => enquiries.find((e) => e.id === selectedId) || null,
    [enquiries, selectedId],
  );

  // Edit / workflow state
  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState<Partial<AdmissionEnquiry>>({});
  const [statusVal, setStatusVal] = useState<AdmissionEnquiryStatus>('new');
  const [assignedEmail, setAssignedEmail] = useState('');
  const [statusReason, setStatusReason] = useState('');
  const [newNoteText, setNewNoteText] = useState('');
  const [fupDate, setFupDate] = useState('');
  const [fupChannel, setFupChannel] = useState<EnquiryFollowup['channel']>('phone');
  const [fupRemarks, setFupRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  const openEnquiry = (enq: AdmissionEnquiry) => {
    setSelectedId(enq.id);
    setEditMode(false);
    setEditForm(enq);
    setStatusVal(enq.status);
    setAssignedEmail(enq.assignedStaffEmail || '');
    setStatusReason('');
    setNewNoteText('');
    setFupDate(enq.nextFollowUpDate || '');
    setFupRemarks('');
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enquiries.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (classFilter !== 'all' && item.classApplyingFor !== classFilter) return false;
      if (sessionFilter !== 'all' && item.academicYear !== sessionFilter) return false;
      const dStr = formatRecordDate(item);
      if (fromDate && dStr < fromDate) return false;
      if (toDate && dStr > toDate) return false;
      if (q) {
        const hay = [
          item.studentName,
          item.enquiryCode,
          item.parentName,
          item.phone,
          item.email,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enquiries, search, statusFilter, classFilter, sessionFilter, fromDate, toDate]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const classOptions = useMemo(() => {
    const set = new Set<string>(schoolClasses.map((c) => c.className));
    enquiries.forEach((e) => set.add(e.classApplyingFor));
    return Array.from(set);
  }, [schoolClasses, enquiries]);

  const sessionOptions = useMemo(() => {
    const set = new Set<string>(sessions.map((s) => s.label));
    enquiries.forEach((e) => set.add(e.academicYear));
    return Array.from(set);
  }, [sessions, enquiries]);

  const selectedFollowups = useMemo(
    () => followups.filter((f) => f.enquiryId === selected?.id),
    [followups, selected],
  );
  const selectedNotes = useMemo(
    () => notes.filter((n) => n.enquiryId === selected?.id),
    [notes, selected],
  );
  const selectedHistory = useMemo(
    () =>
      statusHistory.filter(
        (h) => h.entityType === 'enquiry' && h.entityId === selected?.id,
      ),
    [statusHistory, selected],
  );

  const handleSaveEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      const assignedStaff = staffInvites.find((s) => s.email === assignedEmail);
      await updateEnquiryWorkflow(selected, {
        ...(editMode
          ? {
              studentName: editForm.studentName,
              dob: editForm.dob,
              gender: editForm.gender,
              classApplyingFor: editForm.classApplyingFor,
              academicYear: editForm.academicYear,
              parentName: editForm.parentName,
              phone: editForm.phone,
              email: editForm.email,
              address: editForm.address,
              previousSchool: editForm.previousSchool,
            }
          : {}),
        status: statusVal,
        assignedStaffEmail: assignedEmail,
        assignedStaffName: assignedStaff?.name || '',
        statusReason,
      });
      setEditMode(false);
      setStatusReason('');
      await onReload();
    } finally {
      setSaving(false);
    }
  };

  const handleAddFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !fupDate) return;
    setSaving(true);
    try {
      await addEnquiryFollowup({
        enquiryId: selected.id,
        enquiryCode: selected.enquiryCode,
        studentName: selected.studentName,
        followUpDate: fupDate,
        channel: fupChannel,
        remarks: fupRemarks,
        assignedToEmail: selected.assignedStaffEmail,
      });
      setFupRemarks('');
      await onReload();
    } finally {
      setSaving(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !newNoteText.trim()) return;
    setSaving(true);
    try {
      await addEnquiryNote(selected.id, newNoteText);
      setNewNoteText('');
      await onReload();
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    exportRowsToCsv(
      `admission-enquiries-${new Date().toISOString().split('T')[0]}.csv`,
      [
        'Enquiry ID',
        'Submitted Date',
        'Student Name',
        'DOB',
        'Gender',
        'Class Applying For',
        'Session',
        'Parent Name',
        'Phone',
        'Email',
        'Status',
        'Assigned Staff',
        'Next Follow-Up',
      ],
      filtered.map((e) => [
        e.enquiryCode,
        formatRecordDate(e),
        e.studentName,
        e.dob,
        e.gender,
        e.classApplyingFor,
        e.academicYear,
        e.parentName,
        e.phone,
        e.email,
        STATUS_LABEL_MAP[e.status] || e.status,
        e.assignedStaffEmail || '',
        e.nextFollowUpDate || '',
      ]),
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            Admission Enquiries CRM
          </h2>
          <p className="text-sm text-slate-600">
            Track prospective families, assign counselors, log follow-ups, and inspect full enquiry profiles.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV ({filtered.length})</span>
        </button>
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
            placeholder="Search student, enquiry ID, parent..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">All Statuses</option>
          {ENQUIRY_STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <select
          value={classFilter}
          onChange={(e) => {
            setClassFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">All Classes</option>
          {classOptions.map((c) => (
            <option key={c} value={c}>
              {c}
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
          {sessionOptions.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            title="From Date"
            className="w-full px-2 py-2 text-xs border border-slate-300 rounded-lg"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            title="To Date"
            className="w-full px-2 py-2 text-xs border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Table / List */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          {paged.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No admission enquiries match your filters.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {paged.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openEnquiry(item)}
                  className={`w-full text-left p-4 hover:bg-slate-50 transition-colors flex items-center justify-between gap-4 ${
                    selected?.id === item.id ? 'bg-slate-50 border-l-4 border-l-[#162C4E]' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-mono text-slate-500 tabular-nums">
                      {item.enquiryCode} · {formatRecordDate(item)}
                    </p>
                    <p className="text-sm font-semibold text-slate-900 mt-0.5 truncate">
                      {item.studentName} · {item.classApplyingFor}
                    </p>
                    <p className="text-xs text-slate-600 truncate">
                      {item.parentName} · {item.phone}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-xs font-semibold text-[#162C4E]">
                      {STATUS_LABEL_MAP[item.status] || item.status}
                    </span>
                    {item.nextFollowUpDate && (
                      <p className="text-[11px] font-mono text-[#9A6B2F] mt-0.5">
                        Follow-up: {item.nextFollowUpDate}
                      </p>
                    )}
                  </div>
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

        {/* Full Enquiry Profile Panel */}
        <div className="lg:col-span-6">
          {selected ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <span className="font-mono text-xs font-semibold text-[#9A6B2F]">
                    {selected.enquiryCode} · Session {selected.academicYear}
                  </span>
                  <h3 className="font-display text-xl font-semibold text-slate-900 mt-0.5">
                    {selected.studentName}
                  </h3>
                  <p className="text-xs text-slate-500">
                    DOB: {selected.dob} · {selected.gender} · Applying for {selected.classApplyingFor}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditMode((v) => !v)}
                    className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    {editMode ? 'Cancel Edit' : 'Edit Info'}
                  </button>
                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={async () => {
                        await adminDeleteDoc(
                          'admissionEnquiries',
                          selected.id,
                          `Deleted admission enquiry ${selected.enquiryCode}`,
                        );
                        setSelectedId(null);
                        await onReload();
                      }}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded border border-red-200"
                      title="Delete Enquiry (Super Admin)"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <form onSubmit={handleSaveEnquiry} className="space-y-4">
                {editMode ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-lg border border-slate-200">
                    <input
                      type="text"
                      value={editForm.studentName || ''}
                      onChange={(e) => setEditForm({ ...editForm, studentName: e.target.value })}
                      placeholder="Student Name"
                      className="px-3 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                    <input
                      type="text"
                      value={editForm.classApplyingFor || ''}
                      onChange={(e) =>
                        setEditForm({ ...editForm, classApplyingFor: e.target.value })
                      }
                      placeholder="Class"
                      className="px-3 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                    <input
                      type="text"
                      value={editForm.parentName || ''}
                      onChange={(e) => setEditForm({ ...editForm, parentName: e.target.value })}
                      placeholder="Parent Name"
                      className="px-3 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                    <input
                      type="text"
                      value={editForm.phone || ''}
                      onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                      placeholder="Phone"
                      className="px-3 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                    <input
                      type="email"
                      value={editForm.email || ''}
                      onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                      placeholder="Email"
                      className="px-3 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                    <input
                      type="text"
                      value={editForm.previousSchool || ''}
                      onChange={(e) => setEditForm({ ...editForm, previousSchool: e.target.value })}
                      placeholder="Previous School"
                      className="px-3 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                    <input
                      type="text"
                      value={editForm.address || ''}
                      onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                      placeholder="Address"
                      className="sm:col-span-2 px-3 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                  </div>
                ) : (
                  <div className="text-xs text-slate-700 space-y-1.5">
                    <p>
                      <span className="font-semibold">Parent / Guardian:</span> {selected.parentName}
                    </p>
                    <p>
                      <span className="font-semibold">Phone:</span> {selected.phone} ·{' '}
                      <span className="font-semibold">Email:</span> {selected.email}
                    </p>
                    <p>
                      <span className="font-semibold">Address:</span> {selected.address}
                    </p>
                    {selected.previousSchool && (
                      <p>
                        <span className="font-semibold">Current / Previous School:</span>{' '}
                        {selected.previousSchool}
                      </p>
                    )}
                    {selected.message && (
                      <p className="bg-slate-50 p-2.5 rounded border border-slate-100">
                        <span className="font-semibold">Message:</span> {selected.message}
                      </p>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Workflow Status
                    </label>
                    <select
                      value={statusVal}
                      onChange={(e) => setStatusVal(e.target.value as AdmissionEnquiryStatus)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {ENQUIRY_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Assign Staff Counselor
                    </label>
                    <select
                      value={assignedEmail}
                      onChange={(e) => setAssignedEmail(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">Unassigned</option>
                      {staffInvites
                        .filter((s) => s.active)
                        .map((s) => (
                          <option key={s.email} value={s.email}>
                            {s.name} ({s.role.replace('_', ' ')})
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                {statusVal !== selected.status && (
                  <input
                    type="text"
                    value={statusReason}
                    onChange={(e) => setStatusReason(e.target.value)}
                    placeholder="Reason / summary for status transition..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-2.5 text-xs font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-50"
                >
                  {saving ? 'Saving Changes...' : 'Save Status & Assignment'}
                </button>
              </form>

              {/* Schedule Follow-up */}
              <form
                onSubmit={handleAddFollowup}
                className="pt-4 border-t border-slate-200 space-y-3"
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5" />
                  <span>Schedule Follow-Up ({selectedFollowups.length})</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="date"
                    required
                    value={fupDate}
                    onChange={(e) => setFupDate(e.target.value)}
                    className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <select
                    value={fupChannel}
                    onChange={(e) => setFupChannel(e.target.value as EnquiryFollowup['channel'])}
                    className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="phone">Phone Call</option>
                    <option value="email">Email</option>
                    <option value="in_person">Campus Visit</option>
                    <option value="whatsapp">WhatsApp</option>
                  </select>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={fupRemarks}
                    onChange={(e) => setFupRemarks(e.target.value)}
                    placeholder="Follow-up agenda or notes..."
                    className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    disabled={saving || !fupDate}
                    className="px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-lg"
                  >
                    Add Follow-Up
                  </button>
                </div>
                {selectedFollowups.length > 0 && (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {selectedFollowups.map((f) => (
                      <div
                        key={f.id}
                        className="text-xs bg-slate-50 border border-slate-200 rounded p-2 flex items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-mono font-semibold">{f.followUpDate}</span> ·{' '}
                          <span className="capitalize">{f.channel.replace('_', ' ')}</span>
                          {f.remarks && <p className="text-slate-600 mt-0.5">{f.remarks}</p>}
                        </div>
                        <span className="text-[11px] font-semibold capitalize text-[#162C4E]">
                          {f.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </form>

              {/* Internal Notes */}
              <form onSubmit={handleAddNote} className="pt-4 border-t border-slate-200 space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  <span>Internal Notes ({selectedNotes.length})</span>
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newNoteText}
                    onChange={(e) => setNewNoteText(e.target.value)}
                    placeholder="Add private staff observation..."
                    className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    disabled={saving || !newNoteText.trim()}
                    className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Post Note
                  </button>
                </div>
                {selectedNotes.length > 0 && (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {selectedNotes.map((n) => (
                      <div key={n.id} className="text-xs bg-slate-50 p-2 rounded border border-slate-100">
                        <p className="text-slate-800">{n.note}</p>
                        <p className="text-[10px] text-slate-500 mt-0.5">By {n.authorEmail}</p>
                      </div>
                    ))}
                  </div>
                )}
              </form>

              {/* Status History */}
              {selectedHistory.length > 0 && (
                <div className="pt-4 border-t border-slate-200 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Status History
                  </p>
                  <div className="space-y-1.5 max-h-32 overflow-y-auto">
                    {selectedHistory.map((h) => (
                      <div key={h.id} className="text-xs text-slate-600 flex justify-between gap-2">
                        <span>
                          {STATUS_LABEL_MAP[h.fromStatus] || h.fromStatus} &rarr;{' '}
                          <span className="font-semibold text-slate-900">
                            {STATUS_LABEL_MAP[h.toStatus] || h.toStatus}
                          </span>
                          {h.reason ? ` (${h.reason})` : ''}
                        </span>
                        <span className="text-[11px] text-slate-400">{h.changedByEmail}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Select an admission enquiry from the list to inspect its complete profile, schedule
              follow-ups, assign staff, or update status.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function AdmissionApplicationsModule({
  applications,
  applicationDocuments,
  statusHistory,
  admissionSettings,
  schoolClasses,
  schoolSections,
  sessions,
  isSchoolAdmin,
  isSuperAdmin,
  onReload,
}: {
  applications: AdmissionApplication[];
  applicationDocuments: ApplicationDocument[];
  statusHistory: AdmissionStatusHistory[];
  admissionSettings: AdmissionSettings;
  schoolClasses: SchoolClass[];
  schoolSections: SchoolSection[];
  sessions: AcademicSession[];
  isSchoolAdmin: boolean;
  isSuperAdmin: boolean;
  onReload: () => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Settings modal
  const [showDocSettings, setShowDocSettings] = useState(false);
  const [settingsForm, setSettingsForm] = useState<AdmissionSettings>(admissionSettings);

  // Convert to student modal
  const [convertOpen, setConvertOpen] = useState(false);
  const [convClassName, setConvClassName] = useState('');
  const [convSectionName, setConvSectionName] = useState('A');
  const [convSession, setConvSession] = useState('');
  const [convDate, setConvDate] = useState(new Date().toISOString().split('T')[0]);
  const [convSuccess, setConvSuccess] = useState<string | null>(null);

  const selected = useMemo(
    () => applications.find((a) => a.id === selectedId) || null,
    [applications, selectedId],
  );

  const selectedDocs = useMemo(
    () => applicationDocuments.filter((d) => d.applicationId === selected?.id),
    [applicationDocuments, selected],
  );

  const selectedHistory = useMemo(
    () =>
      statusHistory.filter(
        (h) => h.entityType === 'application' && h.entityId === selected?.id,
      ),
    [statusHistory, selected],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (q) {
        const hay = `${a.applicationNumber} ${a.studentName} ${a.fatherName} ${a.contactNumber} ${a.email}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [applications, search, statusFilter]);

  const handleReview = async (nextStatus: ApplicationStatus) => {
    if (!selected) return;
    setReviewError(null);
    setBusy(true);
    try {
      await reviewAdmissionApplication(selected, nextStatus, rejectionReason);
      setRejectionReason('');
      await onReload();
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Unable to update application status.');
    } finally {
      setBusy(false);
    }
  };

  const openConvertModal = (app: AdmissionApplication) => {
    setConvClassName(app.applyingClass || schoolClasses[0]?.className || 'Grade I');
    const matchedSec = schoolSections.find((s) => s.className === app.applyingClass);
    setConvSectionName(matchedSec?.sectionName || 'A');
    setConvSession(app.academicSession || sessions[0]?.label || '2026-2027');
    setConvDate(new Date().toISOString().split('T')[0]);
    setConvSuccess(null);
    setReviewError(null);
    setConvertOpen(true);
  };

  const handleConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    setReviewError(null);
    try {
      const targetClassObj = schoolClasses.find((c) => c.className === convClassName);
      const targetSecObj = schoolSections.find(
        (s) => s.className === convClassName && s.sectionName === convSectionName,
      );
      const targetSessionObj = sessions.find((s) => s.label === convSession);
      const res = await convertApplicationToStudent({
        application: selected,
        appDocuments: selectedDocs,
        classId: targetClassObj?.id,
        className: convClassName,
        sectionId: targetSecObj?.id,
        sectionName: convSectionName,
        academicSessionId: targetSessionObj?.id,
        academicSession: convSession,
        admissionDate: convDate,
      });
      setConvSuccess(
        `Converted successfully! Student ID: ${res.studentId} · Admission No: ${res.admissionNumber}`,
      );
      await onReload();
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Conversion failed.');
    } finally {
      setBusy(false);
    }
  };

  const sectionsForConvClass = useMemo(
    () => schoolSections.filter((s) => s.className === convClassName && s.status === 'active'),
    [schoolSections, convClassName],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            Online Admission Applications
          </h2>
          <p className="text-sm text-slate-600">
            Verify protected applicant documents, approve or reject applications, and convert
            approved applicants into official students.
          </p>
        </div>
        {isSchoolAdmin && (
          <button
            type="button"
            onClick={() => {
              setSettingsForm(admissionSettings);
              setShowDocSettings((v) => !v);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>Configure Mandatory Documents</span>
          </button>
        )}
      </div>

      {showDocSettings && isSchoolAdmin && (
        <div className="bg-white border border-slate-300 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900 text-sm">
              Online Application &amp; Mandatory Documents Settings
            </h3>
            <label className="text-xs flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={settingsForm.applicationsOpen}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, applicationsOpen: e.target.checked })
                }
              />
              <span>Accept Public Applications</span>
            </label>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {settingsForm.mandatoryDocuments.map((cfg, idx) => (
              <div
                key={cfg.docType}
                className="border border-slate-200 rounded-lg p-3 flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-xs font-semibold text-slate-900">{cfg.label}</p>
                  <p className="text-[11px] text-slate-500">{cfg.description}</p>
                </div>
                <label className="text-xs flex items-center gap-1.5 shrink-0">
                  <input
                    type="checkbox"
                    checked={cfg.required}
                    onChange={(e) => {
                      const next = [...settingsForm.mandatoryDocuments];
                      next[idx] = { ...cfg, required: e.target.checked };
                      setSettingsForm({ ...settingsForm, mandatoryDocuments: next });
                    }}
                  />
                  <span>Required</span>
                </label>
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowDocSettings(false)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                await saveAdmissionSettings(settingsForm);
                setShowDocSettings(false);
                await onReload();
              }}
              className="px-4 py-1.5 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
            >
              Save Application Settings
            </button>
          </div>
        </div>
      )}

      {/* Search & Status Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-lg">
          {['all', 'submitted', 'under_review', 'documents_pending', 'approved', 'rejected', 'converted'].map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                  statusFilter === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {st === 'all' ? 'All' : STATUS_LABEL_MAP[st] || st}
              </button>
            ),
          )}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search app #, student..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          {filtered.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              No online admission applications found.
            </p>
          ) : (
            filtered.map((app) => (
              <button
                key={app.id}
                type="button"
                onClick={() => {
                  setSelectedId(app.id);
                  setReviewError(null);
                  setConvSuccess(null);
                }}
                className={`w-full text-left p-4 hover:bg-slate-50 flex items-center justify-between gap-3 ${
                  selected?.id === app.id ? 'bg-slate-50 border-l-4 border-l-[#162C4E]' : ''
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-mono text-slate-500 tabular-nums">
                    {app.applicationNumber} · {formatRecordDate(app)}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 truncate mt-0.5">
                    {app.studentName} · {app.applyingClass}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {app.fatherName} · {app.contactNumber}
                  </p>
                </div>
                <span className="text-xs font-semibold text-[#162C4E] shrink-0">
                  {STATUS_LABEL_MAP[app.status] || app.status}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-7">
          {selected ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <span className="font-mono text-xs font-semibold text-[#9A6B2F]">
                    {selected.applicationNumber} · {selected.academicSession}
                  </span>
                  <h3 className="font-display text-2xl font-semibold text-slate-900 mt-0.5">
                    {selected.studentName}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Applying for {selected.applyingClass} · DOB: {selected.dob} · {selected.gender} ·{' '}
                    {selected.nationality}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {selected.status === 'approved' && !selected.convertedStudentDocId && (
                    <button
                      type="button"
                      onClick={() => openConvertModal(selected)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Convert to Student</span>
                    </button>
                  )}
                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={async () => {
                        await adminDeleteDoc(
                          'admissionApplications',
                          selected.id,
                          `Deleted application ${selected.applicationNumber}`,
                        );
                        setSelectedId(null);
                        await onReload();
                      }}
                      className="p-1.5 text-red-600 border border-red-200 rounded-lg hover:bg-red-50"
                      title="Delete Application (Super Admin)"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {selected.convertedStudentId && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3.5 text-xs text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>
                    Converted to Student Record{' '}
                    <span className="font-mono font-semibold">{selected.convertedStudentId}</span>.
                    Duplicate conversion is blocked.
                  </span>
                </div>
              )}

              {reviewError && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-900 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{reviewError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-slate-700">
                <div className="space-y-1">
                  <p className="font-semibold text-slate-900">Family &amp; Contact</p>
                  <p>Father: {selected.fatherName}</p>
                  <p>Mother: {selected.motherName}</p>
                  {selected.guardianName && <p>Guardian: {selected.guardianName}</p>}
                  <p>
                    Phone: {selected.contactNumber}{' '}
                    {selected.alternateNumber ? `/ ${selected.alternateNumber}` : ''}
                  </p>
                  <p>Email: {selected.email}</p>
                  {selected.occupation && <p>Occupation: {selected.occupation}</p>}
                </div>
                <div className="space-y-1">
                  <p className="font-semibold text-slate-900">Address &amp; Prior School</p>
                  <p>Current: {selected.currentAddress}</p>
                  <p>Permanent: {selected.permanentAddress}</p>
                  <p>
                    {selected.city}, {selected.state} — {selected.postalCode}
                  </p>
                  {selected.previousSchool && <p>Previous School: {selected.previousSchool}</p>}
                  {selected.enquiryCode && (
                    <p className="font-mono text-[#162C4E]">Enquiry Ref: {selected.enquiryCode}</p>
                  )}
                </div>
              </div>

              {/* Protected Uploaded Documents */}
              <div className="border-t border-slate-200 pt-4 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <FileCheck2 className="w-3.5 h-3.5" />
                  <span>Protected Uploaded Documents ({selectedDocs.length})</span>
                </p>
                {selectedDocs.length === 0 ? (
                  <p className="text-xs text-slate-500">No documents attached.</p>
                ) : (
                  <div className="space-y-2">
                    {selectedDocs.map((d) => (
                      <div
                        key={d.id}
                        className="border border-slate-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70"
                      >
                        <div>
                          <p className="text-xs font-semibold text-slate-900">{d.docLabel}</p>
                          <p className="text-[11px] font-mono text-slate-500">
                            {d.fileName} · {(d.sizeBytes / 1024).toFixed(0)} KB
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <label className="text-xs flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={d.verified}
                              onChange={() => void toggleApplicationDocVerified(d, !d.verified).then(onReload)}
                            />
                            <span className={d.verified ? 'text-emerald-700 font-semibold' : 'text-slate-600'}>
                              {d.verified ? 'Verified' : 'Mark Verified'}
                            </span>
                          </label>
                          <ProtectedDocumentButton
                            secureUrl={d.secureUrl}
                            fileName={d.fileName}
                            mimeType={d.mimeType}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Review Decision Controls */}
              {selected.status !== 'converted' && (
                <div className="border-t border-slate-200 pt-4 space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Review &amp; Decision
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReview('under_review')}
                      className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      Mark Under Review
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReview('documents_pending')}
                      className="px-3 py-1.5 text-xs font-semibold border border-amber-300 text-amber-900 bg-amber-50 rounded-lg"
                    >
                      Request Documents
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReview('approved')}
                      className="px-4 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg"
                    >
                      Approve Admission
                    </button>
                  </div>

                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="Rejection reason (required if rejecting)..."
                      className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReview('rejected')}
                      className="px-3.5 py-1.5 text-xs font-semibold text-red-700 border border-red-200 bg-red-50 rounded-lg"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              )}

              {selectedHistory.length > 0 && (
                <div className="border-t border-slate-200 pt-4 space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Application Timeline
                  </p>
                  {selectedHistory.map((h) => (
                    <p key={h.id} className="text-xs text-slate-600">
                      {STATUS_LABEL_MAP[h.fromStatus] || h.fromStatus} &rarr;{' '}
                      <span className="font-semibold text-slate-900">
                        {STATUS_LABEL_MAP[h.toStatus] || h.toStatus}
                      </span>{' '}
                      · {h.changedByEmail}
                    </p>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Select an online application to verify documents and record an admissions decision.
            </div>
          )}
        </div>
      </div>

      {/* Convert Approved Application to Student Modal */}
      {convertOpen && selected && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white max-w-lg w-full rounded-xl p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <p className="text-xs font-mono text-[#9A6B2F]">{selected.applicationNumber}</p>
                <h3 className="font-display text-xl font-semibold text-slate-900">
                  Convert Approved Application to Student
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConvertOpen(false)}
                className="p-1.5 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {convSuccess ? (
              <div className="space-y-4">
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4 text-sm text-emerald-950">
                  {convSuccess}
                </div>
                <button
                  type="button"
                  onClick={() => setConvertOpen(false)}
                  className="w-full py-2.5 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleConvert} className="space-y-4">
                {reviewError && (
                  <p className="text-xs text-red-700 bg-red-50 p-3 rounded-lg">{reviewError}</p>
                )}
                <p className="text-xs text-slate-600">
                  This will generate unique Student &amp; Admission IDs, create or link the guardian
                  account, copy verified documents to Student Documents, and record initial session
                  enrollment for <span className="font-semibold">{selected.studentName}</span>.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Academic Session
                    </label>
                    <select
                      value={convSession}
                      onChange={(e) => setConvSession(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    >
                      {sessions.map((s) => (
                        <option key={s.id} value={s.label}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Assign Class
                    </label>
                    <select
                      value={convClassName}
                      onChange={(e) => setConvClassName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    >
                      {schoolClasses.map((c) => (
                        <option key={c.id} value={c.className}>
                          {c.className}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Assign Section
                    </label>
                    <select
                      value={convSectionName}
                      onChange={(e) => setConvSectionName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    >
                      {sectionsForConvClass.length > 0 ? (
                        sectionsForConvClass.map((sec) => (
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
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Admission Date
                    </label>
                    <input
                      type="date"
                      required
                      value={convDate}
                      onChange={(e) => setConvDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setConvertOpen(false)}
                    className="px-4 py-2 text-xs font-semibold border border-slate-300 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-lg disabled:opacity-50"
                  >
                    {busy ? 'Converting...' : 'Confirm & Create Student'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function FollowupsModule({
  followups,
  onReload,
}: {
  followups: EnquiryFollowup[];
  onReload: () => Promise<void>;
}) {
  const [filter, setFilter] = useState<'pending' | 'completed' | 'all'>('pending');
  const today = new Date().toISOString().split('T')[0];

  const list = useMemo(() => {
    return followups
      .filter((f) => filter === 'all' || f.status === filter)
      .sort((a, b) => a.followUpDate.localeCompare(b.followUpDate));
  }, [followups, filter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            Admission Follow-Ups Queue
          </h2>
          <p className="text-sm text-slate-600">
            Monitor scheduled counselor calls, campus visits, and follow-up outcomes.
          </p>
        </div>
        <div className="flex gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(['pending', 'completed', 'all'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilter(t)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize ${
                filter === t ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {list.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No follow-ups in this view.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-5 py-3 font-semibold">Follow-Up Date</th>
                <th className="px-5 py-3 font-semibold">Student / Enquiry ID</th>
                <th className="px-5 py-3 font-semibold">Channel &amp; Remarks</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {list.map((f) => {
                const isOverdue = f.status === 'pending' && f.followUpDate < today;
                return (
                  <tr key={f.id}>
                    <td className="px-5 py-3 font-mono text-xs tabular-nums">
                      <span className={isOverdue ? 'text-red-700 font-semibold' : 'text-slate-800'}>
                        {f.followUpDate}
                      </span>
                      {isOverdue && <span className="block text-[10px] text-red-600">Overdue</span>}
                    </td>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-slate-900 text-sm">
                        {f.studentName || 'Applicant'}
                      </p>
                      <p className="font-mono text-xs text-slate-500">{f.enquiryCode}</p>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-700">
                      <span className="font-semibold capitalize">{f.channel.replace('_', ' ')}</span>
                      {f.remarks && <p className="text-slate-500 mt-0.5">{f.remarks}</p>}
                    </td>
                    <td className="px-5 py-3 text-xs font-semibold capitalize text-[#162C4E]">
                      {f.status}
                    </td>
                    <td className="px-5 py-3 text-right space-x-2">
                      {f.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => void updateFollowupStatus(f, 'completed').then(onReload)}
                            className="px-3 py-1 text-xs font-semibold bg-emerald-700 text-white rounded"
                          >
                            Complete
                          </button>
                          <button
                            type="button"
                            onClick={() => void updateFollowupStatus(f, 'cancelled').then(onReload)}
                            className="px-2.5 py-1 text-xs border border-slate-300 rounded"
                          >
                            Cancel
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
