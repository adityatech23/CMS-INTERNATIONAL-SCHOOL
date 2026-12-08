import React, { useState } from 'react';
import { FileText, Plus, Save, Search, Trash2 } from 'lucide-react';
import {
  AcademicClass,
  AcademicProgram,
  AdmissionEnquiry,
  Facility,
  GalleryCategory,
  GalleryItem,
  NewsArticle,
  Notice,
  PublicDocument,
  SchoolEvent,
} from '../../types/cms';
import { DEFAULT_SCHOOL_ID } from '../../lib/firebase';
import {
  adminDeleteDoc,
  adminSaveDoc,
  adminUpdateEnquiryStatus,
  makeSafeId,
  slugify,
} from '../../services/cmsService';
import { FileUploadButton } from './FileUploadButton';
import { SafeImage } from '../common/SafeImage';
import { sanitizeExternalUrl } from '../../lib/urlSafety';

export function AcademicsModule({
  programs,
  classes,
  onReload,
}: {
  programs: AcademicProgram[];
  classes: AcademicClass[];
  onReload: () => Promise<void>;
}) {
  const [className, setClassName] = useState('');
  const [programName, setProgramName] = useState(programs[0]?.name || 'Primary');
  const [subjectsText, setSubjectsText] = useState('');
  const [curriculumSummary, setCurriculumSummary] = useState('');
  const [examinationInfo, setExaminationInfo] = useState('');

  const handleToggleProgram = async (prog: AcademicProgram) => {
    await adminSaveDoc(
      'academicPrograms',
      prog.id,
      { ...prog, offered: !prog.offered },
      `${prog.offered ? 'Disabled' : 'Enabled'} academic program "${prog.name}"`,
      false,
    );
    await onReload();
  };

  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!className.trim()) return;
    const id = makeSafeId('cls');
    await adminSaveDoc(
      'academicClasses',
      id,
      {
        schoolId: DEFAULT_SCHOOL_ID,
        programName,
        className: className.trim(),
        subjects: subjectsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        curriculumSummary: curriculumSummary.trim(),
        examinationInfo: examinationInfo.trim(),
        sections: ['A', 'B'],
        status: 'published',
        displayOrder: classes.length + 1,
      },
      `Added class "${className}" under ${programName}`,
      false,
    );
    setClassName('');
    setSubjectsText('');
    setCurriculumSummary('');
    setExaminationInfo('');
    await onReload();
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">Academics &amp; Curriculum</h2>
        <p className="text-sm text-slate-600">
          Enable or disable offered school divisions and manage classes, subjects, and assessment notes.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h3 className="font-semibold text-slate-900">Divisions Offered by School</h3>
        <div className="divide-y divide-slate-200">
          {programs.map((prog) => (
            <div key={prog.id} className="py-3 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {prog.name} <span className="text-xs font-normal text-slate-500">({prog.gradeRange})</span>
                </p>
                <p className="text-xs text-slate-600">{prog.description}</p>
              </div>
              <button
                type="button"
                onClick={() => void handleToggleProgram(prog)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border shrink-0 ${
                  prog.offered
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border-slate-300'
                }`}
              >
                {prog.offered ? 'Offered' : 'Hidden'}
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <h3 className="font-semibold text-slate-900">Classes &amp; Subjects ({classes.length})</h3>
        <div className="space-y-3">
          {classes.map((cls) => (
            <div key={cls.id} className="p-4 border border-slate-200 rounded-lg flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-[#9A6B2F] font-semibold">
                  {cls.programName} · <span className="capitalize">{cls.status}</span>
                </p>
                <p className="text-sm font-semibold text-slate-900">{cls.className}</p>
                <p className="text-xs text-slate-600 mt-1">Subjects: {cls.subjects.join(', ')}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    const nextStatus = cls.status === 'published' ? 'archived' : 'published';
                    await adminSaveDoc(
                      'academicClasses',
                      cls.id,
                      { ...cls, status: nextStatus },
                      `Set class "${cls.className}" to ${nextStatus}`,
                      false,
                    );
                    await onReload();
                  }}
                  className="px-2.5 py-1 text-xs border border-slate-300 rounded-md hover:bg-slate-50"
                >
                  {cls.status === 'published' ? 'Archive' : 'Publish'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await adminDeleteDoc('academicClasses', cls.id, `Deleted class "${cls.className}"`);
                    await onReload();
                  }}
                  className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddClass} className="pt-4 border-t border-slate-200 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Add New Class</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={programName}
              onChange={(e) => setProgramName(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            >
              {programs.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Class Title (e.g. Grade VI)"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <input
            type="text"
            required
            placeholder="Subjects (comma-separated, e.g. English, Mathematics, Science)"
            value={subjectsText}
            onChange={(e) => setSubjectsText(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <input
            type="text"
            placeholder="Curriculum summary"
            value={curriculumSummary}
            onChange={(e) => setCurriculumSummary(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <input
            type="text"
            placeholder="Examination & assessment notes"
            value={examinationInfo}
            onChange={(e) => setExaminationInfo(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
          >
            Add Class
          </button>
        </form>
      </div>
    </div>
  );
}

export function AdmissionsEnquiriesModule({
  enquiries,
  isSuperAdmin,
  onReload,
}: {
  enquiries: AdmissionEnquiry[];
  isSuperAdmin: boolean;
  onReload: () => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selected, setSelected] = useState<AdmissionEnquiry | null>(null);
  const [notes, setNotes] = useState('');
  const [statusVal, setStatusVal] = useState<AdmissionEnquiry['status']>('new');

  const filtered = enquiries.filter((item) => {
    const matchStatus = statusFilter === 'all' || item.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      item.studentName.toLowerCase().includes(q) ||
      item.parentName.toLowerCase().includes(q) ||
      item.enquiryCode.toLowerCase().includes(q) ||
      item.email.toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  const openItem = (item: AdmissionEnquiry) => {
    setSelected(item);
    setNotes(item.internalNotes || '');
    setStatusVal(item.status);
  };

  const handleSaveStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    await adminUpdateEnquiryStatus(
      'admissionEnquiries',
      selected.id,
      statusVal,
      notes,
      `Updated admission enquiry ${selected.enquiryCode} to ${statusVal}`,
    );
    setSelected(null);
    await onReload();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">Admission Enquiries</h2>
        <p className="text-sm text-slate-600">
          Review parent admission enquiries, update counselor workflow status, and log follow-up notes.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-lg">
          {['all', 'new', 'contacted', 'shortlisted', 'enrolled', 'archived'].map((st) => (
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
            placeholder="Search student, parent, ID..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No admission enquiries found.</div>
          ) : (
            <div className="divide-y divide-slate-200">
              {filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openItem(item)}
                  className={`w-full text-left p-4 hover:bg-slate-50 transition-colors flex items-center justify-between gap-4 ${
                    selected?.id === item.id ? 'bg-slate-50' : ''
                  }`}
                >
                  <div>
                    <p className="text-xs font-mono text-slate-500 tabular-nums">{item.enquiryCode}</p>
                    <p className="text-sm font-semibold text-slate-900 mt-0.5">
                      {item.studentName} · {item.classApplyingFor}
                    </p>
                    <p className="text-xs text-slate-600">
                      Parent: {item.parentName} · {item.phone}
                    </p>
                  </div>
                  <span className="text-xs font-semibold capitalize text-[#162C4E]">
                    {item.status}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5">
          {selected ? (
            <form
              onSubmit={handleSaveStatus}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-[#9A6B2F]">
                  {selected.enquiryCode}
                </span>
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={async () => {
                      await adminDeleteDoc(
                        'admissionEnquiries',
                        selected.id,
                        `Deleted admission enquiry ${selected.enquiryCode}`,
                      );
                      setSelected(null);
                      await onReload();
                    }}
                    className="text-xs text-red-600 hover:underline"
                  >
                    Delete
                  </button>
                )}
              </div>
              <div>
                <h3 className="font-display text-xl font-semibold text-slate-900">
                  {selected.studentName}
                </h3>
                <p className="text-xs text-slate-500">
                  DOB: {selected.dob} · {selected.gender} · Applying for {selected.classApplyingFor}
                </p>
              </div>
              <div className="text-xs text-slate-700 space-y-1 border-t border-b border-slate-100 py-3">
                <p><span className="font-semibold">Parent:</span> {selected.parentName}</p>
                <p><span className="font-semibold">Phone:</span> {selected.phone}</p>
                <p><span className="font-semibold">Email:</span> {selected.email}</p>
                <p><span className="font-semibold">Address:</span> {selected.address}</p>
                {selected.previousSchool && (
                  <p><span className="font-semibold">Previous School:</span> {selected.previousSchool}</p>
                )}
                {selected.message && (
                  <p><span className="font-semibold">Parent Note:</span> {selected.message}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Workflow Status
                </label>
                <select
                  value={statusVal}
                  onChange={(e) => setStatusVal(e.target.value as AdmissionEnquiry['status'])}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  <option value="new">New</option>
                  <option value="contacted">Contacted</option>
                  <option value="shortlisted">Shortlisted</option>
                  <option value="enrolled">Enrolled</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Internal Counselor Notes
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
              >
                Update Enquiry
              </button>
            </form>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              Select an admission enquiry to inspect details and update status.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function FacilitiesModule({
  facilities,
  onReload,
}: {
  facilities: Facility[];
  onReload: () => Promise<void>;
}) {
  const [editing, setEditing] = useState<Facility | null>(null);
  const [highlightsText, setHighlightsText] = useState('');

  const startEdit = (fac: Facility) => {
    setEditing(fac);
    setHighlightsText((fac.highlights || []).join('\n'));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const cleanSlug = slugify(editing.slug || editing.title);
    const payload: Facility = {
      ...editing,
      slug: cleanSlug,
      highlights: highlightsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    };
    await adminSaveDoc(
      'facilities',
      payload.id,
      payload as unknown as Record<string, unknown>,
      `Saved facility "${payload.title}"`,
      false,
    );
    setEditing(null);
    await onReload();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">Campus Facilities</h2>
          <p className="text-sm text-slate-600">Edit facility pages, highlights, and images.</p>
        </div>
        <button
          type="button"
          onClick={() =>
            startEdit({
              id: makeSafeId('fac'),
              schoolId: DEFAULT_SCHOOL_ID,
              slug: '',
              title: '',
              summary: '',
              description: '',
              featuredImage: '',
              additionalImages: [],
              highlights: [],
              published: true,
              displayOrder: facilities.length + 1,
            })
          }
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
        >
          <Plus className="w-4 h-4" />
          <span>Add Facility</span>
        </button>
      </div>

      {editing && (
        <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Facility Title"
              value={editing.title}
              onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              required
              placeholder="URL Slug (e.g. robotics-lab)"
              value={editing.slug}
              onChange={(e) => setEditing({ ...editing, slug: slugify(e.target.value) })}
              className="px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <input
            type="text"
            placeholder="Short Summary"
            value={editing.summary}
            onChange={(e) => setEditing({ ...editing, summary: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <textarea
            rows={4}
            required
            placeholder="Full Description"
            value={editing.description}
            onChange={(e) => setEditing({ ...editing, description: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <textarea
            rows={3}
            placeholder="Highlights (one per line)"
            value={highlightsText}
            onChange={(e) => setHighlightsText(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <div className="flex flex-wrap items-center justify-between gap-4">
            <FileUploadButton
              accept="image/jpeg,image/png,image/webp"
              label="Upload Featured Image"
              onUploaded={(url) => setEditing({ ...editing, featuredImage: url })}
            />
            <label className="text-xs flex items-center gap-2">
              <input
                type="checkbox"
                checked={editing.published}
                onChange={(e) => setEditing({ ...editing, published: e.target.checked })}
              />
              <span>Published</span>
            </label>
          </div>
          <div className="flex gap-3">
            <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg">
              Save Facility
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-4 py-2 text-xs font-semibold border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {facilities.map((fac) => (
          <div key={fac.id} className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-16 h-12 rounded overflow-hidden bg-slate-100 shrink-0">
                <SafeImage src={fac.featuredImage} alt={fac.title} />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">{fac.title}</p>
                <p className="text-xs text-slate-500 font-mono">
                  /facilities/{fac.slug} · {fac.published ? 'Published' : 'Hidden'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => startEdit(fac)}
                className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={async () => {
                  await adminDeleteDoc('facilities', fac.id, `Deleted facility "${fac.title}"`);
                  await onReload();
                }}
                className="p-1.5 text-red-600 hover:bg-red-50 rounded"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function GalleryModule({
  categories,
  items,
  onReload,
}: {
  categories: GalleryCategory[];
  items: GalleryItem[];
  onReload: () => Promise<void>;
}) {
  const [catName, setCatName] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || 'cat-campus');
  const [imageUrl, setImageUrl] = useState('');

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    const id = makeSafeId('cat');
    await adminSaveDoc(
      'galleryCategories',
      id,
      {
        schoolId: DEFAULT_SCHOOL_ID,
        name: catName.trim(),
        slug: slugify(catName),
        displayOrder: categories.length + 1,
      },
      `Created gallery category "${catName}"`,
      false,
    );
    setCatName('');
    await onReload();
  };

  const handleAddPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !imageUrl.trim()) return;
    const cat = categories.find((c) => c.id === categoryId);
    const id = makeSafeId('gal');
    await adminSaveDoc(
      'galleries',
      id,
      {
        schoolId: DEFAULT_SCHOOL_ID,
        categoryId,
        categoryName: cat?.name || 'Campus',
        title: title.trim(),
        description: description.trim(),
        imageUrl: imageUrl.trim(),
        published: true,
      },
      `Published gallery photo "${title}"`,
      false,
    );
    setTitle('');
    setDescription('');
    setImageUrl('');
    await onReload();
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">Gallery Management</h2>
        <p className="text-sm text-slate-600">
          Create categories, upload JPG/PNG/WebP photographs, and toggle public visibility.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleAddCategory} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="font-semibold text-slate-900 text-sm">Gallery Categories</h3>
          <div className="flex gap-2">
            <input
              type="text"
              required
              placeholder="New category name"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <button type="submit" className="px-3 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg">
              Add
            </button>
          </div>
          <ul className="divide-y divide-slate-100 text-sm">
            {categories.map((c) => (
              <li key={c.id} className="py-2 flex items-center justify-between">
                <span>{c.name}</span>
                <button
                  type="button"
                  onClick={async () => {
                    await adminDeleteDoc('galleryCategories', c.id, `Deleted gallery category "${c.name}"`);
                    await onReload();
                  }}
                  className="text-xs text-red-600 hover:underline"
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </form>

        <form onSubmit={handleAddPhoto} className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="font-semibold text-slate-900 text-sm">Upload Gallery Photograph</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Photo Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <input
            type="text"
            placeholder="Caption / Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <FileUploadButton
              accept="image/jpeg,image/png,image/webp"
              label="Upload Image (JPG/PNG/WebP)"
              onUploaded={(url, fname) => {
                setImageUrl(url);
                if (!title) setTitle(fname.replace(/\.[^.]+$/, ''));
              }}
            />
            <button
              type="submit"
              disabled={!imageUrl}
              className="px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-50"
            >
              Publish to Gallery
            </button>
          </div>
          {imageUrl && <p className="text-xs font-mono text-emerald-700">Uploaded: {imageUrl}</p>}
        </form>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {items.map((item) => (
          <div key={item.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="aspect-[4/3] bg-slate-100">
              <SafeImage src={item.imageUrl} alt={item.title} />
            </div>
            <div className="p-4 space-y-2">
              <p className="text-xs text-[#9A6B2F] font-medium">{item.categoryName}</p>
              <p className="text-sm font-semibold text-slate-900">{item.title}</p>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={async () => {
                    await adminSaveDoc(
                      'galleries',
                      item.id,
                      { ...item, published: !item.published },
                      `${item.published ? 'Unpublished' : 'Published'} gallery photo "${item.title}"`,
                      false,
                    );
                    await onReload();
                  }}
                  className="text-xs font-semibold text-[#162C4E] hover:underline"
                >
                  {item.published ? 'Published (Hide)' : 'Draft (Publish)'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await adminDeleteDoc('galleries', item.id, `Deleted gallery item "${item.title}"`);
                    await onReload();
                  }}
                  className="text-xs text-red-600 hover:underline"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function NewsModule({
  articles,
  canDelete,
  onReload,
}: {
  articles: NewsArticle[];
  canDelete: boolean;
  onReload: () => Promise<void>;
}) {
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [status, setStatus] = useState<NewsArticle['status']>('published');
  const [publishedDate, setPublishedDate] = useState(new Date().toISOString().split('T')[0]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const id = makeSafeId('news');
    await adminSaveDoc(
      'newsArticles',
      id,
      {
        schoolId: DEFAULT_SCHOOL_ID,
        title: title.trim(),
        slug: slugify(title),
        summary: summary.trim(),
        content: content.trim(),
        imageUrl: imageUrl.trim(),
        status,
        publishedDate,
      },
      `Created news article "${title}" (${status})`,
      false,
    );
    setTitle('');
    setSummary('');
    setContent('');
    setImageUrl('');
    await onReload();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">News Management</h2>
        <p className="text-sm text-slate-600">Publish, draft, or schedule school news announcements.</p>
      </div>

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            placeholder="News Headline"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="sm:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <input
            type="date"
            value={publishedDate}
            onChange={(e) => setPublishedDate(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <input
          type="text"
          required
          placeholder="Short Summary"
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
        />
        <textarea
          rows={4}
          required
          placeholder="Full News Article Body"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <FileUploadButton
              accept="image/jpeg,image/png,image/webp"
              label="Featured Image"
              onUploaded={(url) => setImageUrl(url)}
            />
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as NewsArticle['status'])}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            >
              <option value="published">Publish Now</option>
              <option value="draft">Save as Draft</option>
              <option value="scheduled">Scheduled</option>
            </select>
          </div>
          <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg">
            Save News Article
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {articles.map((art) => (
          <div key={art.id} className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-mono text-slate-500">
                {art.publishedDate} · <span className="capitalize">{art.status}</span>
              </p>
              <p className="text-sm font-semibold text-slate-900">{art.title}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  const next = art.status === 'published' ? 'draft' : 'published';
                  await adminSaveDoc('newsArticles', art.id, { ...art, status: next }, `Changed news "${art.title}" to ${next}`, false);
                  await onReload();
                }}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              >
                {art.status === 'published' ? 'Unpublish' : 'Publish'}
              </button>
              {canDelete && (
                <button
                  type="button"
                  onClick={async () => {
                    await adminDeleteDoc('newsArticles', art.id, `Deleted news "${art.title}"`);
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

export function EventsModule({
  events,
  canDelete,
  onReload,
}: {
  events: SchoolEvent[];
  canDelete: boolean;
  onReload: () => Promise<void>;
}) {
  const [title, setTitle] = useState('');
  const [eventDate, setEventDate] = useState(new Date().toISOString().split('T')[0]);
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [eventStatus, setEventStatus] = useState<'upcoming' | 'completed'>('upcoming');
  const [imageUrl, setImageUrl] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const id = makeSafeId('evt');
    await adminSaveDoc(
      'events',
      id,
      {
        schoolId: DEFAULT_SCHOOL_ID,
        title: title.trim(),
        eventDate,
        location: location.trim(),
        description: description.trim(),
        imageUrl: imageUrl.trim(),
        eventStatus,
        published: true,
      },
      `Created event "${title}"`,
      false,
    );
    setTitle('');
    setLocation('');
    setDescription('');
    setImageUrl('');
    await onReload();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">Events Management</h2>
      </div>
      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            placeholder="Event Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <input
            type="date"
            value={eventDate}
            onChange={(e) => setEventDate(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <input
            type="text"
            placeholder="Location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <textarea
          rows={3}
          required
          placeholder="Event Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <FileUploadButton
              accept="image/jpeg,image/png,image/webp"
              label="Event Image"
              onUploaded={(url) => setImageUrl(url)}
            />
            <select
              value={eventStatus}
              onChange={(e) => setEventStatus(e.target.value as 'upcoming' | 'completed')}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            >
              <option value="upcoming">Upcoming</option>
              <option value="completed">Completed</option>
            </select>
          </div>
          <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg">
            Publish Event
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {events.map((evt) => (
          <div key={evt.id} className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-mono text-slate-500">
                {evt.eventDate} · {evt.eventStatus} · {evt.published ? 'Published' : 'Draft'}
              </p>
              <p className="text-sm font-semibold text-slate-900">{evt.title}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  await adminSaveDoc('events', evt.id, { ...evt, published: !evt.published }, `Toggled event "${evt.title}"`, false);
                  await onReload();
                }}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              >
                {evt.published ? 'Unpublish' : 'Publish'}
              </button>
              {canDelete && (
                <button
                  type="button"
                  onClick={async () => {
                    await adminDeleteDoc('events', evt.id, `Deleted event "${evt.title}"`);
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

export function NoticesModule({
  notices,
  canDelete,
  onReload,
}: {
  notices: Notice[];
  canDelete: boolean;
  onReload: () => Promise<void>;
}) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('General Circular');
  const [description, setDescription] = useState('');
  const [noticeDate, setNoticeDate] = useState(new Date().toISOString().split('T')[0]);
  const [expiryDate, setExpiryDate] = useState('');
  const [pdfUrl, setPdfUrl] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const id = makeSafeId('not');
    await adminSaveDoc(
      'notices',
      id,
      {
        schoolId: DEFAULT_SCHOOL_ID,
        title: title.trim(),
        category,
        description: description.trim(),
        pdfUrl: pdfUrl.trim(),
        noticeDate,
        expiryDate,
        status: 'published',
      },
      `Published notice "${title}"`,
      false,
    );
    setTitle('');
    setDescription('');
    setPdfUrl('');
    await onReload();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">Notices &amp; Circulars</h2>
      </div>
      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            required
            placeholder="Notice Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <input
            type="text"
            placeholder="Category (e.g. Admissions, Exams)"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-slate-500 mb-1">Notice Date</label>
            <input
              type="date"
              value={noticeDate}
              onChange={(e) => setNoticeDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Expiry Date (optional)</label>
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>
        <textarea
          rows={2}
          placeholder="Notice Summary"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <FileUploadButton
              accept="application/pdf"
              label="Upload PDF Notice"
              onUploaded={(url) => setPdfUrl(url)}
            />
            {pdfUrl && <span className="text-xs font-mono text-emerald-700">{pdfUrl}</span>}
          </div>
          <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg">
            Publish Notice
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {notices.map((n) => (
          <div key={n.id} className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-mono text-slate-500">
                {n.noticeDate} · {n.category} · <span className="capitalize">{n.status}</span>
              </p>
              <p className="text-sm font-semibold text-slate-900">{n.title}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  const next = n.status === 'published' ? 'archived' : 'published';
                  await adminSaveDoc('notices', n.id, { ...n, status: next }, `Changed notice "${n.title}" to ${next}`, false);
                  await onReload();
                }}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              >
                {n.status === 'published' ? 'Archive' : 'Publish'}
              </button>
              {canDelete && (
                <button
                  type="button"
                  onClick={async () => {
                    await adminDeleteDoc('notices', n.id, `Deleted notice "${n.title}"`);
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

export function DocumentsModule({
  sectionFilter,
  title,
  documents,
  onReload,
}: {
  sectionFilter: 'disclosure' | 'downloads';
  title: string;
  documents: PublicDocument[];
  onReload: () => Promise<void>;
}) {
  const [docTitle, setDocTitle] = useState('');
  const [category, setCategory] = useState(
    sectionFilter === 'disclosure' ? 'Affiliation & Recognition' : 'Academic Calendar',
  );
  const [description, setDescription] = useState('');
  const [pdfUrl, setPdfUrl] = useState('');
  const [publicAccess, setPublicAccess] = useState(true);

  const visibleDocs = documents.filter(
    (d) => d.section === sectionFilter || d.section === 'both',
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() || !pdfUrl.trim()) return;
    const id = makeSafeId('doc');
    await adminSaveDoc(
      'publicDocuments',
      id,
      {
        schoolId: DEFAULT_SCHOOL_ID,
        title: docTitle.trim(),
        category,
        section: sectionFilter,
        description: description.trim(),
        pdfUrl: pdfUrl.trim(),
        publishedDate: new Date().toISOString().split('T')[0],
        publicAccess,
      },
      `Added public document "${docTitle}"`,
      false,
    );
    setDocTitle('');
    setDescription('');
    setPdfUrl('');
    await onReload();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">{title}</h2>
        <p className="text-sm text-slate-600">
          Upload verified PDF certificates, circulars, and schedules. Only documents marked public are downloadable by visitors.
        </p>
      </div>

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            required
            placeholder="Document Title"
            value={docTitle}
            onChange={(e) => setDocTitle(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <input
            type="text"
            required
            placeholder="Category (e.g. Safety Certificates, NOC)"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <input
          type="text"
          placeholder="Short Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <FileUploadButton
              accept="application/pdf"
              label="Upload PDF Document"
              onUploaded={(url) => setPdfUrl(url)}
            />
            <label className="text-xs flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={publicAccess}
                onChange={(e) => setPublicAccess(e.target.checked)}
              />
              <span>Publicly downloadable</span>
            </label>
          </div>
          <button
            type="submit"
            disabled={!pdfUrl}
            className="px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-50"
          >
            Save Document
          </button>
        </div>
        {pdfUrl && <p className="text-xs font-mono text-emerald-700">Attached PDF: {pdfUrl}</p>}
      </form>

      <div className="space-y-3">
        {visibleDocs.map((docItem) => (
          <div key={docItem.id} className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs text-[#9A6B2F] font-semibold">
                {docItem.category} · {docItem.publicAccess ? 'Public' : 'Restricted'}
              </p>
              <p className="text-sm font-semibold text-slate-900">{docItem.title}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {sanitizeExternalUrl(docItem.pdfUrl) && (
                <a
                  href={`${sanitizeExternalUrl(docItem.pdfUrl)}?download=1`}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </a>
              )}
              <button
                type="button"
                onClick={async () => {
                  await adminSaveDoc(
                    'publicDocuments',
                    docItem.id,
                    { ...docItem, publicAccess: !docItem.publicAccess },
                    `Toggled public access on "${docItem.title}"`,
                    false,
                  );
                  await onReload();
                }}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              >
                {docItem.publicAccess ? 'Unpublish' : 'Publish'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await adminDeleteDoc('publicDocuments', docItem.id, `Deleted document "${docItem.title}"`);
                  await onReload();
                }}
                className="p-1.5 text-red-600 hover:bg-red-50 rounded"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
