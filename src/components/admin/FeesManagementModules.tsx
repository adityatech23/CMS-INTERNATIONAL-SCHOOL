import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Layers,
  Plus,
  Printer,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  AcademicSession,
  FeeCategory,
  FeeDiscount,
  FeeFrequency,
  FeePayment,
  FeePaymentMethod,
  FeeReceipt,
  FeeRefund,
  FeeStructure,
  FeeStructureItem,
  InstallmentStatus,
  PaymentSettings,
  SchoolClass,
  SchoolSection,
  SchoolSettings,
  StudentFeeAssignment,
  StudentFeeInstallment,
  StudentRecord,
} from '../../types/cms';
import { DEFAULT_SCHOOL_ID } from '../../lib/firebase';
import { formatPaise, paiseToRupeesString, parseRupeesToPaise, sumPaise } from '../../lib/moneyUtils';
import { makeSafeId } from '../../services/cmsService';
import {
  adjustInstallmentOrWaiveLateFee,
  assignFeeStructureToStudents,
  createGatewayOrderFlow,
  deleteFeeCategory,
  deleteFeeStructure,
  fetchGatewayStatusFromServer,
  GatewayStatusResponse,
  recomputeInstallmentOverdueAndLateFees,
  recordFeePayment,
  saveFeeCategory,
  saveFeeStructureWithItems,
  verifyGatewayOrderAndRecordPayment,
} from '../../services/phase3Service';
import { HorizontalBarChart } from './Phase2Charts';

const FREQUENCY_LABELS: Record<FeeFrequency, string> = {
  monthly: 'Monthly (12 Installments)',
  quarterly: 'Quarterly (4 Installments)',
  half_yearly: 'Half-Yearly (2 Terms)',
  annually: 'Annual (Single Installment)',
  one_time: 'One-Time Admission / Fee',
  custom: 'Custom Schedule (Per Item)',
};

const METHOD_LABELS: Record<FeePaymentMethod, string> = {
  cash: 'Cash',
  upi: 'UPI',
  bank_transfer: 'Bank Transfer / NEFT',
  cheque: 'Cheque / DD',
  card: 'POS Card',
  online_gateway: 'Online Payment Gateway',
  other: 'Other',
};

const INSTALLMENT_STATUS_LABELS: Record<InstallmentStatus, string> = {
  upcoming: 'Upcoming',
  due: 'Due',
  partially_paid: 'Partially Paid',
  paid: 'Paid',
  overdue: 'Overdue',
  waived: 'Waived',
};

const INSTALLMENT_STATUS_TONE: Record<InstallmentStatus, string> = {
  upcoming: 'bg-slate-100 text-slate-700 border-slate-300',
  due: 'bg-amber-50 text-amber-900 border-amber-200',
  partially_paid: 'bg-sky-50 text-sky-900 border-sky-200',
  paid: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  overdue: 'bg-red-50 text-red-900 border-red-200',
  waived: 'bg-slate-100 text-slate-600 border-slate-300',
};

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (resp: Record<string, unknown>) => void) => void;
    };
  }
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector('script[data-razorpay-checkout="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.dataset.razorpayCheckout = 'true';
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

// =========================================================================
// 1. FEES DASHBOARD MODULE
// =========================================================================
export function FeesDashboardModule({
  sessions,
  schoolClasses,
  schoolSections,
  assignments,
  installments,
  payments,
  refunds,
  concessionsTotalPaise,
  onNavigate,
  onCollectForStudent,
}: {
  sessions: AcademicSession[];
  schoolClasses: SchoolClass[];
  schoolSections: SchoolSection[];
  assignments: StudentFeeAssignment[];
  installments: StudentFeeInstallment[];
  payments: FeePayment[];
  refunds: FeeRefund[];
  concessionsTotalPaise: number;
  onNavigate: (tab: string) => void;
  onCollectForStudent: (studentDocId: string) => void;
}) {
  const todayStr = new Date().toISOString().split('T')[0];
  const currentMonth = todayStr.slice(0, 7);
  const currentSession = sessions.find((s) => s.isCurrent)?.label || sessions[0]?.label || '2026-2027';

  const [sessionFilter, setSessionFilter] = useState(currentSession);
  const [classFilter, setClassFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const filteredAssignments = useMemo(() => {
    return assignments.filter((a) => {
      if (sessionFilter !== 'all' && a.academicSession !== sessionFilter) return false;
      if (classFilter !== 'all' && a.className !== classFilter) return false;
      if (sectionFilter !== 'all' && a.sectionName !== sectionFilter) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      return true;
    });
  }, [assignments, sessionFilter, classFilter, sectionFilter, statusFilter]);

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      if (p.status !== 'completed') return false;
      if (sessionFilter !== 'all' && p.academicSession !== sessionFilter) return false;
      if (classFilter !== 'all' && p.className !== classFilter) return false;
      if (sectionFilter !== 'all' && p.sectionName !== sectionFilter) return false;
      if (fromDate && p.paymentDate < fromDate) return false;
      if (toDate && p.paymentDate > toDate) return false;
      return true;
    });
  }, [payments, sessionFilter, classFilter, sectionFilter, fromDate, toDate]);

  const filteredInstallments = useMemo(() => {
    return installments.filter((i) => {
      if (sessionFilter !== 'all' && i.academicSession !== sessionFilter) return false;
      if (classFilter !== 'all' && i.className !== classFilter) return false;
      if (sectionFilter !== 'all' && i.sectionName !== sectionFilter) return false;
      return true;
    });
  }, [installments, sessionFilter, classFilter, sectionFilter]);

  const totalAssignedPaise = sumPaise(filteredAssignments.map((a) => a.netPayablePaise));
  const totalRefundedPaise = useMemo(() => {
    const payIds = new Set(filteredPayments.map((p) => p.id));
    return sumPaise(refunds.filter((r) => payIds.has(r.paymentId)).map((r) => r.refundAmountPaise));
  }, [refunds, filteredPayments]);

  const totalCollectedPaise = Math.max(0, sumPaise(filteredPayments.map((p) => p.amountPaise)) - totalRefundedPaise);
  const collectedTodayPaise = sumPaise(
    filteredPayments.filter((p) => p.paymentDate === todayStr).map((p) => p.amountPaise),
  );
  const collectedMonthPaise = sumPaise(
    filteredPayments.filter((p) => p.paymentDate.startsWith(currentMonth)).map((p) => p.amountPaise),
  );
  const totalOutstandingPaise = sumPaise(filteredAssignments.map((a) => a.outstandingPaise));
  const overdueInstallments = filteredInstallments.filter(
    (i) => (i.status === 'overdue' || (i.dueDate < todayStr && i.balancePaise > 0)) && i.status !== 'paid' && i.status !== 'waived',
  );
  const overdueFeesPaise = sumPaise(overdueInstallments.map((i) => i.balancePaise));
  const pendingInstallmentsCount = filteredInstallments.filter(
    (i) => i.balancePaise > 0 && i.status !== 'paid' && i.status !== 'waived',
  ).length;

  const classCollectionData = useMemo(() => {
    const map = new Map<string, number>();
    filteredAssignments.forEach((a) => {
      map.set(a.className, (map.get(a.className) || 0) + a.paidPaise);
    });
    return Array.from(map.entries()).map(([label, paise]) => ({
      label,
      value: Math.round(paise / 100),
      color: '#162C4E',
    }));
  }, [filteredAssignments]);

  const methodDistributionData = useMemo(() => {
    const map = new Map<string, number>();
    filteredPayments.forEach((p) => {
      const label = METHOD_LABELS[p.paymentMethod] || p.paymentMethod;
      map.set(label, (map.get(label) || 0) + p.amountPaise);
    });
    return Array.from(map.entries()).map(([label, paise]) => ({
      label,
      value: Math.round(paise / 100),
      color: '#9A6B2F',
    }));
  }, [filteredPayments]);

  const monthlyTrendData = useMemo(() => {
    const map = new Map<string, number>();
    filteredPayments.forEach((p) => {
      const ym = p.paymentDate.slice(0, 7);
      map.set(ym, (map.get(ym) || 0) + p.amountPaise);
    });
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([label, paise]) => ({
        label,
        value: Math.round(paise / 100),
        color: '#0f766e',
      }));
  }, [filteredPayments]);

  const sectionOptions = useMemo(() => {
    const base =
      classFilter === 'all'
        ? schoolSections
        : schoolSections.filter((s) => s.className === classFilter);
    return Array.from(new Set(base.map((s) => s.sectionName))).sort();
  }, [schoolSections, classFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">Fees &amp; Financial Dashboard</h2>
          <p className="text-sm text-slate-600">
            Real-time school fee collection, overdue exposure, installment pipeline, and concession metrics.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate('fees-collect')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
          >
            <Wallet className="w-4 h-4" />
            <span>Collect Fee</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('fees-assignments')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50"
          >
            <Layers className="w-4 h-4" />
            <span>Assign Fees</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">Session</label>
          <select
            value={sessionFilter}
            onChange={(e) => setSessionFilter(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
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
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">Class</label>
          <select
            value={classFilter}
            onChange={(e) => {
              setClassFilter(e.target.value);
              setSectionFilter('all');
            }}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="all">All Classes</option>
            {schoolClasses.map((c) => (
              <option key={c.id} value={c.className}>
                {c.className}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">Section</label>
          <select
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="all">All Sections</option>
            {sectionOptions.map((sec) => (
              <option key={sec} value={sec}>
                Sec {sec}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">Fee Status</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="partially_paid">Partially Paid</option>
            <option value="paid">Paid</option>
            <option value="overdue">Overdue</option>
            <option value="waived">Waived</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">From Date</label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">To Date</label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Net Assigned Fees</p>
          <p className="font-display text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {formatPaise(totalAssignedPaise)}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {filteredAssignments.length} student ledgers
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Net Collected (Period)</p>
          <p className="font-display text-2xl font-semibold text-emerald-700 mt-1 tabular-nums">
            {formatPaise(totalCollectedPaise)}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Today: {formatPaise(collectedTodayPaise)} · Month: {formatPaise(collectedMonthPaise)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Outstanding / Overdue</p>
          <p className="font-display text-2xl font-semibold text-amber-800 mt-1 tabular-nums">
            {formatPaise(totalOutstandingPaise)}
          </p>
          <p className="text-xs text-red-700 mt-1 tabular-nums">
            Overdue: {formatPaise(overdueFeesPaise)} ({overdueInstallments.length} inst.)
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Pending Installments &amp; Discounts</p>
          <p className="font-display text-2xl font-semibold text-[#162C4E] mt-1 tabular-nums">
            {pendingInstallmentsCount}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Discounts granted: {formatPaise(concessionsTotalPaise)}
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <HorizontalBarChart title="Class-Wise Collected Fees (INR)" data={classCollectionData} />
        <HorizontalBarChart title="Payment Method Split (INR)" data={methodDistributionData} />
        <HorizontalBarChart title="Monthly Collection Trend (INR)" data={monthlyTrendData} />
      </div>

      {/* Recent Transactions & Overdue Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Recent Fee Transactions</h3>
            <button
              type="button"
              onClick={() => onNavigate('fees-receipts')}
              className="text-xs font-semibold text-[#162C4E] hover:underline"
            >
              View All Receipts
            </button>
          </div>
          {filteredPayments.length === 0 ? (
            <p className="p-6 text-sm text-slate-500 text-center">No fee payments recorded for selected filters.</p>
          ) : (
            <div className="divide-y divide-slate-200">
              {filteredPayments.slice(0, 7).map((p) => (
                <div key={p.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{p.studentName}</p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {p.receiptNumber} · {p.paymentDate} · {METHOD_LABELS[p.paymentMethod]}
                    </p>
                  </div>
                  <p className="font-mono text-sm font-semibold text-emerald-700 tabular-nums shrink-0">
                    {formatPaise(p.amountPaise)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Priority Overdue Alerts</h3>
            <button
              type="button"
              onClick={() => onNavigate('fees-defaulters')}
              className="text-xs font-semibold text-[#162C4E] hover:underline"
            >
              Manage Defaulters
            </button>
          </div>
          {overdueInstallments.length === 0 ? (
            <p className="p-6 text-sm text-emerald-800 text-center">No overdue fee installments right now.</p>
          ) : (
            <div className="divide-y divide-slate-200">
              {overdueInstallments.slice(0, 7).map((inst) => (
                <div key={inst.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {inst.studentName} ({inst.className})
                    </p>
                    <p className="text-xs text-red-700 tabular-nums">
                      {inst.installmentName} · Due {inst.dueDate}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {formatPaise(inst.balancePaise)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onCollectForStudent(inst.studentDocId)}
                      className="px-2.5 py-1 text-xs font-semibold bg-[#162C4E] text-white rounded"
                    >
                      Collect
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 2. FEE CATEGORIES MODULE
// =========================================================================
export function FeeCategoriesModule({
  categories,
  canEdit,
  onReload,
}: {
  categories: FeeCategory[];
  canEdit: boolean;
  onReload: () => Promise<void>;
}) {
  const [editing, setEditing] = useState<FeeCategory | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [displayOrder, setDisplayOrder] = useState(10);
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setEditing(null);
    setName('');
    setCode('');
    setDescription('');
    setDisplayOrder(categories.length + 1);
    setActive(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) return;
    setSaving(true);
    try {
      const cat: FeeCategory = {
        id: editing?.id || makeSafeId('fcat'),
        schoolId: DEFAULT_SCHOOL_ID,
        name: name.trim(),
        code: code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
        description: description.trim(),
        isDefault: editing?.isDefault ?? false,
        active,
        displayOrder: Number(displayOrder) || 1,
        createdAt: editing?.createdAt,
      };
      await saveFeeCategory(cat);
      resetForm();
      await onReload();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">Fee Categories &amp; Heads</h2>
        <p className="text-sm text-slate-600">
          Standard school fee heads (Tuition, Admission, Transport, Lab, Sports, Exam) plus custom categories.
        </p>
      </div>

      {canEdit && (
        <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              {editing ? `Edit Category: ${editing.name}` : 'Add Fee Category'}
            </h3>
            {editing && (
              <button type="button" onClick={resetForm} className="text-xs text-slate-500 hover:underline">
                Cancel Edit
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              required
              placeholder="Category Name (e.g. Robotics Lab Fee)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="sm:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              required
              placeholder="Code (e.g. ROBO)"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
            <input
              type="number"
              min={1}
              placeholder="Order"
              value={displayOrder}
              onChange={(e) => setDisplayOrder(Number(e.target.value))}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
            <input
              type="text"
              placeholder="Optional description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="sm:col-span-3 px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
              <span>Category Active</span>
            </label>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-50"
          >
            {saving ? 'Saving...' : editing ? 'Update Category' : 'Add Fee Category'}
          </button>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-5 py-3 font-semibold">Order</th>
                <th className="px-5 py-3 font-semibold">Code</th>
                <th className="px-5 py-3 font-semibold">Category Name</th>
                <th className="px-5 py-3 font-semibold">Type</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                {canEdit && <th className="px-5 py-3 font-semibold text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {categories.map((cat) => (
                <tr key={cat.id}>
                  <td className="px-5 py-3 font-mono text-xs text-slate-500 tabular-nums">{cat.displayOrder}</td>
                  <td className="px-5 py-3 font-mono text-xs font-semibold text-[#162C4E]">{cat.code}</td>
                  <td className="px-5 py-3">
                    <p className="font-semibold text-slate-900">{cat.name}</p>
                    {cat.description && <p className="text-xs text-slate-500">{cat.description}</p>}
                  </td>
                  <td className="px-5 py-3 text-xs text-slate-600">{cat.isDefault ? 'Default' : 'Custom'}</td>
                  <td className="px-5 py-3 text-xs font-semibold">
                    <span className={cat.active ? 'text-emerald-700' : 'text-slate-400'}>
                      {cat.active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  {canEdit && (
                    <td className="px-5 py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(cat);
                          setName(cat.name);
                          setCode(cat.code);
                          setDescription(cat.description || '');
                          setDisplayOrder(cat.displayOrder);
                          setActive(cat.active);
                        }}
                        className="text-xs font-semibold text-[#162C4E] hover:underline"
                      >
                        Edit
                      </button>
                      {!cat.isDefault && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteFeeCategory(cat.id, cat.name);
                            await onReload();
                          }}
                          className="text-xs text-red-600 hover:underline"
                        >
                          Delete
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 3. FEE STRUCTURES MODULE
// =========================================================================
export function FeeStructuresModule({
  structures,
  structureItems,
  categories,
  sessions,
  schoolClasses,
  paymentSettings,
  canEdit,
  onReload,
}: {
  structures: FeeStructure[];
  structureItems: FeeStructureItem[];
  categories: FeeCategory[];
  sessions: AcademicSession[];
  schoolClasses: SchoolClass[];
  paymentSettings: PaymentSettings;
  canEdit: boolean;
  onReload: () => Promise<void>;
}) {
  const defaultSession = sessions.find((s) => s.isCurrent)?.label || sessions[0]?.label || '2026-2027';

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [academicSession, setAcademicSession] = useState(defaultSession);
  const [className, setClassName] = useState(schoolClasses[0]?.className || 'Grade 1');
  const [frequency, setFrequency] = useState<FeeFrequency>('quarterly');
  const [lateFeeRupees, setLateFeeRupees] = useState(paiseToRupeesString(paymentSettings.defaultLateFeePerDayPaise));
  const [graceDays, setGraceDays] = useState(paymentSettings.defaultGraceDays);
  const [description, setDescription] = useState('');
  const [active, setActive] = useState(true);

  const [draftItems, setDraftItems] = useState<
    Array<{ id: string; categoryId: string; categoryName: string; rupees: string; frequencyLabel: string; dueDayOffset: number }>
  >([
    {
      id: makeSafeId('fsi'),
      categoryId: categories[0]?.id || 'cat-tuition',
      categoryName: categories[0]?.name || 'Tuition Fee',
      rupees: '36000',
      frequencyLabel: 'Annual Tuition',
      dueDayOffset: 0,
    },
  ]);
  const [removedItemIds, setRemovedItemIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setAcademicSession(defaultSession);
    setClassName(schoolClasses[0]?.className || 'Grade 1');
    setFrequency('quarterly');
    setLateFeeRupees(paiseToRupeesString(paymentSettings.defaultLateFeePerDayPaise));
    setGraceDays(paymentSettings.defaultGraceDays);
    setDescription('');
    setActive(true);
    setRemovedItemIds([]);
    setDraftItems([
      {
        id: makeSafeId('fsi'),
        categoryId: categories[0]?.id || 'cat-tuition',
        categoryName: categories[0]?.name || 'Tuition Fee',
        rupees: '36000',
        frequencyLabel: 'Annual Tuition',
        dueDayOffset: 0,
      },
    ]);
  };

  const loadForEdit = (struct: FeeStructure) => {
    setEditingId(struct.id);
    setName(struct.name);
    setAcademicSession(struct.academicSession);
    setClassName(struct.className);
    setFrequency(struct.frequency);
    setLateFeeRupees(paiseToRupeesString(struct.lateFeePerDayPaise));
    setGraceDays(struct.graceDays);
    setDescription(struct.description || '');
    setActive(struct.active);
    setRemovedItemIds([]);
    const linked = structureItems.filter((i) => i.feeStructureId === struct.id);
    setDraftItems(
      linked.length > 0
        ? linked.map((i) => ({
            id: i.id,
            categoryId: i.categoryId,
            categoryName: i.categoryName,
            rupees: paiseToRupeesString(i.amountPaise),
            frequencyLabel: i.frequencyLabel || '',
            dueDayOffset: i.dueDayOffset ?? 0,
          }))
        : [],
    );
  };

  const totalPreviewPaise = sumPaise(draftItems.map((d) => parseRupeesToPaise(d.rupees)));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || draftItems.length === 0) return;
    setSaving(true);
    try {
      const structId = editingId || makeSafeId('fstr');
      const existingCreated = structures.find((s) => s.id === structId)?.createdAt;
      const structure: FeeStructure = {
        id: structId,
        schoolId: DEFAULT_SCHOOL_ID,
        name: name.trim(),
        academicSession,
        className,
        frequency,
        totalAmountPaise: totalPreviewPaise,
        lateFeePerDayPaise: parseRupeesToPaise(lateFeeRupees),
        graceDays: Math.max(0, Math.min(90, Number(graceDays) || 0)),
        active,
        description: description.trim(),
        createdAt: existingCreated,
      };
      const items: FeeStructureItem[] = draftItems.map((d, idx) => ({
        id: d.id,
        schoolId: DEFAULT_SCHOOL_ID,
        feeStructureId: structId,
        categoryId: d.categoryId,
        categoryName: d.categoryName,
        amountPaise: parseRupeesToPaise(d.rupees),
        frequencyLabel: d.frequencyLabel.trim(),
        dueDayOffset: Number(d.dueDayOffset) || 0,
        displayOrder: idx + 1,
      }));
      await saveFeeStructureWithItems(structure, items, removedItemIds);
      resetForm();
      await onReload();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">Fee Structures &amp; Schedules</h2>
        <p className="text-sm text-slate-600">
          Define class-wise and session-wise fee templates. Editing a template applies only to future student assignments and preserves existing student ledgers.
        </p>
      </div>

      {canEdit && (
        <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              {editingId ? 'Update Fee Structure Template' : 'Create Class Fee Structure'}
            </h3>
            {editingId && (
              <button type="button" onClick={resetForm} className="text-xs text-slate-500 hover:underline">
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              placeholder="Structure Name (e.g. Grade 5 Annual Plan)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="sm:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <select
              value={academicSession}
              onChange={(e) => setAcademicSession(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.label}>
                  {s.label}
                </option>
              ))}
            </select>
            <select
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {schoolClasses.map((c) => (
                <option key={c.id} value={c.className}>
                  {c.className}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Installment Frequency</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as FeeFrequency)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {(Object.keys(FREQUENCY_LABELS) as FeeFrequency[]).map((f) => (
                  <option key={f} value={f}>
                    {FREQUENCY_LABELS[f]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Late Fee / Day (INR)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={lateFeeRupees}
                onChange={(e) => setLateFeeRupees(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Grace Days</label>
              <input
                type="number"
                min={0}
                max={90}
                value={graceDays}
                onChange={(e) => setGraceDays(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
          </div>

          {/* Dynamic Fee Items */}
          <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-lg p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Fee Components Breakdown (Total: {formatPaise(totalPreviewPaise)})
              </p>
              <button
                type="button"
                onClick={() =>
                  setDraftItems((prev) => [
                    ...prev,
                    {
                      id: makeSafeId('fsi'),
                      categoryId: categories[0]?.id || 'cat-tuition',
                      categoryName: categories[0]?.name || 'Tuition Fee',
                      rupees: '5000',
                      frequencyLabel: '',
                      dueDayOffset: prev.length * 30,
                    },
                  ])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-white border border-slate-300 rounded hover:bg-slate-100"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Component</span>
              </button>
            </div>

            {draftItems.map((item, idx) => (
              <div key={item.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <select
                  value={item.categoryId}
                  onChange={(e) => {
                    const cat = categories.find((c) => c.id === e.target.value);
                    setDraftItems((prev) =>
                      prev.map((row, rIdx) =>
                        rIdx === idx
                          ? { ...row, categoryId: e.target.value, categoryName: cat?.name || row.categoryName }
                          : row,
                      ),
                    );
                  }}
                  className="sm:col-span-4 px-3 py-1.5 text-sm border border-slate-300 rounded bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  placeholder="Amount (INR)"
                  value={item.rupees}
                  onChange={(e) =>
                    setDraftItems((prev) =>
                      prev.map((row, rIdx) => (rIdx === idx ? { ...row, rupees: e.target.value } : row)),
                    )
                  }
                  className="sm:col-span-3 px-3 py-1.5 text-sm border border-slate-300 rounded bg-white tabular-nums"
                />
                <input
                  type="text"
                  placeholder="Installment Label (optional)"
                  value={item.frequencyLabel}
                  onChange={(e) =>
                    setDraftItems((prev) =>
                      prev.map((row, rIdx) => (rIdx === idx ? { ...row, frequencyLabel: e.target.value } : row)),
                    )
                  }
                  className="sm:col-span-3 px-3 py-1.5 text-sm border border-slate-300 rounded bg-white"
                />
                <div className="sm:col-span-2 flex items-center justify-end gap-2">
                  {frequency === 'custom' && (
                    <input
                      type="number"
                      min={0}
                      max={360}
                      title="Due Day Offset"
                      value={item.dueDayOffset}
                      onChange={(e) =>
                        setDraftItems((prev) =>
                          prev.map((row, rIdx) =>
                            rIdx === idx ? { ...row, dueDayOffset: Number(e.target.value) } : row,
                          ),
                        )
                      }
                      className="w-16 px-2 py-1.5 text-xs border border-slate-300 rounded bg-white tabular-nums"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (draftItems.length <= 1) return;
                      if (editingId && structureItems.some((s) => s.id === item.id)) {
                        setRemovedItemIds((prev) => [...prev, item.id]);
                      }
                      setDraftItems((prev) => prev.filter((_, rIdx) => rIdx !== idx));
                    }}
                    className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
              <span>Template Active for Assignment</span>
            </label>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-50"
            >
              {saving ? 'Saving Structure...' : editingId ? 'Save Structure Changes' : 'Create Fee Structure'}
            </button>
          </div>
        </form>
      )}

      {/* Existing Structures */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {structures.length === 0 ? (
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
            No class fee structures defined yet. Create your first fee plan above.
          </div>
        ) : (
          structures.map((s) => {
            const items = structureItems.filter((i) => i.feeStructureId === s.id);
            return (
              <div key={s.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-display text-lg font-semibold text-slate-900">{s.name}</p>
                    <p className="text-xs text-slate-500">
                      {s.className} · {s.academicSession} · {FREQUENCY_LABELS[s.frequency]}
                    </p>
                  </div>
                  <p className="font-mono text-lg font-semibold text-[#162C4E] tabular-nums">
                    {formatPaise(s.totalAmountPaise)}
                  </p>
                </div>

                <div className="bg-slate-50 rounded-lg p-3 space-y-1 text-xs">
                  {items.map((it) => (
                    <div key={it.id} className="flex justify-between text-slate-700">
                      <span>{it.categoryName}</span>
                      <span className="font-mono tabular-nums">{formatPaise(it.amountPaise)}</span>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                  <span className="tabular-nums">
                    Late fee: {formatPaise(s.lateFeePerDayPaise)}/day after {s.graceDays} grace day(s) ·{' '}
                    {s.active ? 'Active' : 'Archived'}
                  </span>
                  {canEdit && (
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => loadForEdit(s)}
                        className="font-semibold text-[#162C4E] hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteFeeStructure(s.id, s.name);
                          await onReload();
                        }}
                        className="text-red-600 hover:underline"
                      >
                        Delete
                      </button>
                    </div>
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

// =========================================================================
// 4. STUDENT FEE ASSIGNMENT MODULE (Individual & Bulk + Concession Preview)
// =========================================================================
export function StudentFeeAssignmentModule({
  students,
  sessions,
  schoolClasses,
  schoolSections,
  structures,
  structureItems,
  discounts,
  assignments,
  canApproveConcessions,
  onReload,
}: {
  students: StudentRecord[];
  sessions: AcademicSession[];
  schoolClasses: SchoolClass[];
  schoolSections: SchoolSection[];
  structures: FeeStructure[];
  structureItems: FeeStructureItem[];
  discounts: FeeDiscount[];
  assignments: StudentFeeAssignment[];
  canApproveConcessions: boolean;
  onReload: () => Promise<void>;
}) {
  const defaultSession = sessions.find((s) => s.isCurrent)?.label || sessions[0]?.label || '2026-2027';

  const [academicSession, setAcademicSession] = useState(defaultSession);
  const [classFilter, setClassFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [selectedStructureId, setSelectedStructureId] = useState(structures[0]?.id || '');
  const [selectedDiscountId, setSelectedDiscountId] = useState('');
  const [discountReason, setDiscountReason] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedStructureId && structures.length > 0) {
      setSelectedStructureId(structures[0].id);
    }
  }, [structures, selectedStructureId]);

  const activeStructure = structures.find((s) => s.id === selectedStructureId) || null;
  const activeItems = useMemo(
    () => structureItems.filter((i) => i.feeStructureId === selectedStructureId),
    [structureItems, selectedStructureId],
  );
  const activeDiscount = discounts.find((d) => d.id === selectedDiscountId) || null;

  const matchingStudents = useMemo(() => {
    return students.filter((s) => {
      if (s.status !== 'active') return false;
      if (academicSession !== 'all' && s.academicSession !== academicSession) return false;
      if (classFilter !== 'all' && s.className !== classFilter) return false;
      if (sectionFilter !== 'all' && s.sectionName !== sectionFilter) return false;
      return true;
    });
  }, [students, academicSession, classFilter, sectionFilter]);

  const assignedMap = useMemo(() => {
    const set = new Set<string>();
    assignments.forEach((a) => {
      if (a.feeStructureId === selectedStructureId && a.academicSession === academicSession) {
        set.add(a.studentDocId);
      }
    });
    return set;
  }, [assignments, selectedStructureId, academicSession]);

  const sectionOptions = useMemo(() => {
    const base =
      classFilter === 'all' ? schoolSections : schoolSections.filter((s) => s.className === classFilter);
    return Array.from(new Set(base.map((s) => s.sectionName))).sort();
  }, [schoolSections, classFilter]);

  const toggleStudent = (id: string) => {
    setSelectedStudentIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStructure) return;
    const chosen = matchingStudents.filter((s) => selectedStudentIds.includes(s.id));
    if (chosen.length === 0) return;

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await assignFeeStructureToStudents({
        students: chosen,
        structure: activeStructure,
        items: activeItems,
        academicSession,
        discount: activeDiscount,
        discountReason,
        canApproveConcessionImmediately: canApproveConcessions,
      });
      setFeedback(
        `Assigned "${activeStructure.name}" to ${res.assignedCount} student(s).` +
          (res.skippedDuplicates > 0 ? ` Skipped ${res.skippedDuplicates} duplicate assignment(s).` : ''),
      );
      setSelectedStudentIds([]);
      await onReload();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to assign fees.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">Student Fee Assignment</h2>
        <p className="text-sm text-slate-600">
          Assign fee structures individually or in bulk by class and section, automatically generating installment schedules with duplicate protection.
        </p>
      </div>

      {feedback && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-sm text-emerald-900">
          {feedback}
        </div>
      )}

      <form onSubmit={handleAssign} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Academic Session</label>
            <select
              value={academicSession}
              onChange={(e) => setAcademicSession(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.label}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Filter Class</label>
            <select
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setSectionFilter('all');
              }}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="all">All Classes</option>
              {schoolClasses.map((c) => (
                <option key={c.id} value={c.className}>
                  {c.className}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Filter Section</label>
            <select
              value={sectionFilter}
              onChange={(e) => setSectionFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="all">All Sections</option>
              {sectionOptions.map((sec) => (
                <option key={sec} value={sec}>
                  Sec {sec}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Fee Structure Template</label>
            <select
              required
              value={selectedStructureId}
              onChange={(e) => setSelectedStructureId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {structures.filter((s) => s.active).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.className} · {formatPaise(s.totalAmountPaise)})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Optional Concession / Scholarship
            </label>
            <select
              value={selectedDiscountId}
              onChange={(e) => setSelectedDiscountId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">No Concession</option>
              {discounts
                .filter((d) => d.active)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.discountType === 'percentage' ? `${d.value}%` : formatPaise(d.value)}
                    {d.requiresApproval && !canApproveConcessions ? ' · Pending Approval' : ''})
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Concession Justification</label>
            <input
              type="text"
              placeholder="Optional scholarship / sibling verification note"
              value={discountReason}
              onChange={(e) => setDiscountReason(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">
              Eligible Active Students ({matchingStudents.length}) · Selected ({selectedStudentIds.length})
            </span>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() =>
                  setSelectedStudentIds(matchingStudents.filter((s) => !assignedMap.has(s.id)).map((s) => s.id))
                }
                className="font-semibold text-[#162C4E] hover:underline"
              >
                Select All Unassigned
              </button>
              <button
                type="button"
                onClick={() => setSelectedStudentIds([])}
                className="text-slate-500 hover:underline"
              >
                Clear
              </button>
            </div>
          </div>
          {matchingStudents.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-500">No active students match selected filters.</p>
          ) : (
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-200">
              {matchingStudents.map((s) => {
                const alreadyAssigned = assignedMap.has(s.id);
                const checked = selectedStudentIds.includes(s.id);
                return (
                  <label
                    key={s.id}
                    className={`flex items-center justify-between px-4 py-2.5 text-sm ${
                      alreadyAssigned ? 'bg-slate-50/70 opacity-75' : 'hover:bg-slate-50 cursor-pointer'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        disabled={alreadyAssigned}
                        checked={checked}
                        onChange={() => toggleStudent(s.id)}
                      />
                      <span>
                        <span className="font-semibold text-slate-900">{s.fullName}</span>
                        <span className="text-xs text-slate-500 ml-2 font-mono">{s.studentId}</span>
                      </span>
                    </span>
                    <span className="text-xs text-slate-600">
                      {s.className} Sec {s.sectionName} ·{' '}
                      {alreadyAssigned ? (
                        <span className="text-emerald-700 font-semibold">Already Assigned</span>
                      ) : (
                        <span>Ready</span>
                      )}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting || !activeStructure || selectedStudentIds.length === 0}
          className="px-5 py-2.5 text-xs font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-50"
        >
          {submitting
            ? 'Generating Assignments & Installments...'
            : `Assign Fee Structure (${selectedStudentIds.length} Selected)`}
        </button>
      </form>
    </div>
  );
}

// =========================================================================
// 5. INSTALLMENTS, OVERDUE TRACKING & ADJUSTMENTS MODULE
// =========================================================================
export function InstallmentsAndDueFeesModule({
  installments,
  assignments,
  structures,
  paymentSettings,
  canAdjustFees,
  onCollectForStudent,
  onReload,
}: {
  installments: StudentFeeInstallment[];
  assignments: StudentFeeAssignment[];
  structures: FeeStructure[];
  paymentSettings: PaymentSettings;
  canAdjustFees: boolean;
  onCollectForStudent: (studentDocId: string, installmentId: string) => void;
  onReload: () => Promise<void>;
}) {
  const [statusFilter, setStatusFilter] = useState<'all' | InstallmentStatus>('all');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const [adjustTarget, setAdjustTarget] = useState<StudentFeeInstallment | null>(null);
  const [adjustType, setAdjustType] = useState<'late_fee_waiver' | 'late_fee_add' | 'balance_correction'>(
    'late_fee_waiver',
  );
  const [adjustRupees, setAdjustRupees] = useState('0');
  const [adjustReason, setAdjustReason] = useState('');
  const [savingAdj, setSavingAdj] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return installments.filter((i) => {
      if (statusFilter !== 'all' && i.status !== statusFilter) return false;
      if (q && !`${i.studentName} ${i.studentId} ${i.className} ${i.installmentName}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [installments, statusFilter, search]);

  const handleRefreshOverdue = async () => {
    setRefreshing(true);
    setMsg(null);
    try {
      const updated = await recomputeInstallmentOverdueAndLateFees({
        assignments,
        installments,
        structures,
        paymentSettings,
      });
      setMsg(
        updated > 0
          ? `Recomputed due statuses and accrued late fees for ${updated} installment(s).`
          : 'All installment statuses and late fees are already up to date.',
      );
      await onReload();
    } finally {
      setRefreshing(false);
    }
  };

  const handleSaveAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    const assign = assignments.find((a) => a.id === adjustTarget.assignmentId);
    if (!assign) return;

    setSavingAdj(true);
    try {
      await adjustInstallmentOrWaiveLateFee({
        assignment: assign,
        installment: adjustTarget,
        allInstallmentsForAssignment: installments.filter((i) => i.assignmentId === assign.id),
        adjustmentType: adjustType,
        amountPaise: parseRupeesToPaise(adjustRupees),
        reason: adjustReason,
      });
      setAdjustTarget(null);
      setAdjustReason('');
      await onReload();
    } finally {
      setSavingAdj(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">Installments &amp; Due Dates</h2>
          <p className="text-sm text-slate-600">
            Track scheduled fee installments, recalculate late fees after grace periods, and process authorized fee waivers.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleRefreshOverdue()}
          disabled={refreshing}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Recalculating...' : 'Recompute Overdue & Late Fees'}</span>
        </button>
      </div>

      {msg && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-sm text-emerald-900">{msg}</div>
      )}

      <div className="flex flex-col sm:flex-row justify-between gap-3">
        <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(['all', 'overdue', 'due', 'partially_paid', 'upcoming', 'paid', 'waived'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                statusFilter === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {st === 'all' ? 'All' : INSTALLMENT_STATUS_LABELS[st]}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student or installment..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No installments match the current filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Installment</th>
                  <th className="px-4 py-3 font-semibold">Due Date</th>
                  <th className="px-4 py-3 font-semibold text-right">Fee</th>
                  <th className="px-4 py-3 font-semibold text-right">Late Fee</th>
                  <th className="px-4 py-3 font-semibold text-right">Paid</th>
                  <th className="px-4 py-3 font-semibold text-right">Balance</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((inst) => (
                  <tr key={inst.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{inst.studentName}</p>
                      <p className="text-xs text-slate-500">
                        {inst.studentId} · {inst.className} Sec {inst.sectionName}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      <p className="font-semibold">{inst.installmentName}</p>
                      <p className="text-slate-500 truncate max-w-[180px]">{inst.categoryName}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums">{inst.dueDate}</td>
                    <td className="px-4 py-3 font-mono text-xs text-right tabular-nums">
                      {formatPaise(inst.amountPaise - inst.discountPaise)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-right tabular-nums text-amber-800">
                      {formatPaise(inst.lateFeePaise)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-right tabular-nums text-emerald-700">
                      {formatPaise(inst.paidPaise)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-right tabular-nums text-slate-900">
                      {formatPaise(inst.balancePaise)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block px-2 py-0.5 text-[11px] font-semibold border rounded ${
                          INSTALLMENT_STATUS_TONE[inst.status]
                        }`}
                      >
                        {INSTALLMENT_STATUS_LABELS[inst.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      {inst.balancePaise > 0 && (
                        <button
                          type="button"
                          onClick={() => onCollectForStudent(inst.studentDocId, inst.id)}
                          className="text-xs font-semibold text-[#162C4E] hover:underline"
                        >
                          Collect
                        </button>
                      )}
                      {canAdjustFees && inst.status !== 'paid' && (
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustTarget(inst);
                            setAdjustType(inst.lateFeePaise > 0 ? 'late_fee_waiver' : 'balance_correction');
                            setAdjustRupees(paiseToRupeesString(inst.lateFeePaise));
                            setAdjustReason('');
                          }}
                          className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>Adjust</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Authorized Adjustment Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveAdjustment} className="bg-white rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Fee Adjustment — {adjustTarget.studentName}
              </h3>
              <button type="button" onClick={() => setAdjustTarget(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Installment: {adjustTarget.installmentName} · Current Balance:{' '}
              <strong className="tabular-nums">{formatPaise(adjustTarget.balancePaise)}</strong>
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Adjustment Type</label>
              <select
                value={adjustType}
                onChange={(e) => setAdjustType(e.target.value as typeof adjustType)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="late_fee_waiver">Waive Late Fee ({formatPaise(adjustTarget.lateFeePaise)})</option>
                <option value="late_fee_add">Add Late Fee Charge</option>
                <option value="balance_correction">Authorized Balance Credit / Waiver</option>
              </select>
            </div>
            {adjustType !== 'late_fee_waiver' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (INR)</label>
                <input
                  type="number"
                  min={1}
                  step="0.01"
                  required
                  value={adjustRupees}
                  onChange={(e) => setAdjustRupees(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mandatory Audit Reason</label>
              <textarea
                rows={3}
                required
                placeholder="Reason for late fee waiver or fee adjustment..."
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="px-4 py-2 text-xs border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingAdj}
                className="px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
              >
                {savingAdj ? 'Applying...' : 'Confirm Adjustment'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// =========================================================================
// 6. FEE COLLECTION & ONLINE PAYMENT GATEWAY MODULE
// =========================================================================
export function FeeCollectionModule({
  students,
  assignments,
  installments,
  paymentSettings,
  schoolSettings,
  initialStudentDocId,
  initialInstallmentId,
  onReload,
}: {
  students: StudentRecord[];
  assignments: StudentFeeAssignment[];
  installments: StudentFeeInstallment[];
  paymentSettings: PaymentSettings;
  schoolSettings: SchoolSettings;
  initialStudentDocId?: string;
  initialInstallmentId?: string;
  onReload: () => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [selectedStudentDocId, setSelectedStudentDocId] = useState(initialStudentDocId || '');
  const [selectedAssignmentId, setSelectedAssignmentId] = useState('');
  const [targetInstallmentId, setTargetInstallmentId] = useState(initialInstallmentId || '');
  const [amountRupees, setAmountRupees] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentMethod, setPaymentMethod] = useState<FeePaymentMethod>('upi');
  const [transactionRef, setTransactionRef] = useState('');
  const [remarks, setRemarks] = useState('');

  const [gatewayStatus, setGatewayStatus] = useState<GatewayStatusResponse | null>(null);
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [latestReceipt, setLatestReceipt] = useState<FeeReceipt | null>(null);

  useEffect(() => {
    if (initialStudentDocId) {
      setSelectedStudentDocId(initialStudentDocId);
    }
    if (initialInstallmentId) {
      setTargetInstallmentId(initialInstallmentId);
    }
  }, [initialStudentDocId, initialInstallmentId]);

  useEffect(() => {
    void fetchGatewayStatusFromServer()
      .then(setGatewayStatus)
      .catch(() => setGatewayStatus(null));
  }, []);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => assignments.some((a) => a.studentDocId === s.id))
      .filter((s) => {
        if (!q) return true;
        return `${s.fullName} ${s.studentId} ${s.className} ${s.parentPhone}`.toLowerCase().includes(q);
      });
  }, [students, assignments, search]);

  const studentAssignments = useMemo(
    () => assignments.filter((a) => a.studentDocId === selectedStudentDocId),
    [assignments, selectedStudentDocId],
  );

  useEffect(() => {
    if (studentAssignments.length === 0) {
      setSelectedAssignmentId('');
      return;
    }
    const stillValid = studentAssignments.some((a) => a.id === selectedAssignmentId);
    if (!stillValid) {
      const open = studentAssignments.find((a) => a.outstandingPaise > 0) || studentAssignments[0];
      setSelectedAssignmentId(open.id);
    }
  }, [studentAssignments, selectedAssignmentId]);

  const activeAssignment = studentAssignments.find((a) => a.id === selectedAssignmentId) || null;
  const activeInstallments = useMemo(
    () => installments.filter((i) => i.assignmentId === activeAssignment?.id),
    [installments, activeAssignment],
  );

  useEffect(() => {
    if (!activeAssignment) {
      setAmountRupees('');
      return;
    }
    if (targetInstallmentId) {
      const inst = activeInstallments.find((i) => i.id === targetInstallmentId);
      if (inst && inst.balancePaise > 0) {
        setAmountRupees(paiseToRupeesString(inst.balancePaise));
        return;
      }
    }
    const firstDue = activeInstallments.find((i) => i.balancePaise > 0);
    setAmountRupees(paiseToRupeesString(firstDue ? firstDue.balancePaise : activeAssignment.outstandingPaise));
  }, [activeAssignment, activeInstallments, targetInstallmentId]);

  const handleCollectOfflineOrDirect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAssignment) return;
    setErrorMsg(null);
    const amountPaise = parseRupeesToPaise(amountRupees);
    if (!paymentSettings.allowPartialPayments && amountPaise < activeAssignment.outstandingPaise) {
      const targetInst = activeInstallments.find((i) => i.id === targetInstallmentId);
      if (!targetInst || amountPaise < targetInst.balancePaise) {
        setErrorMsg('Partial installment payments are currently disabled in school payment settings.');
        return;
      }
    }

    setProcessing(true);
    try {
      if (paymentMethod === 'online_gateway') {
        if (!gatewayStatus?.gatewayConfigured) {
          throw new Error(
            'Online payment gateway (Razorpay) is not configured on this server. Configure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET or select UPI/Bank Transfer/Cash.',
          );
        }

        const order = await createGatewayOrderFlow({
          assignment: activeAssignment,
          installmentId: targetInstallmentId || undefined,
          amountPaise,
        });

        const loaded = await loadRazorpayCheckoutScript();
        if (!loaded || !window.Razorpay) {
          throw new Error('Unable to load Razorpay Checkout SDK in browser. Check network access.');
        }

        const student = students.find((s) => s.id === activeAssignment.studentDocId);
        await new Promise<void>((resolve, reject) => {
          const rzp = new window.Razorpay!({
            key: order.keyId,
            amount: order.amountPaise,
            currency: order.currency,
            name: schoolSettings.schoolName,
            description: `${activeAssignment.feeStructureName} (${activeAssignment.studentId})`,
            order_id: order.providerOrderId,
            prefill: {
              name: student?.fatherName || activeAssignment.studentName,
              email: student?.parentEmail || '',
              contact: student?.parentPhone || '',
            },
            handler: async (response: {
              razorpay_order_id: string;
              razorpay_payment_id: string;
              razorpay_signature: string;
            }) => {
              try {
                const res = await verifyGatewayOrderAndRecordPayment({
                  orderDocId: order.orderDocId,
                  assignment: activeAssignment,
                  installmentsForAssignment: activeInstallments,
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                  expectedAmountPaise: order.amountPaise,
                  targetInstallmentId: targetInstallmentId || undefined,
                });
                setLatestReceipt(res.receipt);
                await onReload();
                resolve();
              } catch (verErr) {
                reject(verErr);
              }
            },
            modal: {
              ondismiss: () => reject(new Error('Online checkout window was closed before payment completion.')),
            },
          });
          rzp.open();
        });
        return;
      }

      const res = await recordFeePayment({
        assignment: activeAssignment,
        installmentsForAssignment: activeInstallments,
        amountPaise,
        paymentDate,
        paymentMethod,
        transactionRef,
        remarks,
        targetInstallmentId: targetInstallmentId || undefined,
      });
      setLatestReceipt(res.receipt);
      setTransactionRef('');
      setRemarks('');
      await onReload();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to record fee payment.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">Fee Collection Counter</h2>
        <p className="text-sm text-slate-600">
          Collect full or partial fee payments against student installments and generate immutable official receipts.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Student Picker */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find student with fee ledger..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="max-h-[460px] overflow-y-auto divide-y divide-slate-200">
            {filteredStudents.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">
                No students with assigned fees match search. Assign fees first under Student Fee Assignment.
              </p>
            ) : (
              filteredStudents.map((s) => {
                const stAssigns = assignments.filter((a) => a.studentDocId === s.id);
                const stBalance = sumPaise(stAssigns.map((a) => a.outstandingPaise));
                const active = selectedStudentDocId === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSelectedStudentDocId(s.id);
                      setTargetInstallmentId('');
                      setLatestReceipt(null);
                      setErrorMsg(null);
                    }}
                    className={`w-full text-left p-3 rounded-lg transition-colors flex items-center justify-between gap-2 ${
                      active ? 'bg-[#162C4E] text-white' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{s.fullName}</p>
                      <p className={`text-xs truncate ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                        {s.studentId} · {s.className} Sec {s.sectionName}
                      </p>
                    </div>
                    <span
                      className={`font-mono text-xs font-semibold tabular-nums shrink-0 ${
                        active ? 'text-amber-300' : stBalance > 0 ? 'text-amber-800' : 'text-emerald-700'
                      }`}
                    >
                      {formatPaise(stBalance)}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Ledger & Payment Form */}
        <div className="lg:col-span-8 space-y-5">
          {!activeAssignment ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Select a student on the left to inspect installments and record payment.
            </div>
          ) : (
            <>
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-slate-900">
                      {activeAssignment.studentName} ({activeAssignment.studentId})
                    </h3>
                    <p className="text-xs text-slate-500">
                      {activeAssignment.className} Sec {activeAssignment.sectionName} · {activeAssignment.academicSession}
                    </p>
                  </div>
                  {studentAssignments.length > 1 && (
                    <select
                      value={selectedAssignmentId}
                      onChange={(e) => setSelectedAssignmentId(e.target.value)}
                      className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {studentAssignments.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.feeStructureName}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-lg">
                  <div>
                    <p className="text-[11px] text-slate-500">Net Payable</p>
                    <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {formatPaise(activeAssignment.netPayablePaise)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Discount</p>
                    <p className="font-mono text-sm font-semibold text-[#9A6B2F] tabular-nums">
                      {formatPaise(activeAssignment.discountPaise)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Paid</p>
                    <p className="font-mono text-sm font-semibold text-emerald-700 tabular-nums">
                      {formatPaise(activeAssignment.paidPaise)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Outstanding</p>
                    <p className="font-mono text-sm font-semibold text-red-700 tabular-nums">
                      {formatPaise(activeAssignment.outstandingPaise)}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Installments</p>
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                    {activeInstallments.map((inst) => (
                      <div key={inst.id} className="px-3 py-2 flex items-center justify-between text-xs gap-3">
                        <div>
                          <p className="font-semibold text-slate-900">
                            {inst.installmentName} <span className="text-slate-500">(Due {inst.dueDate})</span>
                          </p>
                        </div>
                        <div className="flex items-center gap-3 tabular-nums">
                          <span className="font-mono font-semibold text-slate-900">
                            Bal: {formatPaise(inst.balancePaise)}
                          </span>
                          <span className={`px-2 py-0.5 border rounded ${INSTALLMENT_STATUS_TONE[inst.status]}`}>
                            {INSTALLMENT_STATUS_LABELS[inst.status]}
                          </span>
                          {inst.balancePaise > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setTargetInstallmentId(inst.id);
                                setAmountRupees(paiseToRupeesString(inst.balancePaise));
                              }}
                              className="text-[#162C4E] font-semibold hover:underline"
                            >
                              Pay This
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {activeAssignment.outstandingPaise > 0 && (
                <form
                  onSubmit={handleCollectOfflineOrDirect}
                  className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
                >
                  <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-[#162C4E]" />
                    <span>Record Payment</span>
                  </h4>

                  {errorMsg && (
                    <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-900 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  {paymentMethod === 'online_gateway' && gatewayStatus && !gatewayStatus.gatewayConfigured && (
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-950">
                      Online payment gateway credentials (<code>RAZORPAY_KEY_ID</code>,{' '}
                      <code>RAZORPAY_KEY_SECRET</code>) are not configured in server environment. Configure them for
                      live/test checkout or record UPI/Bank Transfer/Cash directly below.
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Amount to Collect (INR)</label>
                      <input
                        type="number"
                        required
                        min="0.01"
                        step="0.01"
                        value={amountRupees}
                        onChange={(e) => setAmountRupees(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Date</label>
                      <input
                        type="date"
                        required
                        value={paymentDate}
                        onChange={(e) => setPaymentDate(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Method</label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value as FeePaymentMethod)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        {(Object.keys(METHOD_LABELS) as FeePaymentMethod[]).map((m) => (
                          <option key={m} value={m}>
                            {METHOD_LABELS[m]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      placeholder="Transaction / UPI UTR / Cheque Ref"
                      value={transactionRef}
                      onChange={(e) => setTransactionRef(e.target.value)}
                      className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                    <input
                      type="text"
                      placeholder="Counter remarks (optional)"
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={processing}
                    className="px-5 py-2.5 text-xs font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-50"
                  >
                    {processing
                      ? 'Processing...'
                      : paymentMethod === 'online_gateway'
                        ? 'Initiate Razorpay Checkout'
                        : 'Confirm Payment & Issue Receipt'}
                  </button>
                </form>
              )}

              {latestReceipt && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-900">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Official Receipt Generated: {latestReceipt.receiptNumber}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Receipt</span>
                    </button>
                  </div>
                  <div className="bg-white border border-emerald-200 rounded-lg p-4 text-xs space-y-1">
                    <p className="font-display text-base font-semibold text-slate-900">{schoolSettings.schoolName}</p>
                    <p className="text-slate-600">{schoolSettings.address}</p>
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 mt-2">
                      <p>
                        Student: <strong>{latestReceipt.studentName}</strong> ({latestReceipt.studentId})
                      </p>
                      <p>
                        Receipt No: <strong className="font-mono">{latestReceipt.receiptNumber}</strong>
                      </p>
                      <p>
                        Amount Paid: <strong className="tabular-nums">{formatPaise(latestReceipt.amountPaise)}</strong>
                      </p>
                      <p>
                        Remaining Balance:{' '}
                        <strong className="tabular-nums">{formatPaise(latestReceipt.remainingBalancePaise)}</strong>
                      </p>
                      <p>Method: {METHOD_LABELS[latestReceipt.paymentMethod]}</p>
                      <p>Date: {latestReceipt.paymentDate}</p>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
