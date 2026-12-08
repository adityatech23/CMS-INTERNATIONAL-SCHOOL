import React, { useState } from 'react';
import { FileText, Save, Search, Trash2 } from 'lucide-react';
import {
  AuditLog,
  ContactEnquiry,
  MediaFile,
  OperatorTaskPermission,
  SchoolClass,
  SchoolSettings,
  SeoMetadata,
  StaffInvite,
  StaffRoleType,
} from '../../types/cms';
import { BOOTSTRAP_SUPER_ADMIN_EMAIL, DEFAULT_SCHOOL_ID } from '../../lib/firebase';
import { DEFAULT_SCHOOL_CLASSES } from '../../data/defaultSchoolSeed';
import {
  adminDeleteDoc,
  adminListStaffInvites,
  adminSaveDoc,
  adminSaveStaffInvite,
  adminUpdateEnquiryStatus,
  deleteUploadedAssetFile,
  slugify,
} from '../../services/cmsService';
import { syncStaffRegistryToServer } from '../../services/phase2Service';
import { sanitizeExternalUrl } from '../../lib/urlSafety';
import { FileUploadButton } from './FileUploadButton';
import { SafeImage } from '../common/SafeImage';

export function ContactEnquiriesModule({
  enquiries,
  onReload,
}: {
  enquiries: ContactEnquiry[];
  onReload: () => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selected, setSelected] = useState<ContactEnquiry | null>(null);
  const [notes, setNotes] = useState('');
  const [statusVal, setStatusVal] = useState<ContactEnquiry['status']>('new');

  const filtered = enquiries.filter((item) => {
    const matchStatus = statusFilter === 'all' || item.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      item.name.toLowerCase().includes(q) ||
      item.subject.toLowerCase().includes(q) ||
      item.referenceCode.toLowerCase().includes(q) ||
      item.email.toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    await adminUpdateEnquiryStatus(
      'contactEnquiries',
      selected.id,
      statusVal,
      notes,
      `Updated contact enquiry ${selected.referenceCode} to ${statusVal}`,
    );
    setSelected(null);
    await onReload();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">Contact Enquiries</h2>
        <p className="text-sm text-slate-600">
          Manage incoming general messages, track resolution status, and record internal staff notes.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row justify-between gap-3">
        <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-lg">
          {['all', 'new', 'contacted', 'resolved', 'archived'].map((st) => (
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
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search sender or subject..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          {filtered.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No contact enquiries found.</p>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelected(item);
                  setNotes(item.internalNotes || '');
                  setStatusVal(item.status);
                }}
                className="w-full text-left p-4 hover:bg-slate-50 flex items-center justify-between gap-4"
              >
                <div>
                  <p className="text-xs font-mono text-slate-500 tabular-nums">{item.referenceCode}</p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">{item.subject}</p>
                  <p className="text-xs text-slate-600">
                    {item.name} · {item.email} · {item.phone}
                  </p>
                </div>
                <span className="text-xs font-semibold capitalize text-[#162C4E]">{item.status}</span>
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-5">
          {selected ? (
            <form onSubmit={handleUpdate} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-[#9A6B2F]">
                  {selected.referenceCode}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await adminDeleteDoc('contactEnquiries', selected.id, `Deleted contact enquiry ${selected.referenceCode}`);
                    setSelected(null);
                    await onReload();
                  }}
                  className="text-xs text-red-600 hover:underline"
                >
                  Delete
                </button>
              </div>
              <h3 className="font-display text-lg font-semibold text-slate-900">{selected.subject}</h3>
              <p className="text-xs text-slate-600">
                From: {selected.name} ({selected.email}, {selected.phone})
              </p>
              <p className="text-sm text-slate-700 bg-slate-50 p-3 rounded-lg">{selected.message}</p>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                <select
                  value={statusVal}
                  onChange={(e) => setStatusVal(e.target.value as ContactEnquiry['status'])}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  <option value="new">New</option>
                  <option value="contacted">Contacted</option>
                  <option value="resolved">Resolved</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Internal Notes</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <button type="submit" className="w-full py-2.5 text-xs font-semibold bg-[#162C4E] text-white rounded-lg">
                Save Status
              </button>
            </form>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              Select a contact message to review and update status.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function MediaLibraryModule({
  mediaFiles,
  referencedUrls,
  canDelete,
  onReload,
}: {
  mediaFiles: MediaFile[];
  referencedUrls: Set<string>;
  canDelete: boolean;
  onReload: () => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'image' | 'pdf'>('all');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const filtered = mediaFiles.filter((f) => {
    const matchType = typeFilter === 'all' || f.fileType === typeFilter;
    const matchSearch =
      !search.trim() || f.fileName.toLowerCase().includes(search.trim().toLowerCase());
    return matchType && matchSearch;
  });

  const handleDelete = async (file: MediaFile, force = false) => {
    const isReferenced = referencedUrls.has(file.url);
    if (isReferenced && !force) {
      setDeleteConfirmId(file.id);
      return;
    }
    await deleteUploadedAssetFile(file.url);
    await adminDeleteDoc('mediaFiles', file.id, `Deleted media asset "${file.fileName}"`);
    setDeleteConfirmId(null);
    await onReload();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">Media Library</h2>
          <p className="text-sm text-slate-600">
            Centralized repository for validated images (JPG/PNG/WebP) and PDF documents.
          </p>
        </div>
        <FileUploadButton
          accept="image/jpeg,image/png,image/webp,application/pdf"
          label="Upload Images or PDFs"
          multiple
          onUploaded={() => void onReload()}
        />
      </div>

      <div className="flex flex-col sm:flex-row justify-between gap-3">
        <div className="flex gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
          {(['all', 'image', 'pdf'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md uppercase ${
                typeFilter === t ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search file names..."
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg w-full sm:w-64"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          No uploaded files in the media library yet. Upload an image or PDF above.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((file) => {
            const inUse = referencedUrls.has(file.url);
            return (
              <div key={file.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
                <div className="h-40 bg-slate-100 flex items-center justify-center overflow-hidden">
                  {file.fileType === 'image' ? (
                    <SafeImage src={file.url} alt={file.fileName} />
                  ) : (
                    <a
                      href={sanitizeExternalUrl(file.url) || '#'}
                      target="_blank"
                      rel="noreferrer"
                      className="flex flex-col items-center gap-2 text-slate-600 hover:text-slate-900"
                    >
                      <FileText className="w-10 h-10" />
                      <span className="text-xs font-semibold">Open PDF Preview</span>
                    </a>
                  )}
                </div>
                <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                  <div>
                    <input
                      type="text"
                      defaultValue={file.fileName}
                      onBlur={async (e) => {
                        const nextName = e.target.value.trim();
                        if (nextName && nextName !== file.fileName) {
                          await adminSaveDoc('mediaFiles', file.id, { ...file, fileName: nextName }, `Renamed media file to "${nextName}"`, false);
                          await onReload();
                        }
                      }}
                      className="w-full text-sm font-semibold text-slate-900 border-b border-transparent focus:border-slate-300 focus:outline-none"
                    />
                    <p className="text-xs font-mono text-slate-500 mt-1 tabular-nums">
                      {(file.sizeBytes / 1024).toFixed(1)} KB · {file.fileType.toUpperCase()}
                      {inUse ? ' · Referenced in CMS' : ''}
                    </p>
                    <p className="text-[11px] font-mono text-slate-400 truncate mt-1">{file.url}</p>
                  </div>

                  {canDelete && (
                    <div className="pt-2 border-t border-slate-100">
                      {deleteConfirmId === file.id ? (
                        <div className="bg-amber-50 border border-amber-200 rounded p-2 space-y-1.5">
                          <p className="text-[11px] text-amber-900">
                            This file is referenced by published content. Delete anyway?
                          </p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => void handleDelete(file, true)}
                              className="px-2 py-1 text-[11px] font-semibold bg-red-600 text-white rounded"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(null)}
                              className="px-2 py-1 text-[11px] border border-slate-300 rounded"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleDelete(file, false)}
                          className="text-xs text-red-600 hover:underline inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete File</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function SeoSettingsModule({
  seoList,
  onReload,
}: {
  seoList: SeoMetadata[];
  onReload: () => Promise<void>;
}) {
  const [pageKey, setPageKey] = useState('home');
  const [slug, setSlug] = useState('/');
  const [seoTitle, setSeoTitle] = useState('');
  const [metaDescription, setMetaDescription] = useState('');
  const [canonicalUrl, setCanonicalUrl] = useState('');
  const [ogImage, setOgImage] = useState('');
  const [ogDescription, setOgDescription] = useState('');
  const [noIndex, setNoIndex] = useState(false);

  const loadEntry = (entry: SeoMetadata) => {
    setPageKey(entry.pageKey);
    setSlug(entry.slug);
    setSeoTitle(entry.seoTitle);
    setMetaDescription(entry.metaDescription);
    setCanonicalUrl(entry.canonicalUrl || '');
    setOgImage(entry.ogImage || '');
    setOgDescription(entry.ogDescription || '');
    setNoIndex(entry.noIndex);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = `seo-${slugify(pageKey) || 'home'}`;
    await adminSaveDoc(
      'seoMetadata',
      id,
      {
        schoolId: DEFAULT_SCHOOL_ID,
        pageKey: pageKey.trim(),
        slug: slug.trim(),
        seoTitle: seoTitle.trim(),
        metaDescription: metaDescription.trim(),
        canonicalUrl: canonicalUrl.trim(),
        ogImage: ogImage.trim(),
        ogDescription: ogDescription.trim(),
        noIndex,
      },
      `Updated SEO settings for "${pageKey}"`,
      false,
    );
    await onReload();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">SEO Settings</h2>
          <p className="text-sm text-slate-600">
            Configure per-page metadata, OpenGraph tags, canonical URLs, and XML sitemap / robots.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs font-mono">
          <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="text-[#162C4E] underline">
            /sitemap.xml
          </a>
          <a href="/robots.txt" target="_blank" rel="noreferrer" className="text-[#162C4E] underline">
            /robots.txt
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 px-2">
            Configured Pages
          </p>
          {seoList.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => loadEntry(item)}
              className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50"
            >
              <p className="text-sm font-semibold text-slate-900">{item.pageKey}</p>
              <p className="text-xs text-slate-500 truncate">{item.seoTitle}</p>
            </button>
          ))}
        </div>

        <form onSubmit={handleSave} className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Page Key (e.g. home, admissions, about)"
              value={pageKey}
              onChange={(e) => setPageKey(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              placeholder="Page Path / Slug (e.g. /admissions)"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <input
            type="text"
            required
            placeholder="SEO Title"
            value={seoTitle}
            onChange={(e) => setSeoTitle(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <textarea
            rows={2}
            placeholder="Meta Description"
            value={metaDescription}
            onChange={(e) => setMetaDescription(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <input
            type="text"
            placeholder="Canonical URL (optional)"
            value={canonicalUrl}
            onChange={(e) => setCanonicalUrl(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <input
            type="text"
            placeholder="Social Sharing Description"
            value={ogDescription}
            onChange={(e) => setOgDescription(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <FileUploadButton
              accept="image/jpeg,image/png,image/webp"
              label="Upload OpenGraph Image"
              onUploaded={(url) => setOgImage(url)}
            />
            <label className="text-xs flex items-center gap-2">
              <input
                type="checkbox"
                checked={noIndex}
                onChange={(e) => setNoIndex(e.target.checked)}
              />
              <span>Set noindex (hide from search engines)</span>
            </label>
          </div>
          <button type="submit" className="px-5 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg">
            Save SEO Metadata
          </button>
        </form>
      </div>
    </div>
  );
}

export function WebsiteSettingsModule({
  settings,
  onReload,
}: {
  settings: SchoolSettings;
  onReload: () => Promise<void>;
}) {
  const [form, setForm] = useState<SchoolSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    await adminSaveDoc(
      'schoolSettings',
      DEFAULT_SCHOOL_ID,
      form as unknown as Record<string, unknown>,
      'Updated school website identity, contact, branding, and settings',
    );
    await onReload();
    setSaving(false);
    setSavedMsg('Website settings saved and applied across the public site.');
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">Website Settings</h2>
          <p className="text-sm text-slate-600">
            Configure school identity, contact numbers, board affiliation, branding colors, and maintenance mode.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Save All Settings'}</span>
        </button>
      </div>

      {savedMsg && <p className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3">{savedMsg}</p>}

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h3 className="font-semibold text-slate-900">School Identity &amp; Board</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">School Name</label>
            <input
              type="text"
              required
              value={form.schoolName}
              onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Short Nav Name</label>
            <input
              type="text"
              value={form.shortName}
              onChange={(e) => setForm({ ...form, shortName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Education Board</label>
            <input
              type="text"
              required
              value={form.board}
              onChange={(e) => setForm({ ...form, board: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Affiliation Code</label>
            <input
              type="text"
              value={form.affiliationCode}
              onChange={(e) => setForm({ ...form, affiliationCode: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Establishment Year</label>
            <input
              type="number"
              value={form.establishedYear}
              onChange={(e) => setForm({ ...form, establishedYear: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Active Academic Year</label>
            <input
              type="text"
              value={form.currentAcademicYear}
              onChange={(e) => setForm({ ...form, currentAcademicYear: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>
        <FileUploadButton
          accept="image/jpeg,image/png,image/webp"
          label="Upload School Logo"
          onUploaded={(url) => setForm({ ...form, logoUrl: url })}
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h3 className="font-semibold text-slate-900">Contact Information &amp; Maps</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
            <input
              type="text"
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Official Email</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp Number</label>
            <input
              type="text"
              value={form.whatsappNumber}
              onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Office Hours</label>
            <input
              type="text"
              value={form.officeHours}
              onChange={(e) => setForm({ ...form, officeHours: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Campus Address</label>
          <input
            type="text"
            required
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Map Embed URL</label>
          <input
            type="text"
            value={form.googleMapsUrl}
            onChange={(e) => setForm({ ...form, googleMapsUrl: e.target.value })}
            className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h3 className="font-semibold text-slate-900">Configuration, Branding &amp; Maintenance</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Admission Ribbon Text</label>
            <input
              type="text"
              value={form.admissionAnnouncement}
              onChange={(e) => setForm({ ...form, admissionAnnouncement: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Primary Color (Hex)</label>
            <input
              type="text"
              value={form.primaryColor}
              onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Primary Header CTA Text</label>
            <input
              type="text"
              value={form.primaryCtaText}
              onChange={(e) => setForm({ ...form, primaryCtaText: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Copyright Footer Text</label>
            <input
              type="text"
              value={form.copyrightText}
              onChange={(e) => setForm({ ...form, copyrightText: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>
        <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800 pt-2">
          <input
            type="checkbox"
            checked={form.maintenanceMode}
            onChange={(e) => setForm({ ...form, maintenanceMode: e.target.checked })}
          />
          <span>Enable Public Website Maintenance Mode</span>
        </label>
      </div>
    </form>
  );
}

const ROLE_PERMISSIONS_MAP: Record<StaffRoleType, string[]> = {
  super_admin: ['all'],
  school_admin: ['content', 'enquiries', 'admissions', 'students', 'attendance', 'fees', 'media', 'settings'],
  accountant: ['fees_all', 'students_read', 'parents_read', 'financial_reports'],
  attendance_officer: ['attendance_all', 'students_read', 'parents_read', 'attendance_reports'],
  admission_officer: ['admissions', 'enquiries', 'applications', 'students_read', 'convert_student'],
  teacher: ['students_assigned_classes', 'attendance_assigned_classes', 'classes_read'],
  data_entry_operator: ['students_manage', 'parents_manage', 'optional_attendance_fees'],
  content_editor: ['pages', 'news', 'events', 'notices', 'gallery', 'media'],
};

const ROLE_LABELS: Record<StaffRoleType, string> = {
  super_admin: 'Super Admin',
  school_admin: 'School Admin',
  accountant: 'Accountant (Fees & Finance)',
  attendance_officer: 'Attendance Officer',
  admission_officer: 'Admission Officer',
  teacher: 'Teacher (Class-Scoped)',
  data_entry_operator: 'Data Entry Operator',
  content_editor: 'Content Editor',
};

export function UserManagementModule({
  staffInvites,
  schoolClasses = DEFAULT_SCHOOL_CLASSES,
  onReload,
}: {
  staffInvites: StaffInvite[];
  schoolClasses?: SchoolClass[];
  onReload: () => Promise<void>;
}) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<StaffRoleType>('content_editor');
  const [assignedClasses, setAssignedClasses] = useState<string[]>([]);
  const [taskPermissions, setTaskPermissions] = useState<OperatorTaskPermission[]>([]);
  const [saving, setSaving] = useState(false);

  const toggleAssignedClass = (className: string) => {
    setAssignedClasses((prev) =>
      prev.includes(className) ? prev.filter((c) => c !== className) : [...prev, className],
    );
  };

  const toggleTaskPermission = (task: OperatorTaskPermission) => {
    setTaskPermissions((prev) =>
      prev.includes(task) ? prev.filter((t) => t !== task) : [...prev, task],
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !name.trim()) return;
    setSaving(true);
    try {
      await adminSaveStaffInvite({
        email: email.trim().toLowerCase(),
        name: name.trim(),
        schoolId: DEFAULT_SCHOOL_ID,
        role,
        permissions: ROLE_PERMISSIONS_MAP[role],
        assignedClasses: role === 'teacher' ? assignedClasses : [],
        taskPermissions: role === 'data_entry_operator' ? taskPermissions : [],
        active: true,
      });
      const latest = await adminListStaffInvites();
      await syncStaffRegistryToServer(latest);
      setEmail('');
      setName('');
      setRole('content_editor');
      setAssignedClasses([]);
      setTaskPermissions([]);
      await onReload();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">
          Administrator &amp; Role Management
        </h2>
        <p className="text-sm text-slate-600">
          Assign granular Phase 1–3 RBAC roles enforced by Firestore security rules, protected file APIs, and financial endpoints.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Primary Bootstrap Super Admin
        </p>
        <p className="text-sm font-semibold text-slate-900 mt-1">{BOOTSTRAP_SUPER_ADMIN_EMAIL}</p>
      </div>

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h3 className="font-semibold text-slate-900 text-sm">Grant or Update Staff Access</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="email"
            required
            placeholder="Google Account Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <input
            type="text"
            required
            placeholder="Staff Full Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as StaffRoleType)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            {(Object.keys(ROLE_LABELS) as StaffRoleType[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </div>

        {role === 'teacher' && (
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-700">
                Assign Permitted Classes for Teacher Attendance &amp; Roster ({assignedClasses.length} selected)
              </p>
              <div className="flex gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setAssignedClasses(schoolClasses.map((c) => c.className))}
                  className="text-[#162C4E] hover:underline"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setAssignedClasses([])}
                  className="text-slate-500 hover:underline"
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
              {schoolClasses.map((c) => (
                <label
                  key={c.id}
                  className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={assignedClasses.includes(c.className)}
                    onChange={() => toggleAssignedClass(c.className)}
                  />
                  <span>{c.className}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {role === 'data_entry_operator' && (
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
            <p className="text-xs font-semibold text-slate-700">
              Explicit Phase 3 Task Permissions for Data Entry Operator
            </p>
            <div className="flex flex-wrap gap-6 text-xs text-slate-700">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={taskPermissions.includes('attendance')}
                  onChange={() => toggleTaskPermission('attendance')}
                />
                <span>Daily Attendance Marking &amp; Reporting</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={taskPermissions.includes('fees')}
                  onChange={() => toggleTaskPermission('fees')}
                />
                <span>Fee Assignment, Collection Counter &amp; Receipts</span>
              </label>
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-50"
        >
          {saving ? 'Saving Role...' : 'Assign / Update Role'}
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        {staffInvites.map((staff) => (
          <div key={staff.email} className="p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">{staff.name}</p>
              <p className="text-xs text-slate-500">
                {staff.email} ·{' '}
                <span className="font-mono text-[#162C4E]">
                  {ROLE_LABELS[staff.role] || staff.role}
                </span>{' '}
                · {staff.active ? 'Active' : 'Suspended'}
              </p>
              {staff.role === 'teacher' && (
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Assigned Classes:{' '}
                  {staff.assignedClasses && staff.assignedClasses.length > 0
                    ? staff.assignedClasses.join(', ')
                    : 'None assigned'}
                </p>
              )}
              {staff.role === 'data_entry_operator' && (
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Phase 3 Tasks:{' '}
                  {staff.taskPermissions && staff.taskPermissions.length > 0
                    ? staff.taskPermissions.join(', ')
                    : 'Student/Parent Entry Only'}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEmail(staff.email);
                  setName(staff.name);
                  setRole(staff.role);
                  setAssignedClasses(staff.assignedClasses || []);
                  setTaskPermissions(staff.taskPermissions || []);
                }}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={async () => {
                  await adminSaveStaffInvite({ ...staff, active: !staff.active });
                  const latest = await adminListStaffInvites();
                  await syncStaffRegistryToServer(latest);
                  await onReload();
                }}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                {staff.active ? 'Suspend' : 'Activate'}
              </button>
              {staff.email !== BOOTSTRAP_SUPER_ADMIN_EMAIL && (
                <button
                  type="button"
                  onClick={async () => {
                    await adminDeleteDoc(
                      'staffInvites',
                      staff.email,
                      `Revoked staff access for ${staff.email}`,
                    );
                    const latest = await adminListStaffInvites();
                    await syncStaffRegistryToServer(latest);
                    await onReload();
                  }}
                  className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AuditLogsModule({ logs }: { logs: AuditLog[] }) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">Audit Logs</h2>
        <p className="text-sm text-slate-600">
          Immutable administrative action trail across CMS content, settings, enquiries, and role assignments.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {logs.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No audit entries recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-5 py-3 font-semibold">Action</th>
                  <th className="px-5 py-3 font-semibold">Module</th>
                  <th className="px-5 py-3 font-semibold">Summary</th>
                  <th className="px-5 py-3 font-semibold">Administrator</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-5 py-3 font-mono text-xs text-[#162C4E] font-semibold">
                      {log.action}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600">{log.entityType}</td>
                    <td className="px-5 py-3 text-sm text-slate-900">{log.summary}</td>
                    <td className="px-5 py-3 text-xs text-slate-500">{log.actorEmail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
