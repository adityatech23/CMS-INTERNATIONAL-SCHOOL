import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  KeyRound,
  Link2,
  Printer,
  Search,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Webhook,
  X,
} from 'lucide-react';
import {
  AcademicSession,
  AdmissionApplication,
  AdmissionEnquiry,
  EnquiryFollowup,
  NotificationLog,
  ParentRecord,
  ParentVerificationRecord,
  SchoolClass,
  StudentRecord,
} from '../../types/cms';
import { useAuth } from '../../context/AuthContext';
import { exportRowsToCsv, exportRowsToExcelXml } from '../../lib/exportUtils';
import {
  fetchNotificationProviderStatus,
  linkStudentToParent,
  markNotificationRead,
  saveParentRecord,
} from '../../services/phase2Service';
import {
  createNewParentWithAccount,
  listParentVerificationRecords,
  syncSingleParentAccountAndServer,
} from '../../services/phase4Service';

function getRecordDateStr(item: { submittedDate?: string; createdAt?: unknown }): string {
  if (item.submittedDate) return item.submittedDate;
  const ts = item.createdAt as { toDate?: () => Date } | undefined;
  if (ts && typeof ts.toDate === 'function') {
    return ts.toDate().toISOString().split('T')[0];
  }
  return '';
}

// --- 1. Parent / Guardian Management Module ---
export function ParentManagementModule({
  parents,
  students,
  canEdit,
  onReload,
}: {
  parents: ParentRecord[];
  students: StudentRecord[];
  canEdit: boolean;
  onReload: () => Promise<void>;
}) {
  const { sendPasswordReset } = useAuth();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'verified' | 'unverified'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(parents[0]?.id || null);

  const [editMode, setEditMode] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [verifications, setVerifications] = useState<ParentVerificationRecord[]>([]);

  const [editForm, setEditForm] = useState({
    fullName: '',
    relationship: 'Father' as ParentRecord['relationship'],
    contactNumber: '',
    alternateNumber: '',
    email: '',
    address: '',
    occupation: '',
    contactVerified: false,
    accountStatus: 'active' as ParentRecord['accountStatus'],
  });

  const [newParentForm, setNewParentForm] = useState({
    fullName: '',
    relationship: 'Father' as ParentRecord['relationship'],
    contactNumber: '',
    alternateNumber: '',
    email: '',
    address: '',
    occupation: '',
    accountStatus: 'active' as ParentRecord['accountStatus'],
    contactVerified: true,
    linkedStudentIds: [] as string[],
  });

  // Link child state
  const [linkStudentId, setLinkStudentId] = useState('');
  const [linkRel, setLinkRel] = useState('Guardian');
  const [linkPrimary, setLinkPrimary] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return parents.filter((p) => {
      if (statusFilter === 'verified' && !p.contactVerified) return false;
      if (statusFilter === 'unverified' && p.contactVerified) return false;
      if (!q) return true;
      return (
        p.fullName.toLowerCase().includes(q) ||
        p.parentCode.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.contactNumber.toLowerCase().includes(q)
      );
    });
  }, [parents, search, statusFilter]);

  const selected = useMemo(
    () => parents.find((p) => p.id === selectedId) || filtered[0] || null,
    [parents, filtered, selectedId],
  );

  useEffect(() => {
    if (!selected?.email) {
      setVerifications([]);
      return;
    }
    void listParentVerificationRecords(selected.email)
      .then(setVerifications)
      .catch(() => setVerifications([]));
  }, [selected?.email, parents.length]);

  const linkedStudents = useMemo(() => {
    if (!selected) return [];
    const linkedSet = new Set(selected.linkedStudentDocIds || []);
    return students.filter((s) => linkedSet.has(s.id) || s.primaryParentId === selected.id);
  }, [selected, students]);

  const linkableStudents = useMemo(() => {
    if (!selected) return [];
    const linkedSet = new Set(selected.linkedStudentDocIds || []);
    return students.filter((s) => !linkedSet.has(s.id));
  }, [selected, students]);

  const startEdit = (p: ParentRecord) => {
    setEditForm({
      fullName: p.fullName,
      relationship: p.relationship,
      contactNumber: p.contactNumber,
      alternateNumber: p.alternateNumber || '',
      email: p.email,
      address: p.address,
      occupation: p.occupation || '',
      contactVerified: p.contactVerified,
      accountStatus: p.accountStatus,
    });
    setFeedback(null);
    setErrorMsg(null);
    setEditMode(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const updatedParent: ParentRecord = {
        ...selected,
        ...editForm,
      };
      await saveParentRecord(updatedParent);
      await syncSingleParentAccountAndServer({
        parent: updatedParent,
        students,
        verificationEvent: {
          verificationType: 'portal_activated',
          verified: updatedParent.accountStatus === 'active',
          notes: `Updated guardian profile and set portal status to ${updatedParent.accountStatus}.`,
        },
      });
      setEditMode(false);
      setFeedback('Guardian profile updated and synced with Parent Portal.');
      await onReload();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save parent updates.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateParent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const selectedStudents = students.filter((s) => newParentForm.linkedStudentIds.includes(s.id));
      const created = await createNewParentWithAccount({
        fullName: newParentForm.fullName,
        email: newParentForm.email,
        contactNumber: newParentForm.contactNumber,
        alternateNumber: newParentForm.alternateNumber,
        address: newParentForm.address,
        relationship: newParentForm.relationship,
        occupation: newParentForm.occupation,
        accountStatus: newParentForm.accountStatus,
        contactVerified: newParentForm.contactVerified,
        linkedStudents: selectedStudents,
        allStudents: students,
        existingParents: parents,
      });
      setCreateOpen(false);
      setSelectedId(created.id);
      setNewParentForm({
        fullName: '',
        relationship: 'Father',
        contactNumber: '',
        alternateNumber: '',
        email: '',
        address: '',
        occupation: '',
        accountStatus: 'active',
        contactVerified: true,
        linkedStudentIds: [],
      });
      setFeedback(`Created parent portal account for ${created.fullName} (${created.parentCode}).`);
      await onReload();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create parent account.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleVerified = async (p: ParentRecord) => {
    setSaving(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const updatedParent: ParentRecord = {
        ...p,
        contactVerified: !p.contactVerified,
      };
      await saveParentRecord(updatedParent);
      await syncSingleParentAccountAndServer({
        parent: updatedParent,
        students,
        verificationEvent: {
          verificationType: 'contact_verified',
          verified: updatedParent.contactVerified,
          notes: `Contact verification marked as ${updatedParent.contactVerified ? 'Verified' : 'Unverified'}.`,
        },
      });
      setFeedback(`Contact marked as ${!p.contactVerified ? 'Verified' : 'Unverified'}.`);
      await onReload();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update verification status.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePortalStatus = async (p: ParentRecord) => {
    setSaving(true);
    setFeedback(null);
    setErrorMsg(null);
    const nextStatus: ParentRecord['accountStatus'] =
      p.accountStatus === 'active' ? 'inactive' : 'active';
    try {
      const updatedParent: ParentRecord = { ...p, accountStatus: nextStatus };
      await saveParentRecord(updatedParent);
      await syncSingleParentAccountAndServer({
        parent: updatedParent,
        students,
        verificationEvent: {
          verificationType: 'portal_activated',
          verified: nextStatus === 'active',
          notes: `Parent Portal account status changed to ${nextStatus}.`,
        },
      });
      setFeedback(`Parent Portal status set to ${nextStatus.toUpperCase()}.`);
      await onReload();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update portal status.');
    } finally {
      setSaving(false);
    }
  };

  const handleLinkStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !linkStudentId) return;
    const stu = students.find((s) => s.id === linkStudentId);
    if (!stu) return;
    setSaving(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await linkStudentToParent(selected, stu, linkRel, linkPrimary);
      const updatedParent: ParentRecord = {
        ...selected,
        linkedStudentDocIds: Array.from(new Set([...(selected.linkedStudentDocIds || []), stu.id])),
      };
      await syncSingleParentAccountAndServer({
        parent: updatedParent,
        students,
        verificationEvent: {
          verificationType: 'student_linked',
          verified: true,
          notes: `Linked student ${stu.fullName} (${stu.studentId}) as ${linkRel}.`,
        },
      });
      setLinkStudentId('');
      setLinkPrimary(false);
      setFeedback(`Linked ${stu.fullName} (${stu.studentId}) to ${selected.fullName}.`);
      await onReload();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to link student.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            Parents, Guardians &amp; Portal Accounts
          </h2>
          <p className="text-sm text-slate-600">
            Create parent portal accounts, manage contact verification, link siblings, and control Parent Portal login access.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3 text-xs text-slate-600 tabular-nums">
            <span>
              Total Guardians: <strong className="text-slate-900">{parents.length}</strong>
            </span>
            <span>·</span>
            <span>
              Active Portal:{' '}
              <strong className="text-emerald-700">
                {parents.filter((p) => p.accountStatus === 'active').length}
              </strong>
            </span>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setCreateOpen(!createOpen);
                setErrorMsg(null);
                setFeedback(null);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg hover:bg-[#1E3A66] whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Create Parent Account</span>
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-900 text-xs px-4 py-3 rounded-xl">
          {errorMsg}
        </div>
      )}

      {createOpen && canEdit && (
        <form
          onSubmit={handleCreateParent}
          className="bg-white border border-slate-300 rounded-xl p-6 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h3 className="font-display text-lg font-semibold text-slate-900">
              Create New Parent Portal Account
            </h3>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="p-1 hover:bg-slate-100 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Parent Full Name *</label>
              <input
                type="text"
                required
                value={newParentForm.fullName}
                onChange={(e) => setNewParentForm({ ...newParentForm, fullName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Email Address (Login) *</label>
              <input
                type="email"
                required
                value={newParentForm.email}
                onChange={(e) => setNewParentForm({ ...newParentForm, email: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Primary Mobile *</label>
              <input
                type="text"
                required
                value={newParentForm.contactNumber}
                onChange={(e) =>
                  setNewParentForm({ ...newParentForm, contactNumber: e.target.value })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Relationship</label>
              <select
                value={newParentForm.relationship}
                onChange={(e) =>
                  setNewParentForm({
                    ...newParentForm,
                    relationship: e.target.value as ParentRecord['relationship'],
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="Father">Father</option>
                <option value="Mother">Mother</option>
                <option value="Guardian">Guardian</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Portal Status</label>
              <select
                value={newParentForm.accountStatus}
                onChange={(e) =>
                  setNewParentForm({
                    ...newParentForm,
                    accountStatus: e.target.value as ParentRecord['accountStatus'],
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="active">Active (Login Enabled)</option>
                <option value="pending_portal">Pending Portal Onboarding</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Occupation</label>
              <input
                type="text"
                value={newParentForm.occupation}
                onChange={(e) => setNewParentForm({ ...newParentForm, occupation: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Residential Address *</label>
              <input
                type="text"
                required
                value={newParentForm.address}
                onChange={(e) => setNewParentForm({ ...newParentForm, address: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={newParentForm.contactVerified}
                  onChange={(e) =>
                    setNewParentForm({ ...newParentForm, contactVerified: e.target.checked })
                  }
                />
                <span>Mark Contact Verified</span>
              </label>
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            <p className="font-semibold text-slate-700">Link Children (Multi-Child Support)</p>
            <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg p-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {students.map((stu) => {
                const checked = newParentForm.linkedStudentIds.includes(stu.id);
                return (
                  <label key={stu.id} className="flex items-center gap-2 text-slate-800">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setNewParentForm((prev) => ({
                          ...prev,
                          linkedStudentIds: checked
                            ? prev.linkedStudentIds.filter((id) => id !== stu.id)
                            : [...prev.linkedStudentIds, stu.id],
                        }))
                      }
                    />
                    <span className="truncate">
                      {stu.fullName} ({stu.className}-{stu.sectionName})
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-xs border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-50"
            >
              {saving ? 'Creating...' : 'Create & Activate Parent Account'}
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(['all', 'verified', 'unverified'] as const).map((st) => (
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
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search guardian, code, phone, email..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left List */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 max-h-[640px] overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              No parent or guardian records match your filters.
            </p>
          ) : (
            filtered.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setSelectedId(p.id);
                  setEditMode(false);
                  setFeedback(null);
                }}
                className={`w-full text-left p-4 hover:bg-slate-50 flex items-center justify-between gap-3 ${
                  selected?.id === p.id ? 'bg-slate-50 border-l-4 border-l-[#162C4E]' : ''
                }`}
              >
                <div className="min-w-0">
                  <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {p.parentCode} · {p.relationship}
                  </p>
                  <p className="font-semibold text-slate-900 text-sm truncate">{p.fullName}</p>
                  <p className="text-xs text-slate-600 truncate">
                    {p.contactNumber} · {p.email}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span
                    className={`block text-[11px] font-semibold ${
                      p.contactVerified ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {p.contactVerified ? 'Verified' : 'Pending Check'}
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {p.linkedStudentDocIds?.length || 0} child(ren)
                  </span>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Right Detail */}
        <div className="lg:col-span-7">
          {selected ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              {feedback && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs px-4 py-2.5 rounded-lg flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>{feedback}</span>
                </div>
              )}

              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <p className="font-mono text-xs text-[#9A6B2F]">{selected.parentCode}</p>
                  <h3 className="font-display text-2xl font-semibold text-slate-900">
                    {selected.fullName}
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {selected.relationship} · Portal Status:{' '}
                    <span className="font-semibold uppercase text-slate-800">
                      {selected.accountStatus.replace('_', ' ')}
                    </span>
                  </p>
                </div>
                {canEdit && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleToggleVerified(selected)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                        selected.contactVerified
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                          : 'border-amber-300 bg-amber-50 text-amber-900'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>
                        {selected.contactVerified ? 'Contact Verified' : 'Verify Contact'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleTogglePortalStatus(selected)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                        selected.accountStatus === 'active'
                          ? 'border-amber-300 bg-amber-50 text-amber-900'
                          : 'border-emerald-300 bg-emerald-50 text-emerald-900'
                      }`}
                    >
                      {selected.accountStatus === 'active' ? 'Deactivate Portal' : 'Activate Portal'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setErrorMsg(null);
                        try {
                          await sendPasswordReset(selected.email);
                          setFeedback(`Password reset instructions sent to ${selected.email}.`);
                        } catch (err) {
                          setErrorMsg(err instanceof Error ? err.message : 'Unable to send reset email.');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Reset Password</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => (editMode ? setEditMode(false) : startEdit(selected))}
                      className="px-3.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      {editMode ? 'Cancel' : 'Edit Guardian'}
                    </button>
                  </div>
                )}
              </div>

              {editMode ? (
                <form onSubmit={handleSaveEdit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Full Name</label>
                      <input
                        type="text"
                        required
                        value={editForm.fullName}
                        onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Relationship
                      </label>
                      <select
                        value={editForm.relationship}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            relationship: e.target.value as ParentRecord['relationship'],
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="Father">Father</option>
                        <option value="Mother">Mother</option>
                        <option value="Guardian">Guardian</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Primary Phone
                      </label>
                      <input
                        type="text"
                        required
                        value={editForm.contactNumber}
                        onChange={(e) =>
                          setEditForm({ ...editForm, contactNumber: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Alternate Phone
                      </label>
                      <input
                        type="text"
                        value={editForm.alternateNumber}
                        onChange={(e) =>
                          setEditForm({ ...editForm, alternateNumber: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Email</label>
                      <input
                        type="email"
                        required
                        value={editForm.email}
                        onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Occupation</label>
                      <input
                        type="text"
                        value={editForm.occupation}
                        onChange={(e) => setEditForm({ ...editForm, occupation: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Portal Account Status
                      </label>
                      <select
                        value={editForm.accountStatus}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            accountStatus: e.target.value as ParentRecord['accountStatus'],
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="active">Active</option>
                        <option value="pending_portal">Pending Portal Onboarding</option>
                        <option value="inactive">Inactive</option>
                      </select>
                    </div>
                    <div className="flex items-end pb-2">
                      <label className="flex items-center gap-2 font-medium text-slate-800">
                        <input
                          type="checkbox"
                          checked={editForm.contactVerified}
                          onChange={(e) =>
                            setEditForm({ ...editForm, contactVerified: e.target.checked })
                          }
                        />
                        <span>Contact Details Verified</span>
                      </label>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">Address</label>
                      <input
                        type="text"
                        required
                        value={editForm.address}
                        onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-5 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
                    >
                      {saving ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-slate-700">
                  <div>
                    <p className="text-slate-500">Primary Phone</p>
                    <p className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                      {selected.contactNumber}
                      {selected.alternateNumber ? ` · Alt: ${selected.alternateNumber}` : ''}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Email Address</p>
                    <p className="font-semibold text-slate-900 mt-0.5">{selected.email}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Occupation</p>
                    <p className="font-semibold text-slate-900 mt-0.5">
                      {selected.occupation || 'Not recorded'}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Residential Address</p>
                    <p className="font-semibold text-slate-900 mt-0.5">{selected.address}</p>
                  </div>
                </div>
              )}

              {/* Linked Students */}
              <div className="border-t border-slate-200 pt-5 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Linked Students ({linkedStudents.length})</span>
                  </p>
                </div>

                {linkedStudents.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No students linked yet within your accessible class roster.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                    {linkedStudents.map((stu) => (
                      <div
                        key={stu.id}
                        className="p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">{stu.fullName}</p>
                          <p className="font-mono text-slate-500">
                            {stu.studentId} · Adm #{stu.admissionNumber}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-[#162C4E]">
                            {stu.className} — Section {stu.sectionName}
                          </p>
                          <p className="text-slate-500 capitalize">
                            {stu.academicSession} · {stu.status}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {canEdit && linkableStudents.length > 0 && (
                  <form
                    onSubmit={handleLinkStudent}
                    className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 text-xs"
                  >
                    <select
                      required
                      value={linkStudentId}
                      onChange={(e) => setLinkStudentId(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                    >
                      <option value="">Link another sibling / student...</option>
                      {linkableStudents.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.fullName} ({s.studentId} — {s.className})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={linkRel}
                      onChange={(e) => setLinkRel(e.target.value)}
                      placeholder="Relationship"
                      className="w-28 px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                    />
                    <label className="flex items-center gap-1.5 whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={linkPrimary}
                        onChange={(e) => setLinkPrimary(e.target.checked)}
                      />
                      <span>Primary</span>
                    </label>
                    <button
                      type="submit"
                      disabled={saving || !linkStudentId}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#162C4E] text-white font-semibold rounded disabled:opacity-50"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>Link Child</span>
                    </button>
                  </form>
                )}
              </div>

              {/* Parent Verification History */}
              <div className="border-t border-slate-200 pt-4 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Portal &amp; Verification Audit Trail ({verifications.length})
                </p>
                {verifications.length === 0 ? (
                  <p className="text-xs text-slate-500">No verification events recorded yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg max-h-40 overflow-y-auto">
                    {verifications.slice(0, 8).map((v) => (
                      <div key={v.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-semibold text-slate-800 uppercase">
                            {v.verificationType.replace('_', ' ')}
                          </span>
                          {v.notes && <p className="text-slate-600">{v.notes}</p>}
                        </div>
                        <span className="font-mono text-[11px] text-slate-500">{v.verifiedByEmail}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Select a parent or guardian profile to review contact verification and linked children.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// --- 2. Reports & Exports Module ---
export function ReportsModule({
  enquiries,
  applications,
  followups,
  students,
  schoolClasses,
  sessions,
  canAccessAdmissions,
  canViewStudents,
}: {
  enquiries: AdmissionEnquiry[];
  applications: AdmissionApplication[];
  followups: EnquiryFollowup[];
  students: StudentRecord[];
  schoolClasses: SchoolClass[];
  sessions: AcademicSession[];
  canAccessAdmissions: boolean;
  canViewStudents: boolean;
}) {
  const [reportTab, setReportTab] = useState<'admissions' | 'students'>(
    canAccessAdmissions ? 'admissions' : 'students',
  );
  const [sessionFilter, setSessionFilter] = useState('all');
  const [classFilter, setClassFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [genderFilter, setGenderFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Admission metrics & rows
  const filteredEnquiries = useMemo(() => {
    return enquiries.filter((e) => {
      if (sessionFilter !== 'all' && e.academicYear !== sessionFilter) return false;
      if (classFilter !== 'all' && e.classApplyingFor !== classFilter) return false;
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;
      const d = getRecordDateStr(e);
      if (fromDate && d && d < fromDate) return false;
      if (toDate && d && d > toDate) return false;
      return true;
    });
  }, [enquiries, sessionFilter, classFilter, statusFilter, fromDate, toDate]);

  const filteredApplications = useMemo(() => {
    return applications.filter((a) => {
      if (sessionFilter !== 'all' && a.academicSession !== sessionFilter) return false;
      if (classFilter !== 'all' && a.applyingClass !== classFilter) return false;
      const d = getRecordDateStr(a);
      if (fromDate && d && d < fromDate) return false;
      if (toDate && d && d > toDate) return false;
      return true;
    });
  }, [applications, sessionFilter, classFilter, fromDate, toDate]);

  const admissionKpis = useMemo(() => {
    const convertedCount = filteredEnquiries.filter(
      (e) => e.status === 'converted_to_student' || e.status === 'enrolled',
    ).length;
    const convRate =
      filteredEnquiries.length > 0
        ? ((convertedCount / filteredEnquiries.length) * 100).toFixed(1)
        : '0.0';
    const completedFups = followups.filter((f) => f.status === 'completed').length;
    const fupRate =
      followups.length > 0 ? ((completedFups / followups.length) * 100).toFixed(1) : '0.0';
    return {
      totalEnquiries: filteredEnquiries.length,
      totalApplications: filteredApplications.length,
      approvedApplications: filteredApplications.filter(
        (a) => a.status === 'approved' || a.status === 'converted',
      ).length,
      convertedCount,
      convRate,
      fupRate,
    };
  }, [filteredEnquiries, filteredApplications, followups]);

  const classEnquiryBreakdown = useMemo(() => {
    const map = new Map<string, { enquiries: number; applications: number; converted: number }>();
    filteredEnquiries.forEach((e) => {
      const cur = map.get(e.classApplyingFor) || { enquiries: 0, applications: 0, converted: 0 };
      cur.enquiries += 1;
      if (e.status === 'converted_to_student' || e.status === 'enrolled') cur.converted += 1;
      map.set(e.classApplyingFor, cur);
    });
    filteredApplications.forEach((a) => {
      const cur = map.get(a.applyingClass) || { enquiries: 0, applications: 0, converted: 0 };
      cur.applications += 1;
      map.set(a.applyingClass, cur);
    });
    return Array.from(map.entries()).map(([cls, stats]) => ({ cls, ...stats }));
  }, [filteredEnquiries, filteredApplications]);

  // Student metrics & rows
  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      if (sessionFilter !== 'all' && s.academicSession !== sessionFilter) return false;
      if (classFilter !== 'all' && s.className !== classFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (genderFilter !== 'all' && s.gender !== genderFilter) return false;
      if (fromDate && s.admissionDate < fromDate) return false;
      if (toDate && s.admissionDate > toDate) return false;
      return true;
    });
  }, [students, sessionFilter, classFilter, statusFilter, genderFilter, fromDate, toDate]);

  const classStudentStrength = useMemo(() => {
    const map = new Map<
      string,
      { total: number; female: number; male: number; active: number; transferred: number }
    >();
    filteredStudents.forEach((s) => {
      const cur = map.get(s.className) || {
        total: 0,
        female: 0,
        male: 0,
        active: 0,
        transferred: 0,
      };
      cur.total += 1;
      if (s.gender === 'Female') cur.female += 1;
      if (s.gender === 'Male') cur.male += 1;
      if (s.status === 'active') cur.active += 1;
      if (s.status === 'transferred') cur.transferred += 1;
      map.set(s.className, cur);
    });
    return Array.from(map.entries()).map(([cls, stats]) => ({ cls, ...stats }));
  }, [filteredStudents]);

  const handleExport = (format: 'csv' | 'excel') => {
    const today = new Date().toISOString().split('T')[0];
    if (reportTab === 'admissions') {
      const headers = [
        'Enquiry ID',
        'Student Name',
        'Class Applying',
        'Academic Session',
        'Parent Name',
        'Phone',
        'Email',
        'Status',
        'Submitted Date',
      ];
      const rows = filteredEnquiries.map((e) => [
        e.enquiryCode,
        e.studentName,
        e.classApplyingFor,
        e.academicYear,
        e.parentName,
        e.phone,
        e.email,
        e.status,
        getRecordDateStr(e),
      ]);
      if (format === 'csv') {
        exportRowsToCsv(`admissions-report-${today}.csv`, headers, rows);
      } else {
        exportRowsToExcelXml(`admissions-report-${today}.xls`, 'Admissions Report', headers, rows);
      }
    } else {
      const headers = [
        'Student ID',
        'Admission No',
        'Full Name',
        'Gender',
        'DOB',
        'Class',
        'Section',
        'Session',
        'Parent Name',
        'Parent Phone',
        'Parent Email',
        'Status',
        'Admission Date',
      ];
      const rows = filteredStudents.map((s) => [
        s.studentId,
        s.admissionNumber,
        s.fullName,
        s.gender,
        s.dob,
        s.className,
        s.sectionName,
        s.academicSession,
        s.fatherName || s.guardianName || s.motherName,
        s.parentPhone,
        s.parentEmail,
        s.status,
        s.admissionDate,
      ]);
      if (format === 'csv') {
        exportRowsToCsv(`students-report-${today}.csv`, headers, rows);
      } else {
        exportRowsToExcelXml(`students-report-${today}.xls`, 'Student Strength Report', headers, rows);
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            Institutional Reports &amp; Exports
          </h2>
          <p className="text-sm text-slate-600">
            Generate filtered Admission and Student Strength reports, print summaries, or download CSV &amp; Excel files.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-300 bg-white rounded-lg hover:bg-slate-50"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Report</span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-300 bg-white rounded-lg hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('excel')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex gap-1 p-1 bg-slate-200/70 rounded-lg">
          {canAccessAdmissions && (
            <button
              type="button"
              onClick={() => {
                setReportTab('admissions');
                setStatusFilter('all');
              }}
              className={`px-4 py-1.5 text-xs font-medium rounded-md ${
                reportTab === 'admissions' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Admission Reports
            </button>
          )}
          {canViewStudents && (
            <button
              type="button"
              onClick={() => {
                setReportTab('students');
                setStatusFilter('all');
              }}
              className={`px-4 py-1.5 text-xs font-medium rounded-md ${
                reportTab === 'students' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Student Reports
            </button>
          )}
        </div>
      </div>

      {/* Shared Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs print:hidden">
        <select
          value={sessionFilter}
          onChange={(e) => setSessionFilter(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">All Sessions</option>
          {sessions.map((s) => (
            <option key={s.id} value={s.label}>
              {s.label}
            </option>
          ))}
        </select>
        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">All Classes</option>
          {schoolClasses.map((c) => (
            <option key={c.id} value={c.className}>
              {c.className}
            </option>
          ))}
        </select>
        {reportTab === 'admissions' ? (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
          >
            <option value="all">All Enquiry Statuses</option>
            <option value="new">New</option>
            <option value="contacted">Contacted</option>
            <option value="followup_required">Follow-up Required</option>
            <option value="application_received">Application Received</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="converted_to_student">Converted</option>
          </select>
        ) : (
          <>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="all">All Student Statuses</option>
              <option value="active">Active</option>
              <option value="retained">Retained</option>
              <option value="transferred">Transferred</option>
              <option value="inactive">Inactive</option>
              <option value="graduated">Graduated</option>
            </select>
            <select
              value={genderFilter}
              onChange={(e) => setGenderFilter(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="all">All Genders</option>
              <option value="Female">Female</option>
              <option value="Male">Male</option>
              <option value="Other">Other</option>
            </select>
          </>
        )}
        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          aria-label="From date"
          className="px-3 py-2 border border-slate-300 rounded-lg"
        />
        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          aria-label="To date"
          className="px-3 py-2 border border-slate-300 rounded-lg"
        />
      </div>

      {/* Report Content */}
      {reportTab === 'admissions' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Filtered Enquiries</p>
              <p className="font-display text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                {admissionKpis.totalEnquiries}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Online Applications</p>
              <p className="font-display text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                {admissionKpis.totalApplications}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Approved Admissions</p>
              <p className="font-display text-2xl font-semibold text-emerald-700 mt-1 tabular-nums">
                {admissionKpis.approvedApplications}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Conversion Rate</p>
              <p className="font-display text-2xl font-semibold text-[#162C4E] mt-1 tabular-nums">
                {admissionKpis.convRate}%
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Follow-up Completion</p>
              <p className="font-display text-2xl font-semibold text-[#9A6B2F] mt-1 tabular-nums">
                {admissionKpis.fupRate}%
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="font-semibold text-slate-900 text-sm">
                Class-Wise Admission Funnel Breakdown
              </h3>
            </div>
            {classEnquiryBreakdown.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                No admission records match the selected report filters.
              </p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Class</th>
                    <th className="px-5 py-3 font-semibold text-right">Enquiries</th>
                    <th className="px-5 py-3 font-semibold text-right">Applications</th>
                    <th className="px-5 py-3 font-semibold text-right">Converted Students</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 tabular-nums">
                  {classEnquiryBreakdown.map((row) => (
                    <tr key={row.cls}>
                      <td className="px-5 py-3 font-semibold text-slate-900">{row.cls}</td>
                      <td className="px-5 py-3 text-right text-slate-700">{row.enquiries}</td>
                      <td className="px-5 py-3 text-right text-slate-700">{row.applications}</td>
                      <td className="px-5 py-3 text-right font-semibold text-emerald-700">
                        {row.converted}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Matching Students</p>
              <p className="font-display text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                {filteredStudents.length}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Active Enrolled</p>
              <p className="font-display text-2xl font-semibold text-emerald-700 mt-1 tabular-nums">
                {filteredStudents.filter((s) => s.status === 'active').length}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Female Students</p>
              <p className="font-display text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                {filteredStudents.filter((s) => s.gender === 'Female').length}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Male Students</p>
              <p className="font-display text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                {filteredStudents.filter((s) => s.gender === 'Male').length}
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="font-semibold text-slate-900 text-sm">
                Class-Wise Student Strength Report
              </h3>
            </div>
            {classStudentStrength.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                No student records match the selected filters.
              </p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Class</th>
                    <th className="px-5 py-3 font-semibold text-right">Total</th>
                    <th className="px-5 py-3 font-semibold text-right">Active</th>
                    <th className="px-5 py-3 font-semibold text-right">Female</th>
                    <th className="px-5 py-3 font-semibold text-right">Male</th>
                    <th className="px-5 py-3 font-semibold text-right">Transferred</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 tabular-nums">
                  {classStudentStrength.map((row) => (
                    <tr key={row.cls}>
                      <td className="px-5 py-3 font-semibold text-slate-900">{row.cls}</td>
                      <td className="px-5 py-3 text-right font-semibold text-slate-900">
                        {row.total}
                      </td>
                      <td className="px-5 py-3 text-right text-emerald-700">{row.active}</td>
                      <td className="px-5 py-3 text-right text-slate-700">{row.female}</td>
                      <td className="px-5 py-3 text-right text-slate-700">{row.male}</td>
                      <td className="px-5 py-3 text-right text-slate-500">{row.transferred}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// --- 3. Internal Notifications & Webhook Status Module ---
export function NotificationsModule({
  notifications,
  currentUid,
  onReload,
}: {
  notifications: NotificationLog[];
  currentUid: string;
  onReload: () => Promise<void>;
}) {
  const [filter, setFilter] = useState<'unread' | 'all'>('unread');
  const [marking, setMarking] = useState(false);
  const [providerStatus, setProviderStatus] = useState<{
    providerConfigured: boolean;
    requiredEnvVars: string[];
  } | null>(null);

  useEffect(() => {
    void fetchNotificationProviderStatus().then(setProviderStatus).catch(() => {});
  }, []);

  const sorted = useMemo(() => {
    return [...notifications].sort((a, b) => {
      const aUnread = a.readByUids.includes(currentUid) ? 1 : 0;
      const bUnread = b.readByUids.includes(currentUid) ? 1 : 0;
      return aUnread - bUnread;
    });
  }, [notifications, currentUid]);

  const displayed = useMemo(() => {
    if (filter === 'unread') {
      return sorted.filter((n) => !n.readByUids.includes(currentUid));
    }
    return sorted;
  }, [sorted, filter, currentUid]);

  const unreadCount = notifications.filter((n) => !n.readByUids.includes(currentUid)).length;

  const handleMarkAllRead = async () => {
    const unread = notifications.filter((n) => !n.readByUids.includes(currentUid));
    if (unread.length === 0) return;
    setMarking(true);
    try {
      await Promise.all(unread.map((n) => markNotificationRead(n, currentUid)));
      await onReload();
    } finally {
      setMarking(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            Notifications &amp; Alert Center
          </h2>
          <p className="text-sm text-slate-600">
            Real-time internal alerts for admission enquiries, online applications, decisions, and student enrollments.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex gap-1 p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                filter === 'unread' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Unread ({unreadCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                filter === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              All ({notifications.length})
            </button>
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              disabled={marking}
              onClick={() => void handleMarkAllRead()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Mark All Read</span>
            </button>
          )}
        </div>
      </div>

      {/* Honest External Webhook Status */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Webhook className="w-5 h-5 text-[#162C4E] shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-slate-900">
              External Email / SMS Webhook Integration
            </p>
            {providerStatus?.providerConfigured ? (
              <p className="text-xs text-emerald-800 mt-0.5">
                Configured: External webhook dispatching is active via server environment variables.
              </p>
            ) : (
              <p className="text-xs text-slate-600 mt-0.5">
                External email/SMS webhook provider is not configured on this server (in-app notifications remain active). Configure{' '}
                <span className="font-mono text-slate-800">
                  {providerStatus?.requiredEnvVars?.join(' & ') ||
                    'NOTIFICATION_WEBHOOK_URL & NOTIFICATION_WEBHOOK_TOKEN'}
                </span>{' '}
                to enable automated email/SMS dispatch.
              </p>
            )}
          </div>
        </div>
        <span
          className={`text-xs font-semibold ${
            providerStatus?.providerConfigured ? 'text-emerald-700' : 'text-amber-700'
          }`}
        >
          {providerStatus?.providerConfigured ? 'Webhook Active' : 'In-App Only'}
        </span>
      </div>

      {/* Notifications List */}
      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        {displayed.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Bell className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm text-slate-500">
              {filter === 'unread'
                ? 'All caught up — no unread notifications.'
                : 'No notifications recorded yet.'}
            </p>
          </div>
        ) : (
          displayed.map((notif) => {
            const isRead = notif.readByUids.includes(currentUid);
            return (
              <div
                key={notif.id}
                className={`p-5 flex flex-wrap items-start justify-between gap-4 ${
                  isRead ? 'bg-white' : 'bg-[#F8F6F2]'
                }`}
              >
                <div className="space-y-1 max-w-2xl">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono uppercase text-[#9A6B2F] font-semibold">
                      {notif.eventType.replace('_', ' ')}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500">
                      Channel: {notif.deliveryChannel === 'email_webhook' ? 'Email Webhook' : 'In-App'}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{notif.title}</p>
                  <p className="text-xs text-slate-600 leading-relaxed">{notif.message}</p>
                </div>
                <div className="shrink-0">
                  {isRead ? (
                    <span className="text-xs text-slate-400">Read</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void markNotificationRead(notif, currentUid).then(onReload)}
                      className="px-3 py-1.5 text-xs font-semibold border border-slate-300 bg-white rounded-lg hover:bg-slate-50"
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
