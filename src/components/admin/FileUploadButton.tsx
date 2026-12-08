import React, { useRef, useState } from 'react';
import { Upload, AlertCircle } from 'lucide-react';
import { uploadMediaAsset } from '../../services/cmsService';

interface FileUploadButtonProps {
  accept: string;
  label: string;
  onUploaded: (url: string, fileName: string) => void;
  multiple?: boolean;
}

export function FileUploadButton({
  accept,
  label,
  onUploaded,
  multiple = false,
}: FileUploadButtonProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        if (file.size > 10 * 1024 * 1024) {
          throw new Error(`"${file.name}" exceeds the 10 MB upload limit.`);
        }
        const uploaded = await uploadMediaAsset(file);
        onUploaded(uploaded.url, uploaded.fileName);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-1.5">
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(e) => void handleFiles(e.target.files)}
      />
      <button
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-300 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
      >
        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{uploading ? 'Uploading...' : label}</span>
      </button>
      {error && (
        <div className="flex items-start gap-1.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md p-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
