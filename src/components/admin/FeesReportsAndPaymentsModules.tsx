import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Percent,
  Printer,
  RotateCcw,
  Search,
  Settings,
  X,
} from 'lucide-react';
import {
  AcademicSession,
  FeeAdjustment,
  FeeCategory,
  FeeDiscount,
  FeePayment,
  FeePaymentMethod,
  FeeReceipt,
  FeeRefund,
  FeeReminder,
  FinancialAuditLog,
  ParentRecord,
  PaymentAllocation,
  PaymentGatewayEvent,
  PaymentGatewayOrder,
  PaymentSettings,
  SchoolClass,
  SchoolSection,
  SchoolSettings,
  StudentConcession,
  StudentFeeAssignment,
  StudentFeeInstallment,
  StudentRecord,
} from '../../types/cms';
import { DEFAULT_SCHOOL_ID } from '../../lib/firebase';
import { formatPaise, paiseToRupeesString, parseRupeesToPaise, sumPaise } from '../../lib/moneyUtils';
import { makeSafeId } from '../../services/cmsService';
import {
  decideStudentConcession,
  downloadCsvFile,
  fetchGatewayStatusFromServer,
  GatewayStatusResponse,
  processFeeRefundOrReversal,
  requestOrGrantConcession,
  saveFeeDiscount,
  savePaymentSettings,
  sendFeeReminder,
} from '../../services/phase3Service';

const METHOD_LABELS: Record<FeePaymentMethod, string> = {
  cash: 'Cash',
  upi: 'UPI',
  bank_transfer: 'Bank Transfer / NEFT',
  cheque: 'Cheque / DD',
  card: 'POS Card',
  online_gateway: 'Online Gateway',
  other: 'Other',
};

function downloadExcelSpreadsheet(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const esc = (v: string | number) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/></head><body><table border="1"><thead><tr>${headers
    .map((h) => `<th>${esc(h)}</th>`)
    .join('')}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`)
    .join('')}</tbody></table></body></html>`;
  const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.xls') ? filename : `${filename}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// =========================================================================
// 7. IMMUTABLE FEE RECEIPTS & REFUND / REVERSAL MODULE
// =========================================================================
export function FeeReceiptsModule({
  receipts,
  payments,
  refunds,
  assignments,
  allocations,
  installments,
  schoolSettings,
  canProcessRefund,
  onReload,
}: {
  receipts: FeeReceipt[];
  payments: FeePayment[];
  refunds: FeeRefund[];
  assignments: StudentFeeAssignment[];
  allocations: PaymentAllocation[];
  installments: StudentFeeInstallment[];
  schoolSettings: SchoolSettings;
  canProcessRefund: boolean;
  onReload: () => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [previewReceipt, setPreviewReceipt] = useState<FeeReceipt | null>(null);

  const [refundTarget, setRefundTarget] = useState<FeeReceipt | null>(null);
  const [refundRupees, setRefundRupees] = useState('');
  const [refundMethod, setRefundMethod] = useState('bank_transfer');
  const [refundRef, setRefundRef] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [savingRefund, setSavingRefund] = useState(false);
  const [refundErr, setRefundErr] = useState<string | null>(null);

  const refundsByPayment = useMemo(() => {
    const map = new Map<string, FeeRefund[]>();
    refunds.forEach((r) => {
      const list = map.get(r.paymentId) || [];
      list.push(r);
      map.set(r.paymentId, list);
    });
    return map;
  }, [refunds]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return receipts.filter((r) => {
      if (dateFilter && r.paymentDate !== dateFilter) return false;
      if (
        q &&
        !`${r.receiptNumber} ${r.studentName} ${r.studentId} ${r.paymentCode} ${r.className}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [receipts, search, dateFilter]);

  const handleConfirmRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTarget) return;
    setRefundErr(null);
    const payment = payments.find((p) => p.id === refundTarget.paymentId);
    if (!payment) {
      setRefundErr('Original payment record not found.');
      return;
    }
    const assignment = assignments.find((a) => a.id === payment.assignmentId);
    if (!assignment) {
      setRefundErr('Student fee assignment record not found.');
      return;
    }
    setSavingRefund(true);
    try {
      await processFeeRefundOrReversal({
        payment,
        assignment,
        allocationsForPayment: allocations.filter((al) => al.paymentId === payment.id),
        installmentsForAssignment: installments.filter((i) => i.assignmentId === assignment.id),
        existingRefundsForPayment: refundsByPayment.get(payment.id) || [],
        refundAmountPaise: parseRupeesToPaise(refundRupees),
        refundMethod,
        refundReference: refundRef,
        reason: refundReason,
      });
      setRefundTarget(null);
      setRefundReason('');
      setRefundRef('');
      await onReload();
    } catch (err) {
      setRefundErr(err instanceof Error ? err.message : 'Unable to process refund/reversal.');
    } finally {
      setSavingRefund(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">Fee Receipts &amp; Reversals</h2>
        <p className="text-sm text-slate-600">
          Search immutable official fee receipts, print duplicate copies, and record authorized payment refunds or reversals.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Receipt #, Student ID or Name..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
          />
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
          />
          {dateFilter && (
            <button
              type="button"
              onClick={() => setDateFilter('')}
              className="text-xs text-slate-500 hover:underline"
            >
              Clear Date
            </button>
          )}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No fee receipts found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Receipt #</th>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Fee Components</th>
                  <th className="px-4 py-3 font-semibold">Date &amp; Method</th>
                  <th className="px-4 py-3 font-semibold text-right">Amount</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((rcpt) => {
                  const payRefunds = refundsByPayment.get(rcpt.paymentId) || [];
                  const refundedTotal = sumPaise(payRefunds.map((x) => x.refundAmountPaise));
                  const isReversed = refundedTotal >= rcpt.amountPaise;
                  const hasPartialRefund = refundedTotal > 0 && refundedTotal < rcpt.amountPaise;
                  return (
                    <tr key={rcpt.id}>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[#162C4E]">
                        {rcpt.receiptNumber}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{rcpt.studentName}</p>
                        <p className="text-xs text-slate-500">
                          {rcpt.studentId} · {rcpt.className} Sec {rcpt.sectionName}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 max-w-xs truncate">
                        {rcpt.feeCategorySummary}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 tabular-nums">
                        {rcpt.paymentDate} · {METHOD_LABELS[rcpt.paymentMethod] || rcpt.paymentMethod}
                      </td>
                      <td className="px-4 py-3 font-mono text-sm font-semibold text-right tabular-nums text-emerald-700">
                        {formatPaise(rcpt.amountPaise)}
                        {refundedTotal > 0 && (
                          <span className="block text-[11px] text-red-700">
                            Refunded: {formatPaise(refundedTotal)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">
                        {isReversed ? (
                          <span className="text-red-700">Reversed</span>
                        ) : hasPartialRefund ? (
                          <span className="text-amber-800">Partial Refund</span>
                        ) : (
                          <span className="text-emerald-700">Valid Receipt</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right space-x-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setPreviewReceipt(rcpt)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#162C4E] hover:underline"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Print / View</span>
                        </button>
                        {canProcessRefund && !isReversed && (
                          <button
                            type="button"
                            onClick={() => {
                              setRefundTarget(rcpt);
                              setRefundRupees(paiseToRupeesString(rcpt.amountPaise - refundedTotal));
                              setRefundErr(null);
                            }}
                            className="inline-flex items-center gap-1 text-xs text-red-700 hover:underline"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Refund</span>
                          </button>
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

      {/* Printable Receipt Modal */}
      {previewReceipt && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-xl w-full p-6 space-y-4">
            <div className="flex items-center justify-between print:hidden">
              <h3 className="font-display text-lg font-semibold text-slate-900">Official School Fee Receipt</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Save PDF</span>
                </button>
                <button type="button" onClick={() => setPreviewReceipt(null)} className="p-1">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="border-2 border-slate-900 rounded-lg p-5 space-y-4">
              <div className="border-b border-slate-300 pb-3 flex items-start justify-between">
                <div>
                  <h4 className="font-display text-xl font-semibold text-slate-900">{schoolSettings.schoolName}</h4>
                  <p className="text-xs text-slate-600">{schoolSettings.address}</p>
                  <p className="text-xs text-slate-500">
                    {schoolSettings.phone} · {schoolSettings.email}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] uppercase tracking-wider text-slate-500">Fee Receipt</p>
                  <p className="font-mono text-sm font-semibold text-[#162C4E]">{previewReceipt.receiptNumber}</p>
                  <p className="text-xs text-slate-600 tabular-nums">Date: {previewReceipt.paymentDate}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <p>
                  Student Name: <strong>{previewReceipt.studentName}</strong>
                </p>
                <p>
                  Student ID: <strong className="font-mono">{previewReceipt.studentId}</strong>
                </p>
                <p>
                  Class &amp; Section:{' '}
                  <strong>
                    {previewReceipt.className} - Sec {previewReceipt.sectionName}
                  </strong>
                </p>
                <p>
                  Academic Session: <strong>{previewReceipt.academicSession}</strong>
                </p>
                <p>
                  Payment Mode: <strong>{METHOD_LABELS[previewReceipt.paymentMethod]}</strong>
                </p>
                <p>
                  Reference No: <strong className="font-mono">{previewReceipt.transactionRef || previewReceipt.paymentCode}</strong>
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded p-3 text-xs space-y-2">
                <div className="flex justify-between font-semibold text-slate-800">
                  <span>Fee Particulars</span>
                  <span>Amount Paid</span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>{previewReceipt.feeCategorySummary}</span>
                  <span className="font-mono font-semibold tabular-nums">{formatPaise(previewReceipt.amountPaise)}</span>
                </div>
                <div className="border-t border-slate-200 pt-2 flex justify-between text-slate-700">
                  <span>Remaining Ledger Balance After Receipt</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatPaise(previewReceipt.remainingBalancePaise)}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2">
                <span>Collected By: {previewReceipt.receivedByEmail}</span>
                <span>Computer-generated receipt · {schoolSettings.schoolName}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Refund / Reversal Modal */}
      {refundTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleConfirmRefund} className="bg-white rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Refund / Reversal — {refundTarget.receiptNumber}
              </h3>
              <button type="button" onClick={() => setRefundTarget(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Creates an immutable refund audit entry and restores unpaid installment &amp; student balance automatically.
            </p>
            {refundErr && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded p-2">{refundErr}</p>}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Refund Amount (INR)</label>
                <input
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  value={refundRupees}
                  onChange={(e) => setRefundRupees(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Refund Method</label>
                <select
                  value={refundMethod}
                  onChange={(e) => setRefundMethod(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="bank_transfer">Bank Transfer / NEFT</option>
                  <option value="cheque">Cheque</option>
                  <option value="upi">UPI Reversal</option>
                  <option value="cash">Cash Counter</option>
                </select>
              </div>
            </div>
            <input
              type="text"
              placeholder="Reversal Reference / Bank TXN ID"
              value={refundRef}
              onChange={(e) => setRefundRef(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <textarea
              rows={3}
              required
              placeholder="Mandatory reason for refund or payment reversal..."
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="px-4 py-2 text-xs border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingRefund}
                className="px-4 py-2 text-xs font-semibold bg-red-700 text-white rounded-lg"
              >
                {savingRefund ? 'Processing...' : 'Confirm Refund / Reversal'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// =========================================================================
// 8. DISCOUNTS, SCHOLARSHIPS & CONCESSION APPROVALS MODULE
// =========================================================================
export function DiscountsConcessionsModule({
  discounts,
  concessions,
  assignments,
  installments,
  canManageRules,
  canApproveConcessions,
  onReload,
}: {
  discounts: FeeDiscount[];
  concessions: StudentConcession[];
  assignments: StudentFeeAssignment[];
  installments: StudentFeeInstallment[];
  canManageRules: boolean;
  canApproveConcessions: boolean;
  onReload: () => Promise<void>;
}) {
  const [ruleName, setRuleName] = useState('');
  const [ruleCategory, setRuleCategory] = useState<FeeDiscount['category']>('merit');
  const [ruleType, setRuleType] = useState<'fixed' | 'percentage'>('percentage');
  const [ruleValue, setRuleValue] = useState('15');
  const [requiresApproval, setRequiresApproval] = useState(true);
  const [savingRule, setSavingRule] = useState(false);

  const [selectedAssignmentId, setSelectedAssignmentId] = useState(assignments.find((a) => a.outstandingPaise > 0)?.id || '');
  const [selectedDiscountId, setSelectedDiscountId] = useState(discounts[0]?.id || '');
  const [reason, setReason] = useState('');
  const [customRupees, setCustomRupees] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedAssignmentId && assignments.length > 0) {
      setSelectedAssignmentId(assignments.find((a) => a.outstandingPaise > 0)?.id || assignments[0].id);
    }
    if (!selectedDiscountId && discounts.length > 0) {
      setSelectedDiscountId(discounts[0].id);
    }
  }, [assignments, discounts, selectedAssignmentId, selectedDiscountId]);

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim()) return;
    setSavingRule(true);
    try {
      const value =
        ruleType === 'fixed' ? parseRupeesToPaise(ruleValue) : Math.min(100, Math.max(0, Number(ruleValue) || 0));
      await saveFeeDiscount({
        id: makeSafeId('fdisc'),
        schoolId: DEFAULT_SCHOOL_ID,
        name: ruleName.trim(),
        category: ruleCategory,
        discountType: ruleType,
        value,
        requiresApproval,
        description: `${ruleCategory} concession`,
        active: true,
      });
      setRuleName('');
      await onReload();
    } finally {
      setSavingRule(false);
    }
  };

  const handleGrantOrRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const assign = assignments.find((a) => a.id === selectedAssignmentId);
    const disc = discounts.find((d) => d.id === selectedDiscountId);
    if (!assign || !disc) return;
    setMsg(null);
    try {
      const customPaise = customRupees.trim() ? parseRupeesToPaise(customRupees) : undefined;
      const res = await requestOrGrantConcession({
        assignment: assign,
        installmentsForAssignment: installments.filter((i) => i.assignmentId === assign.id),
        discount: disc,
        customAmountPaise: customPaise,
        reason,
        canApproveImmediately: canApproveConcessions,
      });
      setMsg(
        res.status === 'approved'
          ? `Approved and applied ${formatPaise(res.amountPaise)} concession to ${assign.studentName}.`
          : `Submitted ${formatPaise(res.amountPaise)} concession request for ${assign.studentName} awaiting approval.`,
      );
      setReason('');
      setCustomRupees('');
      await onReload();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to apply concession.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">Discounts, Scholarships &amp; Concessions</h2>
        <p className="text-sm text-slate-600">
          Manage scholarship schemes, submit student concession requests, and approve discounts with negative-balance protection.
        </p>
      </div>

      {msg && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-sm text-emerald-900">{msg}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {canManageRules && (
          <form onSubmit={handleSaveRule} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Percent className="w-4 h-4 text-[#9A6B2F]" />
              <span>Create Scholarship / Discount Rule</span>
            </h3>
            <input
              type="text"
              required
              placeholder="Discount Name (e.g. National Olympiad Merit 25%)"
              value={ruleName}
              onChange={(e) => setRuleName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <div className="grid grid-cols-3 gap-2">
              <select
                value={ruleCategory}
                onChange={(e) => setRuleCategory(e.target.value as FeeDiscount['category'])}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="sibling">Sibling</option>
                <option value="merit">Merit Scholarship</option>
                <option value="financial_aid">Financial Aid</option>
                <option value="staff_ward">Staff Ward</option>
                <option value="special">Special Concession</option>
                <option value="custom">Custom</option>
              </select>
              <select
                value={ruleType}
                onChange={(e) => setRuleType(e.target.value as 'fixed' | 'percentage')}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed INR</option>
              </select>
              <input
                type="number"
                required
                min={0}
                step="0.01"
                value={ruleValue}
                onChange={(e) => setRuleValue(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={requiresApproval}
                onChange={(e) => setRequiresApproval(e.target.checked)}
              />
              <span>Require Principal / Accountant approval before balance deduction</span>
            </label>
            <button
              type="submit"
              disabled={savingRule}
              className="px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
            >
              {savingRule ? 'Saving...' : 'Save Discount Rule'}
            </button>
          </form>
        )}

        <form onSubmit={handleGrantOrRequest} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Apply / Request Student Concession</h3>
          <select
            required
            value={selectedAssignmentId}
            onChange={(e) => setSelectedAssignmentId(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            {assignments
              .filter((a) => a.outstandingPaise > 0)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.studentName} ({a.studentId}) — Bal: {formatPaise(a.outstandingPaise)}
                </option>
              ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select
              required
              value={selectedDiscountId}
              onChange={(e) => setSelectedDiscountId(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {discounts
                .filter((d) => d.active)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.discountType === 'percentage' ? `${d.value}%` : formatPaise(d.value)})
                  </option>
                ))}
            </select>
            <input
              type="number"
              min={0}
              step="0.01"
              placeholder="Custom Amount INR (Optional)"
              value={customRupees}
              onChange={(e) => setCustomRupees(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
            />
          </div>
          <input
            type="text"
            required
            placeholder="Reason / Approval Document Reference"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg">
            Apply / Submit Concession
          </button>
        </form>
      </div>

      {/* Concession Approval Queue & Ledger */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Student Concessions &amp; Approval Queue</h3>
        </div>
        {concessions.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No student concessions applied yet.</p>
        ) : (
          <div className="divide-y divide-slate-200">
            {concessions.map((c) => {
              const assign = assignments.find((a) => a.id === c.assignmentId);
              return (
                <div key={c.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {c.studentName} ({c.className}) — {c.discountName}
                    </p>
                    <p className="text-xs text-slate-500">
                      Amount: <strong className="font-mono">{formatPaise(c.amountPaise)}</strong> · Requested by{' '}
                      {c.requestedByEmail} · Reason: {c.reason}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-semibold ${
                        c.status === 'approved'
                          ? 'text-emerald-700'
                          : c.status === 'rejected'
                            ? 'text-red-700'
                            : 'text-amber-800'
                      }`}
                    >
                      {c.status.replace('_', ' ')}
                    </span>
                    {canApproveConcessions && c.status === 'pending_approval' && assign && (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            await decideStudentConcession({
                              concession: c,
                              assignment: assign,
                              installmentsForAssignment: installments.filter((i) => i.assignmentId === assign.id),
                              decision: 'approved',
                            });
                            await onReload();
                          }}
                          className="px-3 py-1 text-xs font-semibold bg-emerald-700 text-white rounded"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await decideStudentConcession({
                              concession: c,
                              assignment: assign,
                              installmentsForAssignment: installments.filter((i) => i.assignmentId === assign.id),
                              decision: 'rejected',
                            });
                            await onReload();
                          }}
                          className="px-3 py-1 text-xs font-semibold border border-red-300 text-red-700 rounded"
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// =========================================================================
// 9. DEFAULTERS & PAYMENT REMINDERS MODULE
// =========================================================================
export function DefaultersModule({
  students,
  parents,
  assignments,
  installments,
  reminders,
  onCollectForStudent,
  onReload,
}: {
  students: StudentRecord[];
  parents: ParentRecord[];
  assignments: StudentFeeAssignment[];
  installments: StudentFeeInstallment[];
  reminders: FeeReminder[];
  onCollectForStudent: (studentDocId: string) => void;
  onReload: () => Promise<void>;
}) {
  const todayStr = new Date().toISOString().split('T')[0];
  const todayMs = new Date(todayStr).getTime();

  const [classFilter, setClassFilter] = useState('all');
  const [remTarget, setRemTarget] = useState<StudentFeeAssignment | null>(null);
  const [channel, setChannel] = useState<'in_app' | 'email' | 'sms' | 'whatsapp'>('in_app');
  const [note, setNote] = useState('Gentle reminder regarding pending overdue school fee installment.');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const defaulters = useMemo(() => {
    return assignments
      .filter((a) => a.outstandingPaise > 0)
      .filter((a) => classFilter === 'all' || a.className === classFilter)
      .map((a) => {
        const insts = installments.filter(
          (i) =>
            i.assignmentId === a.id &&
            i.balancePaise > 0 &&
            i.status !== 'paid' &&
            i.status !== 'waived' &&
            (i.status === 'overdue' || i.dueDate < todayStr),
        );
        const oldestDue = insts.map((i) => i.dueDate).sort()[0];
        const daysOverdue = oldestDue
          ? Math.max(0, Math.floor((todayMs - new Date(oldestDue).getTime()) / (1000 * 60 * 60 * 24)))
          : 0;
        const student = students.find((s) => s.id === a.studentDocId);
        const parent = parents.find((p) => p.linkedStudentDocIds.includes(a.studentDocId));
        return {
          assignment: a,
          overdueCount: insts.length,
          overdueAmountPaise: sumPaise(insts.map((i) => i.balancePaise)),
          daysOverdue,
          contactPhone: student?.parentPhone || parent?.contactNumber || '—',
          contactEmail: student?.parentEmail || parent?.email || '—',
        };
      })
      .filter((row) => row.overdueCount > 0 || row.assignment.status === 'overdue')
      .sort((a, b) => b.daysOverdue - a.daysOverdue);
  }, [assignments, installments, students, parents, classFilter, todayStr, todayMs]);

  const classNames = useMemo(
    () => Array.from(new Set(assignments.map((a) => a.className))).sort(),
    [assignments],
  );

  const handleSendReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTarget) return;
    setSending(true);
    setFeedback(null);
    const st = students.find((s) => s.id === remTarget.studentDocId);
    const contact = channel === 'email' ? st?.parentEmail || '' : st?.parentPhone || '';
    try {
      const rem = await sendFeeReminder({
        assignment: remTarget,
        channel,
        recipientContact: contact,
        note,
      });
      setFeedback(
        channel === 'in_app'
          ? `Logged in-app fee reminder for ${rem.studentName}.`
          : rem.externalDelivered
            ? `Dispatched ${channel.toUpperCase()} reminder for ${rem.studentName}.`
            : `Logged in-app reminder for ${rem.studentName}. External ${channel.toUpperCase()} webhook provider is not configured on this server.`,
      );
      setRemTarget(null);
      await onReload();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">Fee Defaulters &amp; Reminders</h2>
          <p className="text-sm text-slate-600">
            Monitor overdue student balances, review verified guardian contact details, and log/dispatch fee reminders.
          </p>
        </div>
        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">All Classes</option>
          {classNames.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {feedback && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-sm text-amber-950">{feedback}</div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {defaulters.length === 0 ? (
          <p className="p-8 text-center text-sm text-emerald-800">No overdue fee defaulters matching selected class.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Parent Contact</th>
                  <th className="px-4 py-3 font-semibold text-right">Overdue Inst.</th>
                  <th className="px-4 py-3 font-semibold text-right">Days Overdue</th>
                  <th className="px-4 py-3 font-semibold text-right">Overdue Balance</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {defaulters.map((row) => (
                  <tr key={row.assignment.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{row.assignment.studentName}</p>
                      <p className="text-xs text-slate-500">
                        {row.assignment.studentId} · {row.assignment.className} Sec {row.assignment.sectionName}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <p className="font-mono">{row.contactPhone}</p>
                      <p>{row.contactEmail}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-right tabular-nums">{row.overdueCount}</td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-right text-red-700 tabular-nums">
                      {row.daysOverdue}d
                    </td>
                    <td className="px-4 py-3 font-mono text-sm font-semibold text-right text-red-800 tabular-nums">
                      {formatPaise(row.overdueAmountPaise || row.assignment.outstandingPaise)}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setRemTarget(row.assignment);
                          setFeedback(null);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold border border-slate-300 rounded hover:bg-slate-50"
                      >
                        <BellRing className="w-3.5 h-3.5" />
                        <span>Remind</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onCollectForStudent(row.assignment.studentDocId)}
                        className="px-2.5 py-1 text-xs font-semibold bg-[#162C4E] text-white rounded"
                      >
                        Collect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent Reminders Sent */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Recent Payment Reminder History</h3>
        </div>
        {reminders.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">No reminders logged yet.</p>
        ) : (
          <div className="divide-y divide-slate-200">
            {reminders.slice(0, 12).map((rem) => (
              <div key={rem.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold text-slate-900">{rem.studentName}</span> ({rem.studentId}) —{' '}
                  <span className="uppercase font-mono">{rem.channel}</span> · {rem.note}
                </div>
                <span className="text-slate-500">
                  {rem.externalDelivered ? 'External Delivered' : 'In-App Logged'} · By {rem.sentByEmail}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {remTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleSendReminder} className="bg-white rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Send Fee Reminder — {remTarget.studentName}
              </h3>
              <button type="button" onClick={() => setRemTarget(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Channel</label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as typeof channel)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="in_app">In-App Admin Alert</option>
                <option value="email">Parent Email Webhook</option>
                <option value="sms">Parent SMS Webhook</option>
                <option value="whatsapp">Parent WhatsApp Webhook</option>
              </select>
            </div>
            <textarea
              rows={3}
              required
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRemTarget(null)}
                className="px-4 py-2 text-xs border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sending}
                className="px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
              >
                {sending ? 'Sending...' : 'Send Reminder'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// =========================================================================
// 10. FINANCIAL REPORTS (10 REPORTS) + IMMUTABLE TRANSACTION HISTORY
// =========================================================================
type ReportKey =
  | 'daily_collection'
  | 'monthly_collection'
  | 'annual_collection'
  | 'class_summary'
  | 'fee_category'
  | 'payment_method'
  | 'outstanding_fees'
  | 'defaulters'
  | 'discounts_concessions'
  | 'refunds_reversals';

const REPORT_LABELS: Record<ReportKey, string> = {
  daily_collection: '1. Daily Fee Collection Report',
  monthly_collection: '2. Monthly Fee Collection Report',
  annual_collection: '3. Annual Fee Collection Report',
  class_summary: '4. Class-wise Fee Summary Report',
  fee_category: '5. Fee Category Collection Report',
  payment_method: '6. Payment Method Report',
  outstanding_fees: '7. Outstanding Fee Report',
  defaulters: '8. Defaulter Report',
  discounts_concessions: '9. Discount & Concession Report',
  refunds_reversals: '10. Refund & Reversal Report',
};

export function FinancialReportsAndHistoryModule({
  sessions,
  schoolClasses,
  schoolSections,
  categories,
  assignments,
  installments,
  payments,
  concessions,
  refunds,
  adjustments,
  gatewayOrders,
  gatewayEvents,
  financialAuditLogs,
  canViewAuditLogs,
}: {
  sessions: AcademicSession[];
  schoolClasses: SchoolClass[];
  schoolSections: SchoolSection[];
  categories: FeeCategory[];
  assignments: StudentFeeAssignment[];
  installments: StudentFeeInstallment[];
  payments: FeePayment[];
  concessions: StudentConcession[];
  refunds: FeeRefund[];
  adjustments: FeeAdjustment[];
  gatewayOrders: PaymentGatewayOrder[];
  gatewayEvents: PaymentGatewayEvent[];
  financialAuditLogs: FinancialAuditLog[];
  canViewAuditLogs: boolean;
}) {
  const [viewMode, setViewMode] = useState<'reports' | 'transactions'>('reports');
  const [reportKey, setReportKey] = useState<ReportKey>('daily_collection');
  const [sessionFilter, setSessionFilter] = useState('all');
  const [classFilter, setClassFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const sectionOptions = useMemo(() => {
    const base =
      classFilter === 'all' ? schoolSections : schoolSections.filter((s) => s.className === classFilter);
    return Array.from(new Set(base.map((s) => s.sectionName))).sort();
  }, [schoolSections, classFilter]);

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      if (sessionFilter !== 'all' && p.academicSession !== sessionFilter) return false;
      if (classFilter !== 'all' && p.className !== classFilter) return false;
      if (sectionFilter !== 'all' && p.sectionName !== sectionFilter) return false;
      if (methodFilter !== 'all' && p.paymentMethod !== methodFilter) return false;
      if (categoryFilter !== 'all' && !p.feeComponentsSummary.toLowerCase().includes(categoryFilter.toLowerCase())) {
        return false;
      }
      if (fromDate && p.paymentDate < fromDate) return false;
      if (toDate && p.paymentDate > toDate) return false;
      return true;
    });
  }, [payments, sessionFilter, classFilter, sectionFilter, methodFilter, categoryFilter, fromDate, toDate]);

  const filteredAssignments = useMemo(() => {
    return assignments.filter((a) => {
      if (sessionFilter !== 'all' && a.academicSession !== sessionFilter) return false;
      if (classFilter !== 'all' && a.className !== classFilter) return false;
      if (sectionFilter !== 'all' && a.sectionName !== sectionFilter) return false;
      return true;
    });
  }, [assignments, sessionFilter, classFilter, sectionFilter]);

  const reportData = useMemo((): { headers: string[]; rows: Array<Array<string | number>> } => {
    const todayStr = new Date().toISOString().split('T')[0];

    if (reportKey === 'daily_collection') {
      const grouped = new Map<string, { count: number; totalPaise: number }>();
      filteredPayments.forEach((p) => {
        const cur = grouped.get(p.paymentDate) || { count: 0, totalPaise: 0 };
        grouped.set(p.paymentDate, { count: cur.count + 1, totalPaise: cur.totalPaise + p.amountPaise });
      });
      return {
        headers: ['Payment Date', 'Transactions', 'Total Collected (INR)'],
        rows: Array.from(grouped.entries())
          .sort(([a], [b]) => b.localeCompare(a))
          .map(([dt, g]) => [dt, g.count, formatPaise(g.totalPaise)]),
      };
    }

    if (reportKey === 'monthly_collection') {
      const grouped = new Map<string, { count: number; totalPaise: number }>();
      filteredPayments.forEach((p) => {
        const ym = p.paymentDate.slice(0, 7);
        const cur = grouped.get(ym) || { count: 0, totalPaise: 0 };
        grouped.set(ym, { count: cur.count + 1, totalPaise: cur.totalPaise + p.amountPaise });
      });
      return {
        headers: ['Month (YYYY-MM)', 'Transactions', 'Total Collected (INR)'],
        rows: Array.from(grouped.entries())
          .sort(([a], [b]) => b.localeCompare(a))
          .map(([ym, g]) => [ym, g.count, formatPaise(g.totalPaise)]),
      };
    }

    if (reportKey === 'annual_collection') {
      const grouped = new Map<string, { count: number; totalPaise: number }>();
      filteredPayments.forEach((p) => {
        const cur = grouped.get(p.academicSession) || { count: 0, totalPaise: 0 };
        grouped.set(p.academicSession, { count: cur.count + 1, totalPaise: cur.totalPaise + p.amountPaise });
      });
      return {
        headers: ['Academic Session', 'Payments', 'Total Collected (INR)'],
        rows: Array.from(grouped.entries()).map(([ses, g]) => [ses, g.count, formatPaise(g.totalPaise)]),
      };
    }

    if (reportKey === 'class_summary') {
      const map = new Map<string, { students: number; net: number; paid: number; bal: number }>();
      filteredAssignments.forEach((a) => {
        const cur = map.get(a.className) || { students: 0, net: 0, paid: 0, bal: 0 };
        map.set(a.className, {
          students: cur.students + 1,
          net: cur.net + a.netPayablePaise,
          paid: cur.paid + a.paidPaise,
          bal: cur.bal + a.outstandingPaise,
        });
      });
      return {
        headers: ['Class', 'Ledgers', 'Net Payable', 'Paid', 'Outstanding'],
        rows: Array.from(map.entries()).map(([cls, g]) => [
          cls,
          g.students,
          formatPaise(g.net),
          formatPaise(g.paid),
          formatPaise(g.bal),
        ]),
      };
    }

    if (reportKey === 'fee_category') {
      const catRows = categories.map((cat) => {
        const matching = filteredPayments.filter((p) =>
          p.feeComponentsSummary.toLowerCase().includes(cat.name.toLowerCase()),
        );
        return [
          cat.code,
          cat.name,
          matching.length,
          formatPaise(sumPaise(matching.map((m) => m.amountPaise))),
        ];
      });
      return {
        headers: ['Code', 'Fee Category', 'Matched Receipts', 'Collected (INR)'],
        rows: catRows,
      };
    }

    if (reportKey === 'payment_method') {
      const map = new Map<FeePaymentMethod, { count: number; totalPaise: number }>();
      filteredPayments.forEach((p) => {
        const cur = map.get(p.paymentMethod) || { count: 0, totalPaise: 0 };
        map.set(p.paymentMethod, { count: cur.count + 1, totalPaise: cur.totalPaise + p.amountPaise });
      });
      return {
        headers: ['Payment Method', 'Transactions', 'Total Amount'],
        rows: Array.from(map.entries()).map(([m, g]) => [METHOD_LABELS[m] || m, g.count, formatPaise(g.totalPaise)]),
      };
    }

    if (reportKey === 'outstanding_fees') {
      return {
        headers: ['Student ID', 'Student Name', 'Class', 'Fee Structure', 'Paid', 'Outstanding'],
        rows: filteredAssignments
          .filter((a) => a.outstandingPaise > 0)
          .map((a) => [
            a.studentId,
            a.studentName,
            `${a.className} Sec ${a.sectionName}`,
            a.feeStructureName,
            formatPaise(a.paidPaise),
            formatPaise(a.outstandingPaise),
          ]),
      };
    }

    if (reportKey === 'defaulters') {
      return {
        headers: ['Student ID', 'Student Name', 'Class', 'Installment', 'Due Date', 'Overdue Balance'],
        rows: installments
          .filter(
            (i) =>
              i.balancePaise > 0 &&
              i.status !== 'paid' &&
              i.status !== 'waived' &&
              (i.status === 'overdue' || i.dueDate < todayStr) &&
              (sessionFilter === 'all' || i.academicSession === sessionFilter) &&
              (classFilter === 'all' || i.className === classFilter),
          )
          .map((i) => [
            i.studentId,
            i.studentName,
            `${i.className} Sec ${i.sectionName}`,
            i.installmentName,
            i.dueDate,
            formatPaise(i.balancePaise),
          ]),
      };
    }

    if (reportKey === 'discounts_concessions') {
      return {
        headers: ['Date', 'Student', 'Class', 'Concession Scheme', 'Amount', 'Status', 'Reason'],
        rows: concessions
          .filter((c) => (sessionFilter === 'all' || c.academicSession === sessionFilter) && (classFilter === 'all' || c.className === classFilter))
          .map((c) => [
            c.appliedAt,
            `${c.studentName} (${c.studentId})`,
            c.className,
            c.discountName,
            formatPaise(c.amountPaise),
            c.status,
            c.reason,
          ]),
      };
    }

    // refunds_reversals
    return {
      headers: ['Receipt #', 'Student', 'Method', 'Reference', 'Refunded Amount', 'Processed By', 'Reason'],
      rows: refunds.map((r) => [
        r.receiptNumber,
        `${r.studentName} (${r.studentId})`,
        r.refundMethod,
        r.refundReference,
        formatPaise(r.refundAmountPaise),
        r.processedByEmail,
        r.reason,
      ]),
    };
  }, [reportKey, filteredPayments, filteredAssignments, categories, installments, concessions, refunds, sessionFilter, classFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">Financial Reports &amp; Ledger Audit</h2>
          <p className="text-sm text-slate-600">
            Generate 10 institutional financial reports, export CSV/Excel sheets, and audit all immutable payment &amp; gateway transactions.
          </p>
        </div>
        <div className="flex gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setViewMode('reports')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              viewMode === 'reports' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Financial Reports (10)
          </button>
          <button
            type="button"
            onClick={() => setViewMode('transactions')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              viewMode === 'transactions' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Transaction &amp; Audit History
          </button>
        </div>
      </div>

      {viewMode === 'reports' ? (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                  Report Type
                </label>
                <select
                  value={reportKey}
                  onChange={(e) => setReportKey(e.target.value as ReportKey)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-semibold"
                >
                  {(Object.keys(REPORT_LABELS) as ReportKey[]).map((k) => (
                    <option key={k} value={k}>
                      {REPORT_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                  Academic Session
                </label>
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
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                  Class
                </label>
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
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              <select
                value={sectionFilter}
                onChange={(e) => setSectionFilter(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">All Sections</option>
                {sectionOptions.map((sec) => (
                  <option key={sec} value={sec}>
                    Sec {sec}
                  </option>
                ))}
              </select>
              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">All Payment Methods</option>
                {(Object.keys(METHOD_LABELS) as FeePaymentMethod[]).map((m) => (
                  <option key={m} value={m}>
                    {METHOD_LABELS[m]}
                  </option>
                ))}
              </select>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">All Fee Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-1 print:hidden">
              <button
                type="button"
                onClick={() => downloadCsvFile(`school-${reportKey}`, reportData.headers, reportData.rows)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={() => downloadExcelSpreadsheet(`school-${reportKey}`, reportData.headers, reportData.rows)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Export Excel</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Report</span>
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {reportData.rows.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">No records found for {REPORT_LABELS[reportKey]}.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                    <tr>
                      {reportData.headers.map((h) => (
                        <th key={h} className="px-4 py-3 font-semibold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {reportData.rows.map((row, idx) => (
                      <tr key={idx}>
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="px-4 py-2.5 text-xs text-slate-800 tabular-nums">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Payment & Refund History */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Immutable Payment &amp; Gateway Transactions</h3>
            </div>
            {payments.length === 0 && gatewayOrders.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-500">No fee or gateway transactions recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Payment Code / Receipt</th>
                      <th className="px-4 py-3 font-semibold">Student</th>
                      <th className="px-4 py-3 font-semibold">Date &amp; Mode</th>
                      <th className="px-4 py-3 font-semibold">Amount</th>
                      <th className="px-4 py-3 font-semibold">Received By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-2.5 font-mono text-xs text-[#162C4E]">
                          {p.paymentCode} · {p.receiptNumber}
                        </td>
                        <td className="px-4 py-2.5 text-xs">
                          <span className="font-semibold text-slate-900">{p.studentName}</span> ({p.studentId})
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-600 tabular-nums">
                          {p.paymentDate} · {METHOD_LABELS[p.paymentMethod]}
                          {p.transactionRef ? ` · ${p.transactionRef}` : ''}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                          {formatPaise(p.amountPaise)}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-500">{p.receivedByEmail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Gateway Orders & Verification Events */}
          {(gatewayOrders.length > 0 || gatewayEvents.length > 0) && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">
                  Online Gateway Orders ({gatewayOrders.length}) &amp; Verification Events ({gatewayEvents.length})
                </h3>
              </div>
              <div className="divide-y divide-slate-200 text-xs">
                {gatewayOrders.map((ord) => (
                  <div key={ord.id} className="px-5 py-2.5 flex justify-between gap-3">
                    <span>
                      <strong className="font-mono">{ord.providerOrderId}</strong> · {ord.studentName} ·{' '}
                      <span className="uppercase">{ord.status}</span>
                    </span>
                    <span className="font-mono tabular-nums">{formatPaise(ord.amountPaise)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Adjustments & Financial Audit Logs */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                Fee Adjustments ({adjustments.length}) &amp; Financial Audit Trail
              </h3>
            </div>
            {canViewAuditLogs ? (
              financialAuditLogs.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">No financial audit entries yet.</p>
              ) : (
                <div className="divide-y divide-slate-200 text-xs">
                  {financialAuditLogs.map((log) => (
                    <div key={log.id} className="px-5 py-3 flex flex-wrap justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold text-[#162C4E] mr-2">{log.action}</span>
                        <span className="text-slate-800">{log.summary}</span>
                      </div>
                      <span className="text-slate-500 tabular-nums">
                        {log.amountPaise > 0 ? `${formatPaise(log.amountPaise)} · ` : ''}
                        {log.actorEmail}
                      </span>
                    </div>
                  ))}
                </div>
              )
            ) : (
              <p className="p-6 text-xs text-slate-500">
                Detailed financial audit logs are restricted to School Administrators and Accountants.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// =========================================================================
// 11. PAYMENT & LATE FEE POLICY SETTINGS MODULE
// =========================================================================
export function PaymentSettingsModule({
  settings,
  canEdit,
  onReload,
}: {
  settings: PaymentSettings;
  canEdit: boolean;
  onReload: () => Promise<void>;
}) {
  const [form, setForm] = useState<PaymentSettings>(settings);
  const [lateFeeRupees, setLateFeeRupees] = useState(paiseToRupeesString(settings.defaultLateFeePerDayPaise));
  const [gatewayStatus, setGatewayStatus] = useState<GatewayStatusResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    setForm(settings);
    setLateFeeRupees(paiseToRupeesString(settings.defaultLateFeePerDayPaise));
  }, [settings]);

  useEffect(() => {
    void fetchGatewayStatusFromServer()
      .then(setGatewayStatus)
      .catch(() => setGatewayStatus(null));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await savePaymentSettings({
        ...form,
        schoolId: DEFAULT_SCHOOL_ID,
        defaultLateFeePerDayPaise: parseRupeesToPaise(lateFeeRupees),
      });
      await onReload();
      setSavedMsg('Payment gateway policy and late-fee defaults saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">Payment Gateway &amp; Fee Policy</h2>
        <p className="text-sm text-slate-600">
          Inspect backend payment gateway configuration and configure default installment and late-fee rules.
        </p>
      </div>

      {/* Live Server Gateway Check */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Settings className="w-4 h-4 text-[#162C4E]" />
            <span>Server Payment Gateway Status (Razorpay)</span>
          </p>
          {gatewayStatus?.gatewayConfigured ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              <span>Configured ({gatewayStatus.testMode ? 'Test Mode' : 'Live Mode'})</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
              <AlertTriangle className="w-4 h-4" />
              <span>Not Configured (Offline &amp; Counter Modes Active)</span>
            </span>
          )}
        </div>
        <p className="text-xs text-slate-600">
          {gatewayStatus?.gatewayConfigured
            ? `Razorpay Key ID (${gatewayStatus.keyId}) is active. Webhook verification secret is ${
                gatewayStatus.webhookConfigured ? 'configured' : 'not set'
              }.`
            : 'Online checkout requires server environment variables RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and optional RAZORPAY_WEBHOOK_SECRET. Secret keys are never stored in browser code or Firestore.'}
        </p>
      </div>

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        {savedMsg && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-xs text-emerald-900">
            {savedMsg}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Configured Gateway Provider</label>
            <select
              disabled={!canEdit}
              value={form.gatewayProvider}
              onChange={(e) => setForm({ ...form, gatewayProvider: e.target.value as 'none' | 'razorpay' })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="none">Offline / Counter Collection Only</option>
              <option value="razorpay">Razorpay (Test / Live)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Default Late Fee / Day (INR)</label>
            <input
              type="number"
              disabled={!canEdit}
              min={0}
              step="0.01"
              value={lateFeeRupees}
              onChange={(e) => setLateFeeRupees(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Default Grace Days</label>
            <input
              type="number"
              disabled={!canEdit}
              min={0}
              max={90}
              value={form.defaultGraceDays}
              onChange={(e) => setForm({ ...form, defaultGraceDays: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Currency Code</label>
            <input
              type="text"
              disabled={!canEdit}
              value={form.currencyCode}
              onChange={(e) => setForm({ ...form, currencyCode: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-2 text-xs text-slate-800">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={form.allowPartialPayments}
              onChange={(e) => setForm({ ...form, allowPartialPayments: e.target.checked })}
            />
            <span>Allow partial payments against fee installments</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={form.testMode}
              onChange={(e) => setForm({ ...form, testMode: e.target.checked })}
            />
            <span>Sandbox / Test Mode flag</span>
          </label>
        </div>

        {canEdit && (
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-50"
          >
            {saving ? 'Saving Settings...' : 'Save Payment Policy'}
          </button>
        )}
      </form>
    </div>
  );
}
