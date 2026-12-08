import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  KeyRound,
  Mail,
  MessageSquare,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { DEFAULT_SCHOOL_ID } from '../../lib/firebase';
import { makeSafeId } from '../../services/cmsService';
import {
  addQueryReply,
  assignParentQuery,
  deleteSubject,
  listHomeworkAllAdmin,
  listQueryAssignments,
  listQueryMessages,
  makeTeacherCode,
  saveSubject,
  saveTeacherWithSync,
  toggleTeacherAccountStatus,
  updateParentQueryStatus,
  uploadPortalFile,
} from '../../services/phase4Service';
import {
  AcademicSession,
  HomeworkAssignment,
  ParentQuery,
  ParentQueryStatus,
  QueryAssignment,
  QueryMessage,
  SchoolClass,
  SchoolSection,
  StaffInvite,
  SubjectItem,
  TeacherClassAssignment,
  TeacherProfile,
  TeacherSubjectAssignment,
} from '../../types/cms';
import { SecureAttachmentButton, SecurePortalImage } from '../portals/PortalMediaHelpers';

const TEACHER_PERMISSION_OPTIONS = [
  { key: 'teacher.portal', label: 'Teacher Portal Access' },
  { key: 'attendance.mark', label: 'Mark Class Attendance' },
  { key: 'homework.manage', label: 'Post Homework & Assignments' },
  { key: 'students.roster', label: 'View Class Student Roster' },
  { key: 'queries.reply', label: 'Reply to Assigned Parent Queries' },
];

const QUERY_STATUS_LABELS: Record<ParentQueryStatus, string> = {
  submitted: 'Submitted',
  under_review: 'Under Review',
  responded: 'Responded',
  resolved: 'Resolved',
  closed: 'Closed',
};

const QUERY_STATUS_STYLE: Record<ParentQueryStatus, string> = {
  submitted: 'border-amber-200 bg-amber-50 text-amber-900',
  under_review: 'border-sky-200 bg-sky-50 text-sky-900',
  responded: 'border-indigo-200 bg-indigo-50 text-indigo-900',
  resolved: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  closed: 'border-slate-200 bg-slate-100 text-slate-700',
};

// =========================================================================
// 1. ADMIN TEACHER MANAGEMENT MODULE
// =========================================================================
export function TeacherManagementModule({
  teachers,
  subjects,
  schoolClasses,
  schoolSections,
  sessions,
  canManage,
  onReload,
}: {
  teachers: TeacherProfile[];
  subjects: SubjectItem[];
  schoolClasses: SchoolClass[];
  schoolSections: SchoolSection[];
  sessions: AcademicSession[];
  canManage: boolean;
  onReload: () => Promise<void>;
}) {
  const { sendPasswordReset } = useAuth();
  const currentSession = sessions.find((s) => s.isCurrent)?.label || sessions[0]?.label || '2026-2027';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(teachers[0]?.id || null);

  const [formOpen, setFormOpen] = useState(false);
  const [isNew, setIsNew] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [form, setForm] = useState<TeacherProfile>({
    id: '',
    schoolId: DEFAULT_SCHOOL_ID,
    teacherCode: '',
    fullName: '',
    photoUrl: '',
    email: '',
    mobileNumber: '',
    qualification: '',
    designation: 'Assistant Teacher',
    assignedSubjects: [],
    assignedClasses: [],
    assignedSections: ['A'],
    joiningDate: new Date().toISOString().split('T')[0],
    accountStatus: 'active',
    permissions: ['teacher.portal', 'attendance.mark', 'homework.manage', 'students.roster', 'queries.reply'],
    bio: '',
  });

  const uniqueSectionNames = useMemo(() => {
    const names = new Set<string>(['A', 'B', 'C']);
    schoolSections.forEach((s) => {
      if (s.sectionName) names.add(s.sectionName);
    });
    return Array.from(names).sort();
  }, [schoolSections]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teachers.filter((t) => {
      if (statusFilter !== 'all' && t.accountStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        t.fullName.toLowerCase().includes(q) ||
        t.teacherCode.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q) ||
        t.designation.toLowerCase().includes(q) ||
        t.assignedSubjects.join(' ').toLowerCase().includes(q)
      );
    });
  }, [teachers, search, statusFilter]);

  const selected = useMemo(
    () => teachers.find((t) => t.id === selectedId) || filtered[0] || null,
    [teachers, filtered, selectedId],
  );

  const openNewForm = () => {
    setIsNew(true);
    setFeedback(null);
    setForm({
      id: makeSafeId('tch'),
      schoolId: DEFAULT_SCHOOL_ID,
      teacherCode: makeTeacherCode(),
      fullName: '',
      photoUrl: '',
      email: '',
      mobileNumber: '',
      qualification: '',
      designation: 'Assistant Teacher',
      assignedSubjects: [],
      assignedClasses: [],
      assignedSections: ['A'],
      joiningDate: new Date().toISOString().split('T')[0],
      accountStatus: 'active',
      permissions: ['teacher.portal', 'attendance.mark', 'homework.manage', 'students.roster', 'queries.reply'],
      bio: '',
    });
    setFormOpen(true);
  };

  const openEditForm = (t: TeacherProfile) => {
    setIsNew(false);
    setFeedback(null);
    setForm({
      ...t,
      assignedSubjects: [...(t.assignedSubjects || [])],
      assignedClasses: [...(t.assignedClasses || [])],
      assignedSections: [...(t.assignedSections?.length ? t.assignedSections : ['A'])],
      permissions: [...(t.permissions?.length ? t.permissions : ['teacher.portal', 'attendance.mark', 'homework.manage', 'queries.reply'])],
    });
    setFormOpen(true);
  };

  const toggleSelectionItem = (
    field: 'assignedSubjects' | 'assignedClasses' | 'assignedSections' | 'permissions',
    value: string,
  ) => {
    setForm((prev) => {
      const list = prev[field] || [];
      const exists = list.includes(value);
      return {
        ...prev,
        [field]: exists ? list.filter((x) => x !== value) : [...list, value],
      };
    });
  };

  const handlePhotoUpload = async (file: File) => {
    setUploadingPhoto(true);
    setFeedback(null);
    try {
      const res = await uploadPortalFile('teacher-photo', file);
      setForm((prev) => ({ ...prev, photoUrl: res.secureUrl }));
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Photo upload failed.' });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const saved = await saveTeacherWithSync({
        teacher: form,
        existingTeachers: teachers,
        allSubjects: subjects,
        academicSession: currentSession,
        isNew,
      });
      setFormOpen(false);
      setSelectedId(saved.id);
      setFeedback({
        type: 'ok',
        text: `Teacher ${saved.fullName} (${saved.teacherCode}) saved and synced with portal RBAC.`,
      });
      await onReload();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save teacher record.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (t: TeacherProfile) => {
    setSaving(true);
    setFeedback(null);
    try {
      const next = await toggleTeacherAccountStatus(t);
      setFeedback({
        type: 'ok',
        text: `${t.fullName} account is now ${next.toUpperCase()}.`,
      });
      await onReload();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to update status.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSendPasswordReset = async (email: string) => {
    setFeedback(null);
    try {
      await sendPasswordReset(email);
      setFeedback({
        type: 'ok',
        text: `Password reset instructions dispatched to ${email} (if password auth is registered for this account).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to trigger password reset email.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            Teacher Accounts &amp; Profiles
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Create teacher credentials, assign classes, sections, and subjects, and manage Teacher Portal permissions.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg hover:bg-[#1E3A66] whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add New Teacher</span>
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] font-medium text-slate-500">Total Faculty</p>
          <p className="font-display text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {teachers.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] font-medium text-slate-500">Active Portal Accounts</p>
          <p className="font-display text-2xl font-semibold text-emerald-700 mt-1 tabular-nums">
            {teachers.filter((t) => t.accountStatus === 'active').length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] font-medium text-slate-500">Inactive Accounts</p>
          <p className="font-display text-2xl font-semibold text-slate-700 mt-1 tabular-nums">
            {teachers.filter((t) => t.accountStatus !== 'active').length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] font-medium text-slate-500">Mapped Classes Covered</p>
          <p className="font-display text-2xl font-semibold text-[#162C4E] mt-1 tabular-nums">
            {new Set(teachers.flatMap((t) => t.assignedClasses || [])).size}
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-xl border text-xs ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(['all', 'active', 'inactive'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize ${
                statusFilter === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search teacher name, ID, email, subject..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      {/* Add/Edit Modal Drawer */}
      {formOpen && canManage && (
        <form
          onSubmit={handleSave}
          className="bg-white border border-slate-300 rounded-xl p-6 space-y-5 shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h3 className="font-display text-lg font-semibold text-slate-900">
                {isNew ? 'Register New Teacher Account' : `Edit Teacher — ${form.fullName}`}
              </h3>
              <p className="text-xs text-slate-500">
                Saving automatically provisions Teacher Portal access and class/subject links.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="p-1.5 hover:bg-slate-100 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Teacher ID *</label>
              <input
                type="text"
                required
                value={form.teacherCode}
                onChange={(e) => setForm({ ...form, teacherCode: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="Dr. Meera Subramanian"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Official Email *</label>
              <input
                type="email"
                required
                disabled={!isNew}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="teacher@alderbrook.edu"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Mobile Number *</label>
              <input
                type="text"
                required
                value={form.mobileNumber}
                onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })}
                placeholder="+91 98XXXXXXXX"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Qualification *</label>
              <input
                type="text"
                required
                value={form.qualification}
                onChange={(e) => setForm({ ...form, qualification: e.target.value })}
                placeholder="M.Sc. Physics, B.Ed."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Designation *</label>
              <input
                type="text"
                required
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
                placeholder="Senior PGT / Class Teacher"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Joining Date *</label>
              <input
                type="date"
                required
                value={form.joiningDate}
                onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Account Status</label>
              <select
                value={form.accountStatus}
                onChange={(e) =>
                  setForm({ ...form, accountStatus: e.target.value as 'active' | 'inactive' })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="active">Active (Portal Enabled)</option>
                <option value="inactive">Inactive (Access Revoked)</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Profile Photograph</label>
              <div className="flex items-center gap-2.5">
                <SecurePortalImage
                  src={form.photoUrl}
                  alt={form.fullName || 'Teacher'}
                  fallbackText={form.fullName || 'T'}
                  className="w-10 h-10 rounded-lg object-cover border border-slate-200"
                />
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50 font-medium">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingPhoto ? 'Uploading...' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    disabled={uploadingPhoto}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handlePhotoUpload(f);
                    }}
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Assigned Subjects */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700">Assigned Subjects</p>
            <div className="flex flex-wrap gap-2">
              {subjects.map((sub) => {
                const checked = form.assignedSubjects.includes(sub.name);
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => toggleSelectionItem('assignedSubjects', sub.name)}
                    className={`px-3 py-1.5 text-xs rounded-lg border transition-colors ${
                      checked
                        ? 'bg-[#162C4E] text-white border-[#162C4E]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {sub.name} ({sub.code})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Assigned Classes */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700">Assigned Classes</p>
            <div className="flex flex-wrap gap-2">
              {schoolClasses.map((cls) => {
                const checked = form.assignedClasses.includes(cls.className);
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => toggleSelectionItem('assignedClasses', cls.className)}
                    className={`px-3 py-1.5 text-xs rounded-lg border transition-colors ${
                      checked
                        ? 'bg-[#162C4E] text-white border-[#162C4E]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {cls.className}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Assigned Sections */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700">Assigned Sections</p>
            <div className="flex flex-wrap gap-2">
              {uniqueSectionNames.map((sec) => {
                const checked = form.assignedSections.includes(sec);
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => toggleSelectionItem('assignedSections', sec)}
                    className={`px-3 py-1.5 text-xs rounded-lg border transition-colors ${
                      checked
                        ? 'bg-[#9A6B2F] text-white border-[#9A6B2F]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Section {sec}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Permissions & Bio */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">Teacher Portal Permissions</p>
              <div className="space-y-1.5 bg-slate-50 border border-slate-200 rounded-lg p-3">
                {TEACHER_PERMISSION_OPTIONS.map((opt) => (
                  <label key={opt.key} className="flex items-center gap-2 text-xs text-slate-800">
                    <input
                      type="checkbox"
                      checked={form.permissions.includes(opt.key)}
                      onChange={() => toggleSelectionItem('permissions', opt.key)}
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Faculty Biography / Academic Note
              </label>
              <textarea
                rows={4}
                value={form.bio || ''}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
                placeholder="Teaching specialization, mentorship focus, or department responsibilities..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-xs font-semibold border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploadingPhoto}
              className="px-5 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-50"
            >
              {saving ? 'Saving Teacher...' : isNew ? 'Create Teacher Account' : 'Save Teacher Updates'}
            </button>
          </div>
        </form>
      )}

      {/* Directory Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 max-h-[640px] overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              No teacher accounts found matching your filter.
            </p>
          ) : (
            filtered.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedId(t.id)}
                className={`w-full text-left p-4 hover:bg-slate-50 flex items-center justify-between gap-3 ${
                  selected?.id === t.id ? 'bg-slate-50 ring-1 ring-inset ring-[#162C4E]/30' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <SecurePortalImage
                    src={t.photoUrl}
                    alt={t.fullName}
                    fallbackText={t.fullName}
                    className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] text-[#9A6B2F] tabular-nums">
                      {t.teacherCode} · {t.designation}
                    </p>
                    <p className="font-semibold text-slate-900 text-sm truncate">{t.fullName}</p>
                    <p className="text-xs text-slate-500 truncate">{t.email}</p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span
                    className={`block text-[11px] font-semibold ${
                      t.accountStatus === 'active' ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    {t.accountStatus === 'active' ? 'Active' : 'Inactive'}
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {t.assignedClasses?.length || 0} class(es)
                  </span>
                </div>
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-7">
          {selected ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div className="flex items-center gap-4">
                  <SecurePortalImage
                    src={selected.photoUrl}
                    alt={selected.fullName}
                    fallbackText={selected.fullName}
                    className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                  />
                  <div>
                    <p className="font-mono text-xs text-[#9A6B2F]">{selected.teacherCode}</p>
                    <h3 className="font-display text-2xl font-semibold text-slate-900">
                      {selected.fullName}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {selected.designation} · {selected.qualification}
                    </p>
                  </div>
                </div>

                {canManage && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openEditForm(selected)}
                      className="px-3.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                    >
                      Edit Profile
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleToggleStatus(selected)}
                      className={`px-3.5 py-1.5 text-xs font-semibold border rounded-lg whitespace-nowrap ${
                        selected.accountStatus === 'active'
                          ? 'border-amber-300 bg-amber-50 text-amber-900'
                          : 'border-emerald-300 bg-emerald-50 text-emerald-900'
                      }`}
                    >
                      {selected.accountStatus === 'active' ? 'Deactivate Account' : 'Activate Account'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSendPasswordReset(selected.email)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Reset Password</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="text-slate-500">Official Email</p>
                  <p className="font-semibold text-slate-900 mt-0.5">{selected.email}</p>
                </div>
                <div>
                  <p className="text-slate-500">Mobile Number</p>
                  <p className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                    {selected.mobileNumber}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Joining Date</p>
                  <p className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                    {selected.joiningDate}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Portal Account Status</p>
                  <p
                    className={`font-semibold mt-0.5 uppercase ${
                      selected.accountStatus === 'active' ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {selected.accountStatus}
                  </p>
                </div>
              </div>

              <div className="space-y-3 border-t border-slate-200 pt-4 text-xs">
                <div>
                  <p className="text-slate-500 font-semibold uppercase tracking-wider text-[11px] mb-1.5">
                    Assigned Subjects ({selected.assignedSubjects?.length || 0})
                  </p>
                  <p className="text-slate-800">
                    {selected.assignedSubjects?.length
                      ? selected.assignedSubjects.join(' · ')
                      : 'No subjects assigned yet.'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 font-semibold uppercase tracking-wider text-[11px] mb-1.5">
                    Assigned Classes &amp; Sections
                  </p>
                  <p className="text-slate-800">
                    Classes:{' '}
                    <strong>
                      {selected.assignedClasses?.length
                        ? selected.assignedClasses.join(', ')
                        : 'None'}
                    </strong>{' '}
                    · Sections:{' '}
                    <strong>
                      {selected.assignedSections?.length
                        ? selected.assignedSections.join(', ')
                        : 'A'}
                    </strong>
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 font-semibold uppercase tracking-wider text-[11px] mb-1.5">
                    Granted Permissions
                  </p>
                  <p className="font-mono text-[11px] text-slate-700">
                    {(selected.permissions || []).join(', ')}
                  </p>
                </div>
                {selected.bio && (
                  <div>
                    <p className="text-slate-500 font-semibold uppercase tracking-wider text-[11px] mb-1">
                      Faculty Note
                    </p>
                    <p className="text-slate-700 leading-relaxed">{selected.bio}</p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Select a teacher profile to inspect assignments, permissions, and account status.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 2. ADMIN SUBJECTS & ACADEMICS ASSIGNMENT MATRIX MODULE
// =========================================================================
export function SubjectsAndAcademicsAdminModule({
  subjects,
  schoolClasses,
  teacherClassAssignments,
  teacherSubjectAssignments,
  canManage,
  onReload,
}: {
  subjects: SubjectItem[];
  schoolClasses: SchoolClass[];
  teacherClassAssignments: TeacherClassAssignment[];
  teacherSubjectAssignments: TeacherSubjectAssignment[];
  canManage: boolean;
  onReload: () => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [department, setDepartment] = useState('');
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [allHomework, setAllHomework] = useState<HomeworkAssignment[]>([]);

  useEffect(() => {
    void listHomeworkAllAdmin()
      .then(setAllHomework)
      .catch(() => setAllHomework([]));
  }, [subjects.length]);

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      await saveSubject({
        id: makeSafeId('subj'),
        schoolId: DEFAULT_SCHOOL_ID,
        name,
        code,
        department,
        applicableClasses: selectedClasses,
        active: true,
        displayOrder: subjects.length + 1,
      });
      setName('');
      setCode('');
      setDepartment('');
      setSelectedClasses([]);
      setMsg('Subject added to school curriculum catalog.');
      await onReload();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">
          Subjects, Teaching Matrix &amp; Homework Oversight
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Manage school subjects, review class-teacher mappings, and oversee published homework and assignments.
        </p>
      </div>

      {msg && (
        <p className="text-xs bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-2.5 rounded-xl">
          {msg}
        </p>
      )}

      {canManage && (
        <form onSubmit={handleAddSubject} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="font-semibold text-slate-900 text-sm flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#162C4E]" />
            <span>Add Academic Subject</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Subject Name (e.g., Economics)"
              className="px-3 py-2 border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Subject Code (e.g., ECON-101)"
              className="px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="Department (e.g., Humanities)"
              className="px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {schoolClasses.map((c) => {
              const on = selectedClasses.includes(c.className);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() =>
                    setSelectedClasses((prev) =>
                      on ? prev.filter((x) => x !== c.className) : [...prev, c.className],
                    )
                  }
                  className={`px-2.5 py-1 text-xs rounded border ${
                    on ? 'bg-[#162C4E] text-white border-[#162C4E]' : 'bg-white border-slate-300 text-slate-700'
                  }`}
                >
                  {c.className}
                </button>
              );
            })}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{saving ? 'Adding...' : 'Save Subject'}</span>
          </button>
        </form>
      )}

      {/* Subjects List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h3 className="font-semibold text-sm text-slate-900">
            Curriculum Subjects ({subjects.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Code</th>
                <th className="py-2.5 px-4 font-semibold">Subject</th>
                <th className="py-2.5 px-4 font-semibold">Department</th>
                <th className="py-2.5 px-4 font-semibold">Classes</th>
                {canManage && <th className="py-2.5 px-4 font-semibold text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {subjects.map((sub) => (
                <tr key={sub.id}>
                  <td className="py-2.5 px-4 font-mono font-semibold text-[#9A6B2F]">{sub.code}</td>
                  <td className="py-2.5 px-4 font-semibold text-slate-900">{sub.name}</td>
                  <td className="py-2.5 px-4 text-slate-600">{sub.department || 'General'}</td>
                  <td className="py-2.5 px-4 text-slate-600">
                    {sub.applicableClasses?.length ? sub.applicableClasses.join(', ') : 'All Classes'}
                  </td>
                  {canManage && (
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteSubject(sub.id);
                          await onReload();
                        }}
                        className="text-red-700 hover:underline inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Teacher Assignment Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
            <h3 className="font-semibold text-sm text-slate-900">
              Teacher Class-Section Assignments ({teacherClassAssignments.length})
            </h3>
          </div>
          {teacherClassAssignments.length === 0 ? (
            <p className="p-6 text-xs text-slate-500">
              No teacher class-section links created yet. Assign classes inside Teacher Accounts &amp; Profiles.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto text-xs">
              {teacherClassAssignments.map((a) => (
                <div key={a.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">{a.teacherName}</p>
                    <p className="text-slate-500">{a.teacherEmail}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-[#162C4E]">
                      {a.className} — Sec {a.sectionName}
                    </p>
                    <p className="text-slate-500">{a.academicSession}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
            <h3 className="font-semibold text-sm text-slate-900">
              Teacher Subject Allocations ({teacherSubjectAssignments.length})
            </h3>
          </div>
          {teacherSubjectAssignments.length === 0 ? (
            <p className="p-6 text-xs text-slate-500">
              No teacher subject allocations created yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto text-xs">
              {teacherSubjectAssignments.map((a) => (
                <div key={a.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">{a.subjectName}</p>
                    <p className="text-slate-500">{a.teacherName}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-[#162C4E]">{a.className}</p>
                    <p className="text-slate-500">Sec {a.sectionName}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Homework Oversight */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <h3 className="font-semibold text-sm text-slate-900">
            Recent Teacher Homework &amp; Assignments ({allHomework.length})
          </h3>
        </div>
        {allHomework.length === 0 ? (
          <p className="p-6 text-xs text-slate-500">No homework or assignments posted by teachers yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {allHomework.slice(0, 20).map((hw) => (
              <div key={hw.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">
                    [{hw.itemType.toUpperCase()}] {hw.title}
                  </p>
                  <p className="text-slate-500">
                    {hw.className} ({hw.sectionName}) · {hw.subjectName} · By {hw.createdByName}
                  </p>
                </div>
                <div className="text-right tabular-nums">
                  <span className="font-semibold text-slate-800 uppercase">{hw.status}</span>
                  <p className="text-slate-500">Due {hw.dueDate}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// =========================================================================
// 3. ADMIN PARENT QUERIES & COMMUNICATION INBOX
// =========================================================================
export function ParentQueriesAdminModule({
  queries,
  teachers,
  staffInvites,
  onReload,
}: {
  queries: ParentQuery[];
  teachers: TeacherProfile[];
  staffInvites: StaffInvite[];
  onReload: () => Promise<void>;
}) {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ParentQueryStatus>('all');
  const [selectedId, setSelectedId] = useState<string | null>(queries[0]?.id || null);

  const [messages, setMessages] = useState<QueryMessage[]>([]);
  const [assignments, setAssignments] = useState<QueryAssignment[]>([]);
  const [assigneeEmail, setAssigneeEmail] = useState('');
  const [assignNote, setAssignNote] = useState('');
  const [replyText, setReplyText] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const assigneeOptions = useMemo(() => {
    const map = new Map<string, { email: string; name: string; label: string }>();
    teachers
      .filter((t) => t.accountStatus === 'active')
      .forEach((t) => {
        const email = t.email.toLowerCase();
        map.set(email, {
          email,
          name: t.fullName,
          label: `${t.fullName} (Teacher — ${t.assignedClasses.join(', ') || 'Faculty'})`,
        });
      });
    staffInvites
      .filter((s) => s.active)
      .forEach((s) => {
        const email = s.email.toLowerCase();
        if (!map.has(email)) {
          map.set(email, {
            email,
            name: s.name || s.email,
            label: `${s.name || s.email} (${s.role.replace(/_/g, ' ')})`,
          });
        }
      });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [teachers, staffInvites]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return queries.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.queryCode.toLowerCase().includes(q) ||
        item.subject.toLowerCase().includes(q) ||
        item.parentName.toLowerCase().includes(q) ||
        item.studentName.toLowerCase().includes(q) ||
        item.className.toLowerCase().includes(q)
      );
    });
  }, [queries, search, statusFilter]);

  const selected = useMemo(
    () => queries.find((q) => q.id === selectedId) || filtered[0] || null,
    [queries, filtered, selectedId],
  );

  useEffect(() => {
    if (!selected || !user?.email) {
      setMessages([]);
      setAssignments([]);
      return;
    }
    setAssigneeEmail(selected.assignedToEmail || '');
    void Promise.all([
      listQueryMessages({
        queryId: selected.id,
        viewerRole: 'admin',
        viewerEmail: user.email,
      }),
      listQueryAssignments(selected.id),
    ])
      .then(([msgs, asg]) => {
        setMessages(msgs);
        setAssignments(asg);
      })
      .catch(() => {
        setMessages([]);
        setAssignments([]);
      });
  }, [selected, user?.email]);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !assigneeEmail) return;
    const target = assigneeOptions.find((o) => o.email === assigneeEmail);
    setBusy(true);
    setFeedback(null);
    try {
      await assignParentQuery({
        queryItem: selected,
        assignedToEmail: assigneeEmail,
        assignedToName: target?.name || assigneeEmail,
        note: assignNote,
      });
      setAssignNote('');
      setFeedback(`Assigned ${selected.queryCode} to ${target?.name || assigneeEmail}.`);
      await onReload();
    } finally {
      setBusy(false);
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !replyText.trim() || !user?.email) return;
    setBusy(true);
    setFeedback(null);
    try {
      await addQueryReply({
        queryItem: selected,
        senderRole: 'admin',
        senderName: user.displayName || user.email,
        message: replyText,
      });
      setReplyText('');
      const msgs = await listQueryMessages({
        queryId: selected.id,
        viewerRole: 'admin',
        viewerEmail: user.email,
      });
      setMessages(msgs);
      setFeedback('Official reply posted and parent notified.');
      await onReload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">
          Parent Queries &amp; Support Inbox
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Triage parent enquiries, route tickets to assigned class teachers or staff, and manage official responses.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 justify-between">
        <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(['all', 'submitted', 'under_review', 'responded', 'resolved', 'closed'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                statusFilter === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {st === 'all' ? 'All' : QUERY_STATUS_LABELS[st]}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ticket ID, parent, student, subject..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 max-h-[680px] overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              No parent queries found for this filter.
            </p>
          ) : (
            filtered.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  setSelectedId(q.id);
                  setFeedback(null);
                }}
                className={`w-full text-left p-4 hover:bg-slate-50 space-y-1 ${
                  selected?.id === q.id ? 'bg-slate-50 ring-1 ring-inset ring-[#162C4E]/30' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#9A6B2F]">
                    {q.queryCode} · {q.category}
                  </span>
                  <span className={`px-2 py-0.5 border rounded text-[10px] font-semibold ${QUERY_STATUS_STYLE[q.status]}`}>
                    {QUERY_STATUS_LABELS[q.status]}
                  </span>
                </div>
                <p className="font-semibold text-sm text-slate-900 line-clamp-1">{q.subject}</p>
                <p className="text-xs text-slate-600">
                  {q.parentName} · {q.studentName} ({q.className}-{q.sectionName})
                </p>
                <p className="text-[11px] text-slate-500">
                  {q.assignedToName ? `Assigned: ${q.assignedToName}` : 'Unassigned'}
                </p>
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-7">
          {selected ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              {feedback && (
                <p className="text-xs bg-emerald-50 border border-emerald-200 text-emerald-900 px-3.5 py-2.5 rounded-lg">
                  {feedback}
                </p>
              )}

              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <p className="font-mono text-xs text-[#9A6B2F]">
                    {selected.queryCode} · {selected.category}
                  </p>
                  <h3 className="font-display text-xl font-semibold text-slate-900">
                    {selected.subject}
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">
                    Parent: <strong>{selected.parentName}</strong> ({selected.parentEmail}) · Student:{' '}
                    <strong>{selected.studentName}</strong> ({selected.className} - Sec{' '}
                    {selected.sectionName})
                  </p>
                </div>

                <select
                  value={selected.status}
                  onChange={async (e) => {
                    await updateParentQueryStatus(selected, e.target.value as ParentQueryStatus);
                    await onReload();
                  }}
                  className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                >
                  {(Object.keys(QUERY_STATUS_LABELS) as ParentQueryStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {QUERY_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3 text-xs">
                <p className="text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {selected.description}
                </p>
                {selected.attachmentSecureUrl && (
                  <SecureAttachmentButton
                    secureUrl={selected.attachmentSecureUrl}
                    fileName={selected.attachmentFileName || 'attachment'}
                  />
                )}
              </div>

              {/* Assign to Teacher / Staff */}
              <form
                onSubmit={handleAssign}
                className="border border-slate-200 rounded-lg p-4 space-y-3 bg-slate-50/70"
              >
                <p className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#162C4E]" />
                  <span>Route &amp; Assign Ticket</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <select
                    required
                    value={assigneeEmail}
                    onChange={(e) => setAssigneeEmail(e.target.value)}
                    className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Select Teacher or Staff Member...</option>
                    {assigneeOptions.map((opt) => (
                      <option key={opt.email} value={opt.email}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={assignNote}
                    onChange={(e) => setAssignNote(e.target.value)}
                    placeholder="Optional internal routing note..."
                    className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy || !assigneeEmail}
                  className="px-4 py-1.5 text-xs font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-50"
                >
                  {busy ? 'Assigning...' : 'Assign Ticket'}
                </button>
                {assignments.length > 0 && (
                  <p className="text-[11px] text-slate-500">
                    Latest assignment: {assignments[0].assignedToName} (by {assignments[0].assignedByEmail})
                  </p>
                )}
              </form>

              {/* Conversation Thread */}
              <div className="space-y-3 border-t border-slate-200 pt-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Conversation Thread ({messages.length})</span>
                </p>
                <div className="space-y-2.5 max-h-64 overflow-y-auto">
                  {messages.length === 0 ? (
                    <p className="text-xs text-slate-500">No replies posted yet.</p>
                  ) : (
                    messages.map((m) => (
                      <div
                        key={m.id}
                        className={`p-3 rounded-lg border text-xs ${
                          m.senderRole === 'parent'
                            ? 'bg-white border-slate-200'
                            : 'bg-[#FAF9F6] border-[#9A6B2F]/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-semibold text-slate-900">
                            {m.senderName} ({m.senderRole})
                          </span>
                          <span className="text-[11px] text-slate-500">{m.senderEmail}</span>
                        </div>
                        <p className="text-slate-700 whitespace-pre-wrap">{m.message}</p>
                        {m.attachmentSecureUrl && (
                          <div className="mt-2">
                            <SecureAttachmentButton
                              secureUrl={m.attachmentSecureUrl}
                              fileName={m.attachmentFileName || 'reply-attachment'}
                            />
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleReply} className="space-y-2.5 pt-2">
                  <textarea
                    rows={3}
                    required
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write an official administrative response to the parent..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    disabled={busy || !replyText.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{busy ? 'Sending...' : 'Send Official Reply'}</span>
                  </button>
                </form>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Select a parent query from the inbox to review details, assign to faculty, or reply.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
