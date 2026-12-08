import React, { useEffect, useState } from 'react';
import { Download, Eye, FileText, X } from 'lucide-react';
import { fetchProtectedDocumentBlob } from '../../services/phase2Service';

export function ProtectedDocumentButton({
  secureUrl,
  fileName,
  mimeType,
  label,
}: {
  secureUrl: string;
  fileName: string;
  mimeType: string;
  label?: string;
}) {
  const [loading, setLoading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleOpenPreview = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const blob = await fetchProtectedDocumentBlob(secureUrl, false);
      const url = URL.createObjectURL(blob);
      setPreviewUrl(url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to preview document.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const blob = await fetchProtectedDocumentBlob(secureUrl, true);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName || 'document';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setLoading(false);
    }
  };

  const closeModal = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
  };

  return (
    <>
      <div className="inline-flex items-center gap-1.5">
        <button
          type="button"
          disabled={loading}
          onClick={() => void handleOpenPreview()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>{loading ? 'Loading...' : label || 'View'}</span>
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={() => void handleDownload()}
          className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-50"
          title={`Download ${fileName}`}
        >
          <Download className="w-3.5 h-3.5" />
        </button>
      </div>
      {errorMsg && <p className="text-[11px] text-red-600 mt-1">{errorMsg}</p>}

      {previewUrl && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-[#162C4E] shrink-0" />
                <span className="text-sm font-semibold text-slate-900 truncate">{fileName}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleDownload()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={closeModal}
                  className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-100 overflow-auto p-4 flex items-center justify-center min-h-[420px]">
              {mimeType === 'application/pdf' ? (
                <iframe
                  src={previewUrl}
                  title={fileName}
                  className="w-full h-[70vh] bg-white rounded border border-slate-200"
                />
              ) : (
                <img
                  src={previewUrl}
                  alt={fileName}
                  className="max-h-[72vh] max-w-full object-contain rounded shadow"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function ProtectedAvatar({
  secureUrl,
  name,
  canLoadProtected,
}: {
  secureUrl?: string;
  name: string;
  canLoadProtected: boolean;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let localUrl: string | null = null;
    if (canLoadProtected && secureUrl && /^\/api\/private-files\/[a-zA-Z0-9._-]+$/.test(secureUrl)) {
      fetchProtectedDocumentBlob(secureUrl, false)
        .then((blob) => {
          if (!active) return;
          localUrl = URL.createObjectURL(blob);
          setBlobUrl(localUrl);
        })
        .catch(() => {
          if (active) setBlobUrl(null);
        });
    } else {
      setBlobUrl(null);
    }
    return () => {
      active = false;
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [secureUrl, canLoadProtected]);

  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  if (blobUrl) {
    return (
      <img
        src={blobUrl}
        alt={name}
        className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
      />
    );
  }

  return (
    <div className="w-12 h-12 rounded-lg bg-[#162C4E] text-white font-display font-semibold text-sm flex items-center justify-center shrink-0">
      {initials || 'ST'}
    </div>
  );
}
