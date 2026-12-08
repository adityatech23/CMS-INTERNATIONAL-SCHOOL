import React, { useEffect, useState } from 'react';
import { Download, Printer, X } from 'lucide-react';
import { FeePaymentMethod, FeeReceipt, SchoolSettings } from '../../types/cms';
import { formatPaise } from '../../lib/moneyUtils';
import { fetchPortalFileBlobUrl } from '../../services/phase4Service';

const RECEIPT_METHOD_LABELS: Record<FeePaymentMethod, string> = {
  cash: 'Cash',
  upi: 'UPI',
  bank_transfer: 'Bank Transfer / NEFT',
  cheque: 'Cheque / DD',
  card: 'POS Card',
  online_gateway: 'Online Gateway',
  other: 'Other',
};

export function SecurePortalImage({
  src,
  alt,
  fallbackText,
  className = 'w-12 h-12 rounded-lg object-cover border border-slate-200',
}: {
  src?: string;
  alt: string;
  fallbackText?: string;
  className?: string;
}) {
  const [resolvedUrl, setResolvedUrl] = useState<string>('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let createdObjectUrl = '';
    setFailed(false);

    if (!src) {
      setResolvedUrl('');
      return () => undefined;
    }

    if (src.startsWith('/api/portal-files/') || src.startsWith('/api/private-files/')) {
      setResolvedUrl('');
      void fetchPortalFileBlobUrl(src)
        .then((blobUrl) => {
          if (!active) {
            URL.revokeObjectURL(blobUrl);
            return;
          }
          createdObjectUrl = blobUrl;
          setResolvedUrl(blobUrl);
        })
        .catch(() => {
          if (active) setFailed(true);
        });
    } else {
      setResolvedUrl(src);
    }

    return () => {
      active = false;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [src]);

  if (!src || failed || !resolvedUrl) {
    const initials = (fallbackText || alt || 'U')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('');
    return (
      <div
        className={`${className} bg-[#162C4E] text-white font-display font-semibold flex items-center justify-center shrink-0 select-none`}
        aria-label={alt}
      >
        {initials || 'U'}
      </div>
    );
  }

  return <img src={resolvedUrl} alt={alt} className={className} onError={() => setFailed(true)} />;
}

export function SecureAttachmentButton({
  secureUrl,
  fileName,
  label,
  className = 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0',
}: {
  secureUrl: string;
  fileName: string;
  label?: string;
  className?: string;
}) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDownload = async () => {
    setDownloading(true);
    setError(null);
    try {
      let url = secureUrl;
      let revoke = false;
      if (secureUrl.startsWith('/api/portal-files/') || secureUrl.startsWith('/api/private-files/')) {
        url = await fetchPortalFileBlobUrl(secureUrl);
        revoke = true;
      }
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName || 'document';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      if (revoke) {
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={downloading}
        onClick={() => void handleDownload()}
        className={className}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{downloading ? 'Loading...' : label || fileName || 'Download'}</span>
      </button>
      {error && <span className="text-[11px] text-red-700">{error}</span>}
    </div>
  );
}

export function OfficialReceiptModal({
  receipt,
  schoolSettings,
  onClose,
}: {
  receipt: FeeReceipt;
  schoolSettings: SchoolSettings;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl max-w-xl w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between print:hidden">
          <h3 className="font-display text-lg font-semibold text-slate-900">
            Official School Fee Receipt
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#162C4E] text-white rounded-lg whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 hover:bg-slate-100 rounded-lg"
              aria-label="Close receipt preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="border-2 border-slate-900 rounded-lg p-5 space-y-4">
          <div className="border-b border-slate-300 pb-3 flex items-start justify-between gap-4">
            <div>
              <h4 className="font-display text-xl font-semibold text-slate-900">
                {schoolSettings.schoolName}
              </h4>
              <p className="text-xs text-slate-600">{schoolSettings.address}</p>
              <p className="text-xs text-slate-500">
                {schoolSettings.phone} · {schoolSettings.email}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[11px] uppercase tracking-wider text-slate-500">Fee Receipt</p>
              <p className="font-mono text-sm font-semibold text-[#162C4E]">
                {receipt.receiptNumber}
              </p>
              <p className="text-xs text-slate-600 tabular-nums">Date: {receipt.paymentDate}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <p>
              Student Name: <strong>{receipt.studentName}</strong>
            </p>
            <p>
              Student ID: <strong className="font-mono">{receipt.studentId}</strong>
            </p>
            <p>
              Class &amp; Section:{' '}
              <strong>
                {receipt.className} - Sec {receipt.sectionName}
              </strong>
            </p>
            <p>
              Academic Session: <strong>{receipt.academicSession}</strong>
            </p>
            <p>
              Payment Mode:{' '}
              <strong>{RECEIPT_METHOD_LABELS[receipt.paymentMethod] || receipt.paymentMethod}</strong>
            </p>
            <p>
              Reference No:{' '}
              <strong className="font-mono">{receipt.transactionRef || receipt.paymentCode}</strong>
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded p-3 text-xs space-y-2">
            <div className="flex justify-between font-semibold text-slate-800">
              <span>Fee Particulars</span>
              <span>Amount Paid</span>
            </div>
            <div className="flex justify-between text-slate-700 gap-4">
              <span>{receipt.feeCategorySummary}</span>
              <span className="font-mono font-semibold tabular-nums shrink-0">
                {formatPaise(receipt.amountPaise)}
              </span>
            </div>
            <div className="border-t border-slate-200 pt-2 flex justify-between text-slate-700">
              <span>Remaining Ledger Balance After Receipt</span>
              <span className="font-mono font-semibold tabular-nums">
                {formatPaise(receipt.remainingBalancePaise)}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2">
            <span>Recorded By: {receipt.receivedByEmail}</span>
            <span>Computer-generated receipt · {schoolSettings.schoolName}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
