import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Edit3,
  Printer,
  Search,
  Send,
  X,
} from 'lucide-react';
import {
  AcademicSession,
  AttendanceAuditLog,
  AttendanceCorrection,
  AttendanceRecord,
  AttendanceSettings,
  AttendanceStatus,
  SchoolClass,
  SchoolSection,
  StudentRecord,
} from '../../types/cms';
import { auth } from '../../lib/firebase';
import {
  correctAttendanceRecord,
  downloadCsvFile,
  notifyPendingAttendanceClasses,
  saveAttendanceSettings,
  saveDailyAttendanceBatch,
} from '../../services/phase3Service';
import { HorizontalBarChart } from './Phase2Charts';

const STATUS_LABELS: Record<AttendanceStatus, string> = {
  present: 'Present',
  absent: 'Absent',
  late: 'Late',
  half_day: 'Half Day',
  on_leave: 'On Leave',
};

const STATUS_TONE: Record<AttendanceStatus, string> = {
  present: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  absent: 'bg-red-50 text-red-900 border-red-200',
  late: 'bg-amber-50 text-amber-900 border-amber-200',
  half_day: 'bg-sky-50 text-sky-900 border-sky-200',
  on_leave: 'bg-slate-100 text-slate-800 border-slate-300',
};

function isCountedPresent(status: AttendanceStatus): number {
  if (status === 'present' || status === 'late') return 1;
  if (status === 'half_day') return 0.5;
  return 0;
}

export function AttendanceDashboardModule({
  students,
  sessions,
  schoolClasses,
  schoolSections,
  attendanceRecords,
  attendanceAuditLogs,
  canManageAttendance,
  assignedClasses,
  onNavigate,
  onSelectForMarking,
}: {
  students: StudentRecord[];
  sessions: AcademicSession[];
  schoolClasses: SchoolClass[];
  schoolSections: SchoolSection[];
  attendanceRecords: AttendanceRecord[];
  attendanceAuditLogs: AttendanceAuditLog[];
  canManageAttendance: boolean;
  assignedClasses: string[];
  onNavigate: (tab: string) => void;
  onSelectForMarking?: (className: string, sectionName: string, date: string, session: string) => void;
}) {
  const todayStr = new Date().toISOString().split('T')[0];
  const currentSession = sessions.find((s) => s.isCurrent)?.label || sessions[0]?.label || '2026-2027';

  const [sessionFilter, setSessionFilter] = useState(currentSession);
  const [dateFilter, setDateFilter] = useState(todayStr);
  const [classFilter, setClassFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [studentQuery, setStudentQuery] = useState('');
  const [notifyFeedback, setNotifyFeedback] = useState<string | null>(null);
  const [notifying, setNotifying] = useState(false);

  const visibleStudents = useMemo(() => {
    return students.filter((s) => {
      if (s.status !== 'active') return false;
      if (!canManageAttendance && assignedClasses.length > 0 && !assignedClasses.includes(s.className)) {
        return false;
      }
      if (sessionFilter !== 'all' && s.academicSession !== sessionFilter) return false;
      if (classFilter !== 'all' && s.className !== classFilter) return false;
      if (sectionFilter !== 'all' && s.sectionName !== sectionFilter) return false;
      if (studentQuery.trim()) {
        const q = studentQuery.trim().toLowerCase();
        if (!`${s.fullName} ${s.studentId}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [students, canManageAttendance, assignedClasses, sessionFilter, classFilter, sectionFilter, studentQuery]);

  const dateRecords = useMemo(() => {
    return attendanceRecords.filter((r) => {
      if (sessionFilter !== 'all' && r.academicSession !== sessionFilter) return false;
      if (r.attendanceDate !== dateFilter) return false;
      if (classFilter !== 'all' && r.className !== classFilter) return false;
      if (sectionFilter !== 'all' && r.sectionName !== sectionFilter) return false;
      if (studentQuery.trim()) {
        const q = studentQuery.trim().toLowerCase();
        if (!`${r.studentName} ${r.studentId}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [attendanceRecords, sessionFilter, dateFilter, classFilter, sectionFilter, studentQuery]);

  const presentCount = dateRecords.filter((r) => r.status === 'present').length;
  const absentCount = dateRecords.filter((r) => r.status === 'absent').length;
  const onLeaveCount = dateRecords.filter((r) => r.status === 'on_leave').length;
  const lateCount = dateRecords.filter((r) => r.status === 'late').length;
  const halfDayCount = dateRecords.filter((r) => r.status === 'half_day').length;

  const markedEffective = dateRecords.reduce((acc, r) => acc + isCountedPresent(r.status), 0);
  const attendancePct =
    dateRecords.length > 0 ? ((markedEffective / dateRecords.length) * 100).toFixed(1) : '0.0';

  const pendingSections = useMemo(() => {
    const activeByPair = new Map<string, { className: string; sectionName: string; studentCount: number }>();
    for (const st of visibleStudents) {
      const key = `${st.className}__${st.sectionName}`;
      const existing = activeByPair.get(key);
      if (existing) existing.studentCount++;
      else activeByPair.set(key, { className: st.className, sectionName: st.sectionName, studentCount: 1 });
    }
    const markedPairs = new Set(dateRecords.map((r) => `${r.className}__${r.sectionName}`));
    return Array.from(activeByPair.entries())
      .filter(([key]) => !markedPairs.has(key))
      .map(([, val]) => val);
  }, [visibleStudents, dateRecords]);

  const classChartData = useMemo(() => {
    const map = new Map<string, { total: number; effective: number }>();
    for (const r of dateRecords) {
      const cur = map.get(r.className) || { total: 0, effective: 0 };
      cur.total++;
      cur.effective += isCountedPresent(r.status);
      map.set(r.className, cur);
    }
    return Array.from(map.entries()).map(([label, v]) => ({
      label: `${label} (${v.total})`,
      value: Math.round((v.effective / v.total) * 100),
    }));
  }, [dateRecords]);

  const sectionChartData = useMemo(() => {
    const map = new Map<string, { total: number; effective: number }>();
    for (const r of dateRecords) {
      const key = `${r.className} - ${r.sectionName}`;
      const cur = map.get(key) || { total: 0, effective: 0 };
      cur.total++;
      cur.effective += isCountedPresent(r.status);
      map.set(key, cur);
    }
    return Array.from(map.entries())
      .slice(0, 10)
      .map(([label, v]) => ({
        label,
        value: Math.round((v.effective / v.total) * 100),
      }));
  }, [dateRecords]);

  const monthlyTrendData = useMemo(() => {
    const map = new Map<string, { total: number; effective: number }>();
    for (const r of attendanceRecords) {
      if (sessionFilter !== 'all' && r.academicSession !== sessionFilter) continue;
      if (classFilter !== 'all' && r.className !== classFilter) continue;
      const monthKey = r.attendanceDate.slice(0, 7);
      const cur = map.get(monthKey) || { total: 0, effective: 0 };
      cur.total++;
      cur.effective += isCountedPresent(r.status);
      map.set(monthKey, cur);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([label, v]) => ({
        label,
        value: Math.round((v.effective / v.total) * 100),
      }));
  }, [attendanceRecords, sessionFilter, classFilter]);

  const statusComparison = [
    { label: 'Present', value: presentCount },
    { label: 'Late', value: lateCount },
    { label: 'Half Day', value: halfDayCount },
    { label: 'On Leave', value: onLeaveCount },
    { label: 'Absent', value: absentCount },
  ];

  const availableSections = useMemo(() => {
    const set = new Set<string>();
    schoolSections
      .filter((s) => classFilter === 'all' || s.className === classFilter)
      .forEach((s) => set.add(s.sectionName));
    return Array.from(set).sort();
  }, [schoolSections, classFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            Attendance Dashboard
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Real-time daily attendance analytics, pending registers, and monthly trends.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate('attendance-daily')}
            className="px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
          >
            Mark Daily Attendance
          </button>
          <button
            type="button"
            onClick={() => onNavigate('attendance-reports')}
            className="px-4 py-2 text-xs font-semibold border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50"
          >
            Monthly Reports
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Session
          </label>
          <select
            value={sessionFilter}
            onChange={(e) => setSessionFilter(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="all">All Sessions</option>
            {sessions.map((s) => (
              <option key={s.id} value={s.label}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Date
          </label>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Class
          </label>
          <select
            value={classFilter}
            onChange={(e) => {
              setClassFilter(e.target.value);
              setSectionFilter('all');
            }}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="all">All Classes</option>
            {schoolClasses
              .filter((c) => canManageAttendance || assignedClasses.includes(c.className))
              .map((c) => (
                <option key={c.id} value={c.className}>
                  {c.className}
                </option>
              ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Section
          </label>
          <select
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="all">All Sections</option>
            {availableSections.map((sec) => (
              <option key={sec} value={sec}>
                Section {sec}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Student Search
          </label>
          <input
            type="text"
            value={studentQuery}
            onChange={(e) => setStudentQuery(e.target.value)}
            placeholder="Name or STU ID..."
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          />
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          { label: 'Active Students', value: visibleStudents.length },
          { label: 'Present', value: presentCount },
          { label: 'Absent', value: absentCount },
          { label: 'On Leave', value: onLeaveCount },
          { label: 'Late Arrivals', value: lateCount },
          { label: 'Attendance Rate', value: `${attendancePct}%` },
          { label: 'Pending Sections', value: pendingSections.length },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-[11px] font-medium text-slate-500">{kpi.label}</p>
            <p className="font-display text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Pending Attendance Sections */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-slate-900 text-sm">
              Classes with Attendance Pending ({dateFilter})
            </h3>
            <p className="text-xs text-slate-500">
              Active class-sections with enrolled students and no attendance records submitted yet for this date.
            </p>
          </div>
          {canManageAttendance && pendingSections.length > 0 && (
            <button
              type="button"
              disabled={notifying}
              onClick={async () => {
                setNotifying(true);
                setNotifyFeedback(null);
                try {
                  await notifyPendingAttendanceClasses({
                    academicSession: sessionFilter === 'all' ? currentSession : sessionFilter,
                    attendanceDate: dateFilter,
                    pendingPairs: pendingSections,
                  });
                  setNotifyFeedback(`Logged pending attendance alert for ${pendingSections.length} class section(s).`);
                } finally {
                  setNotifying(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{notifying ? 'Sending...' : 'Notify Pending Classes'}</span>
            </button>
          )}
        </div>
        {notifyFeedback && (
          <p className="text-xs bg-emerald-50 border border-emerald-200 text-emerald-900 px-3 py-2 rounded-lg">
            {notifyFeedback}
          </p>
        )}
        {pendingSections.length === 0 ? (
          <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2.5">
            All active class sections matching your filter have completed attendance for {dateFilter}.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {pendingSections.map((pair) => (
              <div
                key={`${pair.className}_${pair.sectionName}`}
                className="border border-slate-200 rounded-lg px-3.5 py-2.5 flex items-center justify-between bg-slate-50"
              >
                <div>
                  <p className="text-xs font-semibold text-slate-900">
                    {pair.className} — Section {pair.sectionName}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {pair.studentCount} active student(s)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (onSelectForMarking) {
                      onSelectForMarking(
                        pair.className,
                        pair.sectionName,
                        dateFilter,
                        sessionFilter === 'all' ? currentSession : sessionFilter,
                      );
                    } else {
                      onNavigate('attendance-daily');
                    }
                  }}
                  className="text-xs font-semibold text-[#162C4E] hover:underline"
                >
                  Mark &rarr;
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <HorizontalBarChart
          title="Class-wise Attendance % (Selected Date)"
          subtitle="Percentage of enrolled marks counted present/late/half-day"
          data={classChartData}
          barColor="#162C4E"
        />
        <HorizontalBarChart
          title="Section-wise Attendance % (Selected Date)"
          subtitle="Grouped by class and section"
          data={sectionChartData}
          barColor="#9A6B2F"
        />
        <HorizontalBarChart
          title="Monthly Attendance Trend (%)"
          subtitle="Historical monthly attendance rate across saved records"
          data={monthlyTrendData}
          barColor="#0F766E"
        />
        <HorizontalBarChart
          title="Status Distribution (Selected Date)"
          subtitle="Count of students by recorded daily status"
          data={statusComparison}
          barColor="#334155"
        />
      </div>

      {/* Recent Activity */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h3 className="font-semibold text-slate-900 text-sm">Recent Attendance Activity</h3>
        {attendanceAuditLogs.length === 0 ? (
          <p className="text-xs text-slate-500">No attendance submissions or corrections recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {attendanceAuditLogs.slice(0, 8).map((log) => (
              <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-mono text-[11px] font-semibold text-[#9A6B2F] mr-2">
                    {log.action}
                  </span>
                  <span className="text-slate-800">{log.summary}</span>
                </div>
                <span className="text-slate-500 font-mono text-[11px]">
                  {log.actorEmail} · {log.attendanceDate}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function DailyAttendanceModule({
  students,
  sessions,
  schoolClasses,
  schoolSections,
  attendanceRecords,
  attendanceSettings,
  canManageAttendance,
  canCorrectAttendance,
  assignedClasses,
  initialSelection,
  onReload,
}: {
  students: StudentRecord[];
  sessions: AcademicSession[];
  schoolClasses: SchoolClass[];
  schoolSections: SchoolSection[];
  attendanceRecords: AttendanceRecord[];
  attendanceSettings: AttendanceSettings;
  canManageAttendance: boolean;
  canCorrectAttendance: boolean;
  assignedClasses: string[];
  initialSelection?: { className: string; sectionName: string; date: string; session: string } | null;
  onReload: () => Promise<void>;
}) {
  const currentSession = sessions.find((s) => s.isCurrent)?.label || sessions[0]?.label || '2026-2027';
  const permittedClasses = useMemo(() => {
    return schoolClasses.filter((c) => canManageAttendance || assignedClasses.includes(c.className));
  }, [schoolClasses, canManageAttendance, assignedClasses]);

  const [sessionLabel, setSessionLabel] = useState(initialSelection?.session || currentSession);
  const [selectedClass, setSelectedClass] = useState(
    initialSelection?.className || permittedClasses[0]?.className || '',
  );
  const [selectedSection, setSelectedSection] = useState(initialSelection?.sectionName || 'A');
  const [attendanceDate, setAttendanceDate] = useState(
    initialSelection?.date || new Date().toISOString().split('T')[0],
  );

  useEffect(() => {
    if (initialSelection) {
      setSessionLabel(initialSelection.session);
      setSelectedClass(initialSelection.className);
      setSelectedSection(initialSelection.sectionName);
      setAttendanceDate(initialSelection.date);
    }
  }, [initialSelection]);

  useEffect(() => {
    if (!selectedClass && permittedClasses.length > 0) {
      setSelectedClass(permittedClasses[0].className);
    }
  }, [permittedClasses, selectedClass]);

  const sectionsForClass = useMemo(() => {
    const list = schoolSections
      .filter((s) => s.className === selectedClass)
      .map((s) => s.sectionName);
    return list.length > 0 ? Array.from(new Set(list)) : ['A', 'B'];
  }, [schoolSections, selectedClass]);

  const enrolledStudents = useMemo(() => {
    return students
      .filter(
        (s) =>
          s.status === 'active' &&
          s.academicSession === sessionLabel &&
          s.className === selectedClass &&
          s.sectionName === selectedSection,
      )
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [students, sessionLabel, selectedClass, selectedSection]);

  const savedByStudentId = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    attendanceRecords.forEach((r) => {
      if (
        r.academicSession === sessionLabel &&
        r.attendanceDate === attendanceDate &&
        r.className === selectedClass &&
        r.sectionName === selectedSection
      ) {
        map.set(r.studentDocId, r);
      }
    });
    return map;
  }, [attendanceRecords, sessionLabel, attendanceDate, selectedClass, selectedSection]);

  const [draftStatuses, setDraftStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [draftRemarks, setDraftRemarks] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Correction Modal
  const [correctingRecord, setCorrectingRecord] = useState<AttendanceRecord | null>(null);
  const [corrStatus, setCorrStatus] = useState<AttendanceStatus>('present');
  const [corrRemarks, setCorrRemarks] = useState('');
  const [corrReason, setCorrReason] = useState('');
  const [corrBusy, setCorrBusy] = useState(false);

  const todayStr = new Date().toISOString().split('T')[0];
  const nowHHmm = new Date().toTimeString().slice(0, 5);
  const teacherCutoffLocked = Boolean(
    !canManageAttendance &&
      attendanceSettings.lockTeacherEditAfterCutoff &&
      ((attendanceDate < todayStr) ||
        (attendanceDate === todayStr &&
          nowHHmm > (attendanceSettings.teacherEditCutoffTime || '17:00'))),
  );

  const unmarkedStudents = enrolledStudents.filter((s) => !savedByStudentId.has(s.id));

  const getDraftStatus = (studentDocId: string): AttendanceStatus =>
    draftStatuses[studentDocId] || 'present';

  const handleMarkAllPresent = () => {
    if (teacherCutoffLocked) return;
    const next: Record<string, AttendanceStatus> = { ...draftStatuses };
    for (const s of unmarkedStudents) {
      next[s.id] = 'present';
    }
    setDraftStatuses(next);
  };

  const handleSaveBatch = async () => {
    setFeedback(null);
    if (teacherCutoffLocked) {
      setFeedback({
        type: 'err',
        text: `Attendance submissions are locked after the ${attendanceSettings.teacherEditCutoffTime || '17:00'} cutoff time. Contact the Attendance Officer or School Admin for updates.`,
      });
      return;
    }
    if (unmarkedStudents.length === 0) {
      setFeedback({
        type: 'err',
        text: 'Attendance for all enrolled students in this class/section and date has already been recorded. Duplicate entries are blocked; use Authorized Correction to amend a record.',
      });
      return;
    }
    setSaving(true);
    try {
      const entries = unmarkedStudents.map((stu) => ({
        student: stu,
        status: getDraftStatus(stu.id),
        remarks: draftRemarks[stu.id] || '',
      }));
      const res = await saveDailyAttendanceBatch({
        academicSession: sessionLabel,
        attendanceDate,
        className: selectedClass,
        sectionName: selectedSection,
        entries,
        settings: attendanceSettings,
      });
      setFeedback({
        type: 'ok',
        text: `Saved ${res.savedCount} attendance record(s)${res.skippedDuplicates > 0 ? ` (${res.skippedDuplicates} duplicate skipped)` : ''}.`,
      });
      await onReload();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save daily attendance.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCorrectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctingRecord) return;
    setCorrBusy(true);
    try {
      await correctAttendanceRecord({
        record: correctingRecord,
        newStatus: corrStatus,
        newRemarks: corrRemarks,
        reason: corrReason,
        settings: attendanceSettings,
      });
      setCorrectingRecord(null);
      setCorrReason('');
      setFeedback({
        type: 'ok',
        text: `Updated attendance for ${correctingRecord.studentName} and logged correction history.`,
      });
      await onReload();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Correction failed.',
      });
    } finally {
      setCorrBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">
          Daily Student Attendance Register
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Select session, class, section, and date to mark daily attendance. Duplicate submissions are automatically prevented.
        </p>
      </div>

      {/* Selector Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Academic Session
          </label>
          <select
            value={sessionLabel}
            onChange={(e) => setSessionLabel(e.target.value)}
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
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Class
          </label>
          <select
            value={selectedClass}
            onChange={(e) => {
              setSelectedClass(e.target.value);
              setSelectedSection('A');
            }}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            {permittedClasses.length === 0 ? (
              <option value="">No assigned classes</option>
            ) : (
              permittedClasses.map((c) => (
                <option key={c.id} value={c.className}>
                  {c.className}
                </option>
              ))
            )}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Section
          </label>
          <select
            value={selectedSection}
            onChange={(e) => setSelectedSection(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            {sectionsForClass.map((sec) => (
              <option key={sec} value={sec}>
                Section {sec}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Attendance Date
          </label>
          <input
            type="date"
            value={attendanceDate}
            onChange={(e) => setAttendanceDate(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          />
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 p-3.5 rounded-xl border text-xs ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {teacherCutoffLocked && (
        <div className="flex items-center gap-2 p-3.5 rounded-xl border bg-amber-50 border-amber-200 text-amber-900 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>
            Teacher attendance submission is locked for {attendanceDate} because the daily cutoff (
            {attendanceSettings.teacherEditCutoffTime || '17:00'}) has passed.
          </span>
        </div>
      )}

      {/* Action Bar */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-700">
            <span className="font-semibold text-slate-900">
              {selectedClass || '—'} · Section {selectedSection}
            </span>{' '}
            · {enrolledStudents.length} active student(s) ·{' '}
            <span className="font-mono">
              {savedByStudentId.size} saved / {unmarkedStudents.length} pending
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {unmarkedStudents.length > 0 && !teacherCutoffLocked && (
              <>
                <button
                  type="button"
                  onClick={handleMarkAllPresent}
                  className="px-3 py-1.5 text-xs font-semibold border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-100"
                >
                  Mark All Present
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveBatch}
                  className="px-4 py-1.5 text-xs font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-50"
                >
                  {saving ? 'Saving...' : `Save Attendance (${unmarkedStudents.length})`}
                </button>
              </>
            )}
          </div>
        </div>

        {enrolledStudents.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No active students enrolled in {selectedClass || 'this class'} - Section {selectedSection} for session{' '}
            {sessionLabel}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 bg-slate-50">
                  <th className="py-3 px-4 font-semibold">Student ID</th>
                  <th className="py-3 px-4 font-semibold">Student Name</th>
                  <th className="py-3 px-4 font-semibold">Attendance Status</th>
                  <th className="py-3 px-4 font-semibold">Remarks</th>
                  <th className="py-3 px-4 font-semibold text-right">State / Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {enrolledStudents.map((stu) => {
                  const saved = savedByStudentId.get(stu.id);
                  const currentStatus = saved ? saved.status : getDraftStatus(stu.id);

                  return (
                    <tr key={stu.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono text-slate-700 tabular-nums">{stu.studentId}</td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{stu.fullName}</td>
                      <td className="py-3 px-4">
                        {saved ? (
                          <span
                            className={`inline-block px-2.5 py-1 border rounded text-[11px] font-semibold ${STATUS_TONE[saved.status]}`}
                          >
                            {STATUS_LABELS[saved.status]}
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {(Object.keys(STATUS_LABELS) as AttendanceStatus[]).map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() =>
                                  setDraftStatuses((prev) => ({ ...prev, [stu.id]: st }))
                                }
                                className={`px-2.5 py-1 border rounded text-[11px] font-medium transition-colors ${
                                  currentStatus === st
                                    ? `${STATUS_TONE[st]} font-semibold ring-1 ring-slate-400`
                                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                {STATUS_LABELS[st]}
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {saved ? (
                          <span className="text-slate-600">{saved.remarks || '—'}</span>
                        ) : (
                          <input
                            type="text"
                            placeholder="Optional note..."
                            value={draftRemarks[stu.id] || ''}
                            onChange={(e) =>
                              setDraftRemarks((prev) => ({ ...prev, [stu.id]: e.target.value }))
                            }
                            className="w-full min-w-[160px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                          />
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {saved ? (
                          <div className="inline-flex items-center gap-2">
                            <span className="text-[11px] text-slate-500">
                              Saved{saved.correctionCount > 0 ? ` · Edited ×${saved.correctionCount}` : ''}
                            </span>
                            {canCorrectAttendance && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCorrectingRecord(saved);
                                  setCorrStatus(saved.status);
                                  setCorrRemarks(saved.remarks || '');
                                  setCorrReason('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-slate-300 rounded hover:bg-slate-100"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Correct</span>
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-amber-700 font-medium">Unsaved</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Authorized Attendance Correction Modal */}
      {correctingRecord && canCorrectAttendance && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white max-w-md w-full rounded-xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-900">
                  Authorized Attendance Correction
                </h3>
                <p className="text-xs text-slate-500">
                  {correctingRecord.studentName} ({correctingRecord.studentId}) · {correctingRecord.attendanceDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCorrectingRecord(null)}
                className="p-1 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCorrectionSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Updated Status (Previous: {STATUS_LABELS[correctingRecord.status]})
                </label>
                <select
                  value={corrStatus}
                  onChange={(e) => setCorrStatus(e.target.value as AttendanceStatus)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  {(Object.keys(STATUS_LABELS) as AttendanceStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Remarks
                </label>
                <input
                  type="text"
                  value={corrRemarks}
                  onChange={(e) => setCorrRemarks(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Audit Correction Reason *
                </label>
                <textarea
                  rows={3}
                  required
                  value={corrReason}
                  onChange={(e) => setCorrReason(e.target.value)}
                  placeholder="Specify documented justification (e.g., medical note submitted, late arrival bus delay)..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCorrectingRecord(null)}
                  className="px-4 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={corrBusy}
                  className="px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-50"
                >
                  {corrBusy ? 'Saving...' : 'Save Correction'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function ClassAttendanceModule({
  students,
  sessions,
  schoolClasses,
  schoolSections,
  attendanceRecords,
  attendanceCorrections,
  canManageAttendance,
  assignedClasses,
}: {
  students: StudentRecord[];
  sessions: AcademicSession[];
  schoolClasses: SchoolClass[];
  schoolSections: SchoolSection[];
  attendanceRecords: AttendanceRecord[];
  attendanceCorrections: AttendanceCorrection[];
  canManageAttendance: boolean;
  assignedClasses: string[];
}) {
  const currentSession = sessions.find((s) => s.isCurrent)?.label || sessions[0]?.label || '2026-2027';
  const permittedClasses = useMemo(
    () => schoolClasses.filter((c) => canManageAttendance || assignedClasses.includes(c.className)),
    [schoolClasses, canManageAttendance, assignedClasses],
  );

  const [sessionLabel, setSessionLabel] = useState(currentSession);
  const [selectedClass, setSelectedClass] = useState(permittedClasses[0]?.className || 'all');
  const [selectedSection, setSelectedSection] = useState('all');
  const [monthFilter, setMonthFilter] = useState(new Date().toISOString().slice(0, 7));

  const records = useMemo(() => {
    return attendanceRecords.filter((r) => {
      if (r.academicSession !== sessionLabel) return false;
      if (selectedClass !== 'all' && r.className !== selectedClass) return false;
      if (selectedSection !== 'all' && r.sectionName !== selectedSection) return false;
      if (monthFilter && !r.attendanceDate.startsWith(monthFilter)) return false;
      return true;
    });
  }, [attendanceRecords, sessionLabel, selectedClass, selectedSection, monthFilter]);

  const studentSummary = useMemo(() => {
    const enrolled = students.filter((s) => {
      if (s.status !== 'active' || s.academicSession !== sessionLabel) return false;
      if (!canManageAttendance && !assignedClasses.includes(s.className)) return false;
      if (selectedClass !== 'all' && s.className !== selectedClass) return false;
      if (selectedSection !== 'all' && s.sectionName !== selectedSection) return false;
      return true;
    });

    const map = new Map<
      string,
      { student: StudentRecord; total: number; present: number; absent: number; late: number; half: number; leave: number }
    >();
    enrolled.forEach((stu) => {
      map.set(stu.id, { student: stu, total: 0, present: 0, absent: 0, late: 0, half: 0, leave: 0 });
    });

    records.forEach((r) => {
      const row = map.get(r.studentDocId);
      if (!row) return;
      row.total++;
      if (r.status === 'present') row.present++;
      else if (r.status === 'absent') row.absent++;
      else if (r.status === 'late') row.late++;
      else if (r.status === 'half_day') row.half++;
      else if (r.status === 'on_leave') row.leave++;
    });
    return Array.from(map.values()).sort((a, b) => a.student.fullName.localeCompare(b.student.fullName));
  }, [students, sessionLabel, selectedClass, selectedSection, canManageAttendance, assignedClasses, records]);

  const availableSections = useMemo(() => {
    const list = schoolSections
      .filter((s) => selectedClass === 'all' || s.className === selectedClass)
      .map((s) => s.sectionName);
    return Array.from(new Set(list)).sort();
  }, [schoolSections, selectedClass]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            Class &amp; Section Attendance Register
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            {canManageAttendance
              ? 'Complete monthly class and section attendance matrix across the institution.'
              : `Scoped to your assigned classes: ${assignedClasses.join(', ') || 'None assigned'}.`}
          </p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Session
          </label>
          <select
            value={sessionLabel}
            onChange={(e) => setSessionLabel(e.target.value)}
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
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Class
          </label>
          <select
            value={selectedClass}
            onChange={(e) => {
              setSelectedClass(e.target.value);
              setSelectedSection('all');
            }}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            {canManageAttendance && <option value="all">All Classes</option>}
            {permittedClasses.map((c) => (
              <option key={c.id} value={c.className}>
                {c.className}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Section
          </label>
          <select
            value={selectedSection}
            onChange={(e) => setSelectedSection(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="all">All Sections</option>
            {availableSections.map((sec) => (
              <option key={sec} value={sec}>
                Section {sec}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Month
          </label>
          <input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4 font-semibold">Student</th>
                <th className="py-3 px-4 font-semibold">Class / Section</th>
                <th className="py-3 px-4 font-semibold text-right">Marked Days</th>
                <th className="py-3 px-4 font-semibold text-right">Present</th>
                <th className="py-3 px-4 font-semibold text-right">Late</th>
                <th className="py-3 px-4 font-semibold text-right">Half Day</th>
                <th className="py-3 px-4 font-semibold text-right">Leave</th>
                <th className="py-3 px-4 font-semibold text-right">Absent</th>
                <th className="py-3 px-4 font-semibold text-right">Rate %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {studentSummary.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-500">
                    No active students match the selected class/section.
                  </td>
                </tr>
              ) : (
                studentSummary.map((row) => {
                  const eff = row.present + row.late + row.half * 0.5;
                  const pct = row.total > 0 ? ((eff / row.total) * 100).toFixed(1) : '0.0';
                  return (
                    <tr key={row.student.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-slate-900">{row.student.fullName}</p>
                        <p className="font-mono text-[11px] text-slate-500">{row.student.studentId}</p>
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">
                        {row.student.className} - Sec {row.student.sectionName}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.total}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700">
                        {row.present}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-700">
                        {row.late}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-sky-700">
                        {row.half}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                        {row.leave}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-red-700">
                        {row.absent}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                        {pct}%
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Authorized Corrections Log */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h3 className="font-semibold text-slate-900 text-sm">
          Attendance Modification History ({attendanceCorrections.length})
        </h3>
        {attendanceCorrections.length === 0 ? (
          <p className="text-xs text-slate-500">No attendance corrections have been performed.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {attendanceCorrections.slice(0, 10).map((c) => (
              <div key={c.id} className="py-2.5 flex flex-wrap justify-between gap-2 text-xs">
                <div>
                  <p className="font-semibold text-slate-900">
                    {c.studentName} ({c.className} - {c.sectionName}) · {c.attendanceDate}
                  </p>
                  <p className="text-slate-600">
                    {STATUS_LABELS[c.previousStatus]} &rarr; {STATUS_LABELS[c.newStatus]} · Reason: {c.reason}
                  </p>
                </div>
                <span className="font-mono text-[11px] text-slate-500">{c.correctedByEmail}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function AttendanceReportsModule({
  students,
  sessions,
  schoolClasses,
  schoolSections,
  attendanceRecords,
  canManageAttendance,
  assignedClasses,
}: {
  students: StudentRecord[];
  sessions: AcademicSession[];
  schoolClasses: SchoolClass[];
  schoolSections: SchoolSection[];
  attendanceRecords: AttendanceRecord[];
  canManageAttendance: boolean;
  assignedClasses: string[];
}) {
  const currentSession = sessions.find((s) => s.isCurrent)?.label || sessions[0]?.label || '2026-2027';
  const [reportTab, setReportTab] = useState<'student' | 'class' | 'section'>('student');
  const [sessionFilter, setSessionFilter] = useState(currentSession);
  const [monthFilter, setMonthFilter] = useState(new Date().toISOString().slice(0, 7));
  const [classFilter, setClassFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [studentQuery, setStudentQuery] = useState('');
  const [printStudentId, setPrintStudentId] = useState<string | null>(null);

  const filteredRecords = useMemo(() => {
    return attendanceRecords.filter((r) => {
      if (sessionFilter !== 'all' && r.academicSession !== sessionFilter) return false;
      if (monthFilter && !r.attendanceDate.startsWith(monthFilter)) return false;
      if (classFilter !== 'all' && r.className !== classFilter) return false;
      if (sectionFilter !== 'all' && r.sectionName !== sectionFilter) return false;
      if (studentQuery.trim()) {
        const q = studentQuery.trim().toLowerCase();
        if (!`${r.studentName} ${r.studentId}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [attendanceRecords, sessionFilter, monthFilter, classFilter, sectionFilter, studentQuery]);

  const studentRows = useMemo(() => {
    const map = new Map<
      string,
      {
        studentDocId: string;
        studentId: string;
        studentName: string;
        className: string;
        sectionName: string;
        total: number;
        present: number;
        absent: number;
        late: number;
        halfDay: number;
        onLeave: number;
      }
    >();
    filteredRecords.forEach((r) => {
      const cur = map.get(r.studentDocId) || {
        studentDocId: r.studentDocId,
        studentId: r.studentId,
        studentName: r.studentName,
        className: r.className,
        sectionName: r.sectionName,
        total: 0,
        present: 0,
        absent: 0,
        late: 0,
        halfDay: 0,
        onLeave: 0,
      };
      cur.total++;
      if (r.status === 'present') cur.present++;
      else if (r.status === 'absent') cur.absent++;
      else if (r.status === 'late') cur.late++;
      else if (r.status === 'half_day') cur.halfDay++;
      else if (r.status === 'on_leave') cur.onLeave++;
      map.set(r.studentDocId, cur);
    });
    return Array.from(map.values()).sort((a, b) => a.studentName.localeCompare(b.studentName));
  }, [filteredRecords]);

  const classRows = useMemo(() => {
    const map = new Map<
      string,
      { label: string; total: number; present: number; absent: number; late: number; halfDay: number; onLeave: number }
    >();
    filteredRecords.forEach((r) => {
      const key = reportTab === 'class' ? r.className : `${r.className} — Section ${r.sectionName}`;
      const cur = map.get(key) || {
        label: key,
        total: 0,
        present: 0,
        absent: 0,
        late: 0,
        halfDay: 0,
        onLeave: 0,
      };
      cur.total++;
      if (r.status === 'present') cur.present++;
      else if (r.status === 'absent') cur.absent++;
      else if (r.status === 'late') cur.late++;
      else if (r.status === 'half_day') cur.halfDay++;
      else if (r.status === 'on_leave') cur.onLeave++;
      map.set(key, cur);
    });
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [filteredRecords, reportTab]);

  const handleExportCsv = (excelCompatible = false) => {
    if (reportTab === 'student') {
      const headers = [
        'Student ID',
        'Student Name',
        'Class',
        'Section',
        'Total Days',
        'Present',
        'Late',
        'Half Day',
        'On Leave',
        'Absent',
        'Attendance %',
      ];
      const rows = studentRows.map((r) => {
        const eff = r.present + r.late + r.halfDay * 0.5;
        const pct = r.total > 0 ? ((eff / r.total) * 100).toFixed(1) : '0.0';
        return [
          r.studentId,
          r.studentName,
          r.className,
          r.sectionName,
          r.total,
          r.present,
          r.late,
          r.halfDay,
          r.onLeave,
          r.absent,
          `${pct}%`,
        ];
      });
      downloadCsvFile(
        `attendance-student-report-${monthFilter || 'all'}.${excelCompatible ? 'xls' : 'csv'}`,
        headers,
        rows,
      );
      return;
    }

    const headers = [
      reportTab === 'class' ? 'Class' : 'Class & Section',
      'Total Marks',
      'Present',
      'Late',
      'Half Day',
      'On Leave',
      'Absent',
      'Attendance %',
    ];
    const rows = classRows.map((r) => {
      const eff = r.present + r.late + r.halfDay * 0.5;
      const pct = r.total > 0 ? ((eff / r.total) * 100).toFixed(1) : '0.0';
      return [r.label, r.total, r.present, r.late, r.halfDay, r.onLeave, r.absent, `${pct}%`];
    });
    downloadCsvFile(
      `attendance-${reportTab}-report-${monthFilter || 'all'}.${excelCompatible ? 'xls' : 'csv'}`,
      headers,
      rows,
    );
  };

  const selectedPrintStudent = students.find((s) => s.id === printStudentId);
  const printStudentRecords = filteredRecords.filter((r) => r.studentDocId === printStudentId);

  const availableSections = useMemo(() => {
    const list = schoolSections
      .filter((s) => classFilter === 'all' || s.className === classFilter)
      .map((s) => s.sectionName);
    return Array.from(new Set(list)).sort();
  }, [schoolSections, classFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            Monthly Attendance Reports &amp; Analytics
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Generate student-wise, class-wise, and section-wise attendance reports with CSV/Excel export and print views.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleExportCsv(false)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 bg-white rounded-lg hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportCsv(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 bg-white rounded-lg hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Excel (.xls)</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg w-fit print:hidden">
        {[
          ['student', 'Student-Wise Report'],
          ['class', 'Class-Wise Report'],
          ['section', 'Section-Wise Report'],
        ].map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setReportTab(k as 'student' | 'class' | 'section')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md ${
              reportTab === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 print:hidden">
        <select
          value={sessionFilter}
          onChange={(e) => setSessionFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">All Sessions</option>
          {sessions.map((s) => (
            <option key={s.id} value={s.label}>
              {s.label}
            </option>
          ))}
        </select>
        <input
          type="month"
          value={monthFilter}
          onChange={(e) => setMonthFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
        />
        <select
          value={classFilter}
          onChange={(e) => {
            setClassFilter(e.target.value);
            setSectionFilter('all');
          }}
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">All Classes</option>
          {schoolClasses
            .filter((c) => canManageAttendance || assignedClasses.includes(c.className))
            .map((c) => (
              <option key={c.id} value={c.className}>
                {c.className}
              </option>
            ))}
        </select>
        <select
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">All Sections</option>
          {availableSections.map((sec) => (
            <option key={sec} value={sec}>
              Section {sec}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={studentQuery}
          onChange={(e) => setStudentQuery(e.target.value)}
          placeholder="Search student..."
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
        />
      </div>

      {/* Report Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4 font-semibold">
                  {reportTab === 'student' ? 'Student' : reportTab === 'class' ? 'Class' : 'Class & Section'}
                </th>
                {reportTab === 'student' && <th className="py-3 px-4 font-semibold">Class</th>}
                <th className="py-3 px-4 font-semibold text-right">Marked Days</th>
                <th className="py-3 px-4 font-semibold text-right">Present</th>
                <th className="py-3 px-4 font-semibold text-right">Late</th>
                <th className="py-3 px-4 font-semibold text-right">Half Day</th>
                <th className="py-3 px-4 font-semibold text-right">On Leave</th>
                <th className="py-3 px-4 font-semibold text-right">Absent</th>
                <th className="py-3 px-4 font-semibold text-right">Attendance %</th>
                {reportTab === 'student' && <th className="py-3 px-4 font-semibold text-right print:hidden">Sheet</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {reportTab === 'student' ? (
                studentRows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-8 text-center text-slate-500">
                      No attendance records found for this month and filter selection.
                    </td>
                  </tr>
                ) : (
                  studentRows.map((r) => {
                    const eff = r.present + r.late + r.halfDay * 0.5;
                    const pct = r.total > 0 ? ((eff / r.total) * 100).toFixed(1) : '0.0';
                    return (
                      <tr key={r.studentDocId} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4">
                          <p className="font-semibold text-slate-900">{r.studentName}</p>
                          <p className="font-mono text-[11px] text-slate-500">{r.studentId}</p>
                        </td>
                        <td className="py-2.5 px-4 text-slate-700">
                          {r.className} - Sec {r.sectionName}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{r.total}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{r.present}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{r.late}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{r.halfDay}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{r.onLeave}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{r.absent}</td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                          {pct}%
                        </td>
                        <td className="py-2.5 px-4 text-right print:hidden">
                          <button
                            type="button"
                            onClick={() => setPrintStudentId(r.studentDocId)}
                            className="text-xs font-semibold text-[#162C4E] hover:underline"
                          >
                            Printable Sheet
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )
              ) : classRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    No attendance records found for this month and filter selection.
                  </td>
                </tr>
              ) : (
                classRows.map((r) => {
                  const eff = r.present + r.late + r.halfDay * 0.5;
                  const pct = r.total > 0 ? ((eff / r.total) * 100).toFixed(1) : '0.0';
                  return (
                    <tr key={r.label} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{r.label}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{r.total}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{r.present}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{r.late}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{r.halfDay}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{r.onLeave}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{r.absent}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                        {pct}%
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Individual Student Printable Attendance Sheet Modal */}
      {selectedPrintStudent && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white max-w-2xl w-full rounded-xl p-6 max-h-[90vh] overflow-y-auto space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 print:hidden">
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Individual Student Attendance Report
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintStudentId(null)}
                  className="p-1 hover:bg-slate-100 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="space-y-4">
              <div className="border border-slate-200 rounded-lg p-4 bg-slate-50 flex flex-wrap justify-between gap-2 text-xs">
                <div>
                  <p className="font-semibold text-slate-900 text-sm">{selectedPrintStudent.fullName}</p>
                  <p className="text-slate-600">
                    ID: <span className="font-mono">{selectedPrintStudent.studentId}</span> · Class{' '}
                    {selectedPrintStudent.className} - Section {selectedPrintStudent.sectionName}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-slate-500">Period: {monthFilter || 'All Months'}</p>
                  <p className="font-semibold text-slate-900">Session {selectedPrintStudent.academicSession}</p>
                </div>
              </div>

              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg text-xs">
                {printStudentRecords.length === 0 ? (
                  <p className="p-4 text-slate-500">No attendance records in selected period.</p>
                ) : (
                  printStudentRecords.map((rec) => (
                    <div key={rec.id} className="px-4 py-2 flex items-center justify-between">
                      <span className="font-mono">{rec.attendanceDate}</span>
                      <span className={`px-2 py-0.5 border rounded font-semibold ${STATUS_TONE[rec.status]}`}>
                        {STATUS_LABELS[rec.status]}
                      </span>
                      <span className="text-slate-500 truncate max-w-[200px]">{rec.remarks || '—'}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function AttendanceSettingsModule({
  settings,
  onReload,
}: {
  settings: AttendanceSettings;
  onReload: () => Promise<void>;
}) {
  const [form, setForm] = useState<AttendanceSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [providerConfigured, setProviderConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  useEffect(() => {
    (async () => {
      try {
        const user = auth.currentUser;
        if (!user) return;
        const token = await user.getIdToken();
        const resp = await fetch('/api/notifications/provider-status', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (resp.ok) {
          const data = (await resp.json()) as { providerConfigured?: boolean };
          setProviderConfigured(Boolean(data.providerConfigured));
        }
      } catch {
        setProviderConfigured(false);
      }
    })();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      await saveAttendanceSettings(form);
      setMsg('Attendance policy and notification preferences saved.');
      await onReload();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to save attendance settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">
          Attendance Policies &amp; Notification Settings
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Configure late arrival cutoffs, notification events, and delivery channels.
        </p>
      </div>

      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-700">
        <span className="font-semibold text-slate-900">External Email/SMS/WhatsApp Provider Status: </span>
        {providerConfigured === null
          ? 'Checking server webhook configuration...'
          : providerConfigured
            ? 'External notification webhook configured and active.'
            : 'Internal in-app notifications active. External Email/SMS/WhatsApp delivery requires NOTIFICATION_WEBHOOK_URL & NOTIFICATION_WEBHOOK_TOKEN in server environment variables.'}
      </div>

      {msg && (
        <p className="text-xs bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl">
          {msg}
        </p>
      )}

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Late Arrival Cutoff Time
            </label>
            <input
              type="time"
              value={form.lateCutoffTime}
              onChange={(e) => setForm({ ...form, lateCutoffTime: e.target.value })}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Teacher Edit Cutoff Time
            </label>
            <input
              type="time"
              value={form.teacherEditCutoffTime || '17:00'}
              onChange={(e) => setForm({ ...form, teacherEditCutoffTime: e.target.value })}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-xs text-slate-800">
          <input
            type="checkbox"
            checked={Boolean(form.lockTeacherEditAfterCutoff)}
            onChange={(e) =>
              setForm({ ...form, lockTeacherEditAfterCutoff: e.target.checked })
            }
            className="rounded border-slate-300"
          />
          <span>Lock Teacher attendance submissions after daily cutoff time</span>
        </label>

        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Notification Event Triggers
          </h3>
          {[
            ['notifyAbsent', 'Notify when a student is marked Absent'],
            ['notifyLate', 'Notify when a student is marked Late'],
            ['notifyPendingClass', 'Notify when a class section has Pending daily attendance'],
            ['notifyCorrection', 'Notify when an attendance record is corrected'],
          ].map(([key, label]) => (
            <label key={key} className="flex items-center gap-2.5 text-xs text-slate-800">
              <input
                type="checkbox"
                checked={Boolean(form[key as keyof AttendanceSettings])}
                onChange={(e) => setForm({ ...form, [key]: e.target.checked })}
                className="rounded border-slate-300"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Delivery Channels (Dispatched only to verified parent/staff contacts)
          </h3>
          {[
            ['inAppEnabled', 'In-App Admin & Staff Notification Center'],
            ['emailEnabled', 'Email Dispatch (via verified email webhook)'],
            ['smsEnabled', 'SMS Dispatch (via configured SMS webhook)'],
            ['whatsappEnabled', 'WhatsApp Dispatch (via configured WhatsApp webhook)'],
          ].map(([key, label]) => (
            <label key={key} className="flex items-center gap-2.5 text-xs text-slate-800">
              <input
                type="checkbox"
                checked={Boolean(form[key as keyof AttendanceSettings])}
                onChange={(e) => setForm({ ...form, [key]: e.target.checked })}
                className="rounded border-slate-300"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Attendance Settings'}
        </button>
      </form>
    </div>
  );
}
