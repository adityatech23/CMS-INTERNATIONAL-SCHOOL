import React, { useState } from 'react';
import { Eye, Plus, Save, Trash2, ArrowUp, ArrowDown, X } from 'lucide-react';
import {
  AdmissionEnquiry,
  AuditLog,
  ContactEnquiry,
  HeroSlide,
  HomepageSettings,
  ManagementMember,
  SchoolMessage,
  TestimonialItem,
  WebsitePage,
  WebsiteSection,
  WhyChooseCard,
} from '../../types/cms';
import { DEFAULT_SCHOOL_ID } from '../../lib/firebase';
import {
  adminDeleteDoc,
  adminSaveDoc,
  makeSafeId,
  slugify,
} from '../../services/cmsService';
import { FileUploadButton } from './FileUploadButton';
import { SafeImage } from '../common/SafeImage';

export function DashboardOverviewModule({
  admissionEnquiries,
  contactEnquiries,
  pagesCount,
  galleryCount,
  newsCount,
  eventsCount,
  noticesCount,
  auditLogs,
  onNavigate,
}: {
  admissionEnquiries: AdmissionEnquiry[];
  contactEnquiries: ContactEnquiry[];
  pagesCount: number;
  galleryCount: number;
  newsCount: number;
  eventsCount: number;
  noticesCount: number;
  auditLogs: AuditLog[];
  onNavigate: (tab: string) => void;
}) {
  const stats = [
    { label: 'Admission Enquiries', value: admissionEnquiries.length, tab: 'admissions' },
    { label: 'Contact Enquiries', value: contactEnquiries.length, tab: 'contact' },
    { label: 'Published Pages', value: pagesCount, tab: 'pages' },
    { label: 'Gallery Images', value: galleryCount, tab: 'gallery' },
    { label: 'News Articles', value: newsCount, tab: 'news' },
    { label: 'Events', value: eventsCount, tab: 'events' },
    { label: 'Published Notices', value: noticesCount, tab: 'notices' },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">
          CMS Overview
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Live database metrics across public pages, media, enquiries, and administrative activity.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => onNavigate(item.tab)}
            className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-400 transition-colors"
          >
            <p className="text-xs font-medium text-slate-500">{item.label}</p>
            <p className="font-display text-3xl font-semibold text-slate-900 mt-2 tabular-nums">
              {item.value}
            </p>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-900">Latest Admission Enquiries</h3>
            <button
              type="button"
              onClick={() => onNavigate('admissions')}
              className="text-xs font-semibold text-[#162C4E] hover:underline"
            >
              Manage All &rarr;
            </button>
          </div>
          {admissionEnquiries.length === 0 ? (
            <p className="text-sm text-slate-500">No admission enquiries recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {admissionEnquiries.slice(0, 5).map((enq) => (
                <div key={enq.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{enq.studentName}</p>
                    <p className="text-xs text-slate-500">
                      {enq.classApplyingFor} · Parent: {enq.parentName}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="font-mono text-xs text-slate-600 tabular-nums">
                      {enq.enquiryCode}
                    </span>
                    <p className="text-xs capitalize text-slate-500">{enq.status}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-900">Recent CMS Activity</h3>
            <button
              type="button"
              onClick={() => onNavigate('audit')}
              className="text-xs font-semibold text-[#162C4E] hover:underline"
            >
              Full Audit Log &rarr;
            </button>
          </div>
          {auditLogs.length === 0 ? (
            <p className="text-sm text-slate-500">No recent admin audit activity logged yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {auditLogs.slice(0, 5).map((log) => (
                <div key={log.id} className="py-3">
                  <p className="text-sm text-slate-900">{log.summary}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {log.actorEmail} · {log.action} ({log.entityType})
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function WebsitePagesModule({
  pages,
  sections,
  canDelete,
  onReload,
}: {
  pages: WebsitePage[];
  sections: WebsiteSection[];
  canDelete: boolean;
  onReload: () => Promise<void>;
}) {
  const [selectedPage, setSelectedPage] = useState<WebsitePage | null>(null);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [bannerImageUrl, setBannerImageUrl] = useState('');
  const [status, setStatus] = useState<'published' | 'draft'>('draft');
  const [showInNav, setShowInNav] = useState(true);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Section form state
  const [secHeading, setSecHeading] = useState('');
  const [secBody, setSecBody] = useState('');
  const [secImageUrl, setSecImageUrl] = useState('');
  const [secCtaText, setSecCtaText] = useState('');
  const [secCtaLink, setSecCtaLink] = useState('');
  const [secLayout, setSecLayout] = useState<WebsiteSection['layout']>('text');

  const startNewPage = () => {
    setSelectedPage({
      id: makeSafeId('page'),
      schoolId: DEFAULT_SCHOOL_ID,
      title: '',
      slug: '',
      subtitle: '',
      bannerImageUrl: '',
      status: 'draft',
      isSystem: false,
      showInNav: true,
    });
    setTitle('');
    setSlug('');
    setSubtitle('');
    setBannerImageUrl('');
    setStatus('draft');
    setShowInNav(true);
    setError(null);
    setFeedback(null);
  };

  const selectExisting = (p: WebsitePage) => {
    setSelectedPage(p);
    setTitle(p.title);
    setSlug(p.slug);
    setSubtitle(p.subtitle || '');
    setBannerImageUrl(p.bannerImageUrl || '');
    setStatus(p.status);
    setShowInNav(Boolean(p.showInNav));
    setError(null);
    setFeedback(null);
  };

  const handleSavePage = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    const cleanSlug = slugify(slug || title);
    if (!title.trim() || !cleanSlug) {
      setError('Page title and a valid URL slug are required.');
      return;
    }

    const reservedSlugs = ['admin', 'api', 'uploads', 'sitemap', 'robots'];
    if (reservedSlugs.includes(cleanSlug)) {
      setError(`"${cleanSlug}" is a reserved system path.`);
      return;
    }

    const duplicate = pages.find(
      (p) => p.slug === cleanSlug && p.id !== selectedPage?.id,
    );
    if (duplicate) {
      setError(`Slug "${cleanSlug}" is already used by "${duplicate.title}".`);
      return;
    }

    const pageId = selectedPage?.id || makeSafeId('page');
    const payload: WebsitePage = {
      id: pageId,
      schoolId: DEFAULT_SCHOOL_ID,
      title: title.trim(),
      slug: cleanSlug,
      subtitle: subtitle.trim(),
      bannerImageUrl: bannerImageUrl.trim(),
      status,
      isSystem: selectedPage?.isSystem || false,
      showInNav,
    };

    await adminSaveDoc('websitePages', pageId, payload as unknown as Record<string, unknown>, `Saved page "${payload.title}" (${payload.status})`);
    setSelectedPage(payload);
    setSlug(cleanSlug);
    setFeedback(`Page saved (${payload.status}). Public path: /pages/${cleanSlug}`);
    await onReload();
  };

  const pageSections = sections
    .filter((s) => s.pageId === selectedPage?.id)
    .sort((a, b) => a.sectionOrder - b.sectionOrder);

  const handleAddSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPage || !secHeading.trim()) return;
    const secId = makeSafeId('sec');
    const nextOrder = pageSections.length + 1;
    await adminSaveDoc(
      'websiteSections',
      secId,
      {
        schoolId: DEFAULT_SCHOOL_ID,
        pageId: selectedPage.id,
        sectionOrder: nextOrder,
        heading: secHeading.trim(),
        body: secBody.trim(),
        imageUrl: secImageUrl.trim(),
        ctaText: secCtaText.trim(),
        ctaLink: secCtaLink.trim(),
        layout: secLayout,
        published: true,
      },
      `Added section "${secHeading}" to page "${selectedPage.title}"`,
    );
    setSecHeading('');
    setSecBody('');
    setSecImageUrl('');
    setSecCtaText('');
    setSecCtaLink('');
    await onReload();
  };

  const handleMoveSection = async (sec: WebsiteSection, dir: -1 | 1) => {
    const idx = pageSections.findIndex((s) => s.id === sec.id);
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= pageSections.length) return;
    const target = pageSections[swapIdx];
    await Promise.all([
      adminSaveDoc('websiteSections', sec.id, { ...sec, sectionOrder: target.sectionOrder }),
      adminSaveDoc('websiteSections', target.id, { ...target, sectionOrder: sec.sectionOrder }),
    ]);
    await onReload();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">Website Pages</h2>
          <p className="text-sm text-slate-600">
            Create, preview, publish, and manage structured content sections for custom school pages.
          </p>
        </div>
        <button
          type="button"
          onClick={startNewPage}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
        >
          <Plus className="w-4 h-4" />
          <span>New Page</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 px-2 pb-1">
            All Pages ({pages.length})
          </p>
          {pages.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => selectExisting(p)}
              className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors ${
                selectedPage?.id === p.id
                  ? 'border-[#162C4E] bg-slate-50'
                  : 'border-transparent hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 truncate">{p.title}</span>
                <span className="text-xs capitalize text-slate-500">{p.status}</span>
              </div>
              <p className="text-xs font-mono text-slate-500 mt-0.5">/pages/{p.slug}</p>
            </button>
          ))}
        </div>

        <div className="lg:col-span-8 space-y-6">
          {selectedPage ? (
            <>
              <form
                onSubmit={handleSavePage}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-slate-900">Page Details</h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </button>
                    {canDelete && !selectedPage.isSystem && (
                      <button
                        type="button"
                        onClick={async () => {
                          await adminDeleteDoc('websitePages', selectedPage.id, `Deleted page "${selectedPage.title}"`);
                          setSelectedPage(null);
                          await onReload();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 border border-red-200 rounded-lg hover:bg-red-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>

                {error && <p className="text-xs text-red-700 bg-red-50 p-2.5 rounded-lg">{error}</p>}
                {feedback && <p className="text-xs text-emerald-800 bg-emerald-50 p-2.5 rounded-lg">{feedback}</p>}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Page Title</label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        if (!selectedPage.isSystem && !slug) {
                          setSlug(slugify(e.target.value));
                        }
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">URL Slug</label>
                    <input
                      type="text"
                      required
                      value={slug}
                      onChange={(e) => setSlug(slugify(e.target.value))}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Subtitle</label>
                  <input
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as 'published' | 'draft')}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    >
                      <option value="draft">Draft</option>
                      <option value="published">Published</option>
                    </select>
                  </div>
                  <label className="flex items-center gap-2 text-sm text-slate-700 py-2">
                    <input
                      type="checkbox"
                      checked={showInNav}
                      onChange={(e) => setShowInNav(e.target.checked)}
                    />
                    <span>Show link in Campus Life navigation</span>
                  </label>
                </div>

                <div className="flex items-center gap-3">
                  <FileUploadButton
                    accept="image/jpeg,image/png,image/webp"
                    label="Upload Page Banner"
                    onUploaded={(url) => setBannerImageUrl(url)}
                  />
                  {bannerImageUrl && (
                    <span className="text-xs font-mono text-slate-500 truncate max-w-xs">
                      {bannerImageUrl}
                    </span>
                  )}
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Page</span>
                </button>
              </form>

              {/* Sections Manager */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                <h3 className="font-semibold text-slate-900">
                  Page Sections ({pageSections.length})
                </h3>

                <div className="space-y-3">
                  {pageSections.map((sec, idx) => (
                    <div
                      key={sec.id}
                      className="p-4 border border-slate-200 rounded-lg flex items-start justify-between gap-4"
                    >
                      <div>
                        <p className="text-xs font-mono text-slate-400">
                          Section 0{idx + 1} · {sec.layout}
                        </p>
                        <h4 className="text-sm font-semibold text-slate-900 mt-0.5">{sec.heading}</h4>
                        <p className="text-xs text-slate-600 mt-1 line-clamp-2">{sec.body}</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleMoveSection(sec, -1)}
                          className="p-1.5 text-slate-500 hover:text-slate-900"
                          title="Move up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleMoveSection(sec, 1)}
                          className="p-1.5 text-slate-500 hover:text-slate-900"
                          title="Move down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminDeleteDoc('websiteSections', sec.id, `Removed section "${sec.heading}"`);
                            await onReload();
                          }}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                          title="Delete section"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleAddSection} className="pt-4 border-t border-slate-200 space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Add New Section
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      placeholder="Section Heading"
                      value={secHeading}
                      onChange={(e) => setSecHeading(e.target.value)}
                      className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                    <select
                      value={secLayout}
                      onChange={(e) => setSecLayout(e.target.value as WebsiteSection['layout'])}
                      className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    >
                      <option value="text">Text Only</option>
                      <option value="image-left">Image Left</option>
                      <option value="image-right">Image Right</option>
                      <option value="cta-banner">CTA Highlight</option>
                    </select>
                  </div>
                  <textarea
                    rows={3}
                    required
                    placeholder="Section paragraph content..."
                    value={secBody}
                    onChange={(e) => setSecBody(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      placeholder="Optional Button Label"
                      value={secCtaText}
                      onChange={(e) => setSecCtaText(e.target.value)}
                      className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                    <input
                      type="text"
                      placeholder="Optional Button Link (e.g. /admissions)"
                      value={secCtaLink}
                      onChange={(e) => setSecCtaLink(e.target.value)}
                      className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <FileUploadButton
                      accept="image/jpeg,image/png,image/webp"
                      label="Attach Section Image"
                      onUploaded={(url) => setSecImageUrl(url)}
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg"
                    >
                      Add Section
                    </button>
                  </div>
                </form>
              </div>
            </>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Select a page on the left or click &ldquo;New Page&rdquo; to begin editing.
            </div>
          )}
        </div>
      </div>

      {previewOpen && selectedPage && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-[#FAF9F6] max-w-4xl w-full rounded-xl overflow-hidden max-h-[85vh] overflow-y-auto shadow-2xl">
            <div className="bg-[#121D2F] text-white p-6 flex items-center justify-between">
              <div>
                <p className="text-xs text-[#E6C088]">Preview Mode · /pages/{slug}</p>
                <h2 className="font-display text-2xl font-semibold mt-1">{title || 'Untitled Page'}</h2>
                <p className="text-sm text-stone-300 mt-1">{subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="p-2 rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-6">
              {pageSections.map((sec) => (
                <div key={sec.id} className="bg-white border border-stone-200 rounded-xl p-6 space-y-3">
                  <h3 className="font-display text-xl font-semibold text-[#1A1D20]">{sec.heading}</h3>
                  {sec.imageUrl && (
                    <div className="h-48 rounded-lg overflow-hidden">
                      <SafeImage src={sec.imageUrl} alt={sec.heading} />
                    </div>
                  )}
                  <p className="text-sm text-stone-700 whitespace-pre-line">{sec.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function HomepageSettingsModule({
  homepage,
  onReload,
}: {
  homepage: HomepageSettings;
  onReload: () => Promise<void>;
}) {
  const [form, setForm] = useState<HomepageSettings>(homepage);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const updateSlide = (idx: number, patch: Partial<HeroSlide>) => {
    const next = [...form.heroSlides];
    next[idx] = { ...next[idx], ...patch };
    setForm({ ...form, heroSlides: next });
  };

  const addSlide = () => {
    setForm({
      ...form,
      heroSlides: [
        ...form.heroSlides,
        {
          id: makeSafeId('hero'),
          badge: 'Admissions Open',
          heading: 'New School Highlight Headline',
          description: 'Supporting banner description.',
          imageUrl: form.heroSlides[0]?.imageUrl || '',
          ctaText: 'Apply Now',
          ctaLink: '/admissions',
          secondaryCtaText: 'Learn More',
          secondaryCtaLink: '/about',
          active: true,
        },
      ],
    });
  };

  const updateCard = (idx: number, patch: Partial<WhyChooseCard>) => {
    const next = [...form.whyChooseCards];
    next[idx] = { ...next[idx], ...patch };
    setForm({ ...form, whyChooseCards: next });
  };

  const addTestimonial = () => {
    const next: TestimonialItem[] = [
      ...(form.testimonials || []),
      {
        id: makeSafeId('test'),
        parentName: '',
        studentClass: '',
        quote: '',
        approved: false,
      },
    ];
    setForm({ ...form, testimonials: next });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    await adminSaveDoc(
      'homepageSettings',
      DEFAULT_SCHOOL_ID,
      form as unknown as Record<string, unknown>,
      'Updated homepage hero, intro, cards, and CTA settings',
    );
    await onReload();
    setSaving(false);
    setSavedMsg('Homepage settings published to live website.');
  };

  return (
    <form onSubmit={handleSave} className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">Homepage Settings</h2>
          <p className="text-sm text-slate-600">
            Configure hero banners, school introduction, pillars, admission CTA, and approved parent testimonials.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Save Homepage'}</span>
        </button>
      </div>

      {savedMsg && <p className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3">{savedMsg}</p>}

      {/* Hero Slides */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-slate-900">Hero Slides ({form.heroSlides.length})</h3>
          <button
            type="button"
            onClick={addSlide}
            className="text-xs font-semibold text-[#162C4E] hover:underline"
          >
            + Add Hero Slide
          </button>
        </div>
        {form.heroSlides.map((slide, idx) => (
          <div key={slide.id} className="p-4 border border-slate-200 rounded-lg space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-slate-500">Slide 0{idx + 1}</span>
              <div className="flex items-center gap-3">
                <label className="text-xs flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={slide.active}
                    onChange={(e) => updateSlide(idx, { active: e.target.checked })}
                  />
                  <span>Active</span>
                </label>
                {form.heroSlides.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        heroSlides: form.heroSlides.filter((_, i) => i !== idx),
                      })
                    }
                    className="text-xs text-red-600 hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Badge text"
                value={slide.badge}
                onChange={(e) => updateSlide(idx, { badge: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="Hero Heading"
                value={slide.heading}
                onChange={(e) => updateSlide(idx, { heading: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <textarea
              rows={2}
              placeholder="Supporting description"
              value={slide.description}
              onChange={(e) => updateSlide(idx, { description: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="CTA Button Text"
                value={slide.ctaText}
                onChange={(e) => updateSlide(idx, { ctaText: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="CTA Destination (e.g. /admissions)"
                value={slide.ctaLink}
                onChange={(e) => updateSlide(idx, { ctaLink: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <FileUploadButton
                accept="image/jpeg,image/png,image/webp"
                label="Upload Hero Image"
                onUploaded={(url) => updateSlide(idx, { imageUrl: url })}
              />
              <span className="text-xs font-mono text-slate-500 truncate max-w-md">{slide.imageUrl}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Intro & CTA */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h3 className="font-semibold text-slate-900">School Introduction &amp; Admission CTA</h3>
        <input
          type="text"
          value={form.introTitle}
          onChange={(e) => setForm({ ...form, introTitle: e.target.value })}
          placeholder="Introduction Heading"
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
        />
        <textarea
          rows={3}
          value={form.introSummary}
          onChange={(e) => setForm({ ...form, introSummary: e.target.value })}
          placeholder="School Overview"
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
        />
        <textarea
          rows={2}
          value={form.introPhilosophy}
          onChange={(e) => setForm({ ...form, introPhilosophy: e.target.value })}
          placeholder="Educational Philosophy"
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
        />
        <input
          type="text"
          value={form.admissionCtaHeadline}
          onChange={(e) => setForm({ ...form, admissionCtaHeadline: e.target.value })}
          placeholder="Admission CTA Headline"
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
        />
        <textarea
          rows={2}
          value={form.admissionCtaSubtext}
          onChange={(e) => setForm({ ...form, admissionCtaSubtext: e.target.value })}
          placeholder="Admission CTA Subtext"
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
        />
      </div>

      {/* Why Choose Cards */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-slate-900">Why Choose Our School Cards</h3>
          <button
            type="button"
            onClick={() =>
              setForm({
                ...form,
                whyChooseCards: [
                  ...form.whyChooseCards,
                  {
                    id: makeSafeId('wc'),
                    title: 'New Highlight',
                    description: 'Description',
                    iconName: 'GraduationCap',
                    displayOrder: form.whyChooseCards.length + 1,
                  },
                ],
              })
            }
            className="text-xs font-semibold text-[#162C4E] hover:underline"
          >
            + Add Card
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {form.whyChooseCards.map((card, idx) => (
            <div key={card.id} className="p-4 border border-slate-200 rounded-lg space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-slate-400">Card 0{idx + 1}</span>
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      whyChooseCards: form.whyChooseCards.filter((_, i) => i !== idx),
                    })
                  }
                  className="text-xs text-red-600 hover:underline"
                >
                  Remove
                </button>
              </div>
              <input
                type="text"
                value={card.title}
                onChange={(e) => updateCard(idx, { title: e.target.value })}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
              <textarea
                rows={2}
                value={card.description}
                onChange={(e) => updateCard(idx, { description: e.target.value })}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Approved Testimonials */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-slate-900">Parent Testimonials (Approved Only)</h3>
            <p className="text-xs text-slate-500">
              Only testimonials marked as approved appear on the public website.
            </p>
          </div>
          <button
            type="button"
            onClick={addTestimonial}
            className="text-xs font-semibold text-[#162C4E] hover:underline"
          >
            + Add Parent Testimonial
          </button>
        </div>
        {(form.testimonials || []).map((t, idx) => (
          <div key={t.id} className="p-4 border border-slate-200 rounded-lg space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Parent Name"
                value={t.parentName}
                onChange={(e) => {
                  const next = [...(form.testimonials || [])];
                  next[idx] = { ...t, parentName: e.target.value };
                  setForm({ ...form, testimonials: next });
                }}
                className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="Student Class (if authorized)"
                value={t.studentClass}
                onChange={(e) => {
                  const next = [...(form.testimonials || [])];
                  next[idx] = { ...t, studentClass: e.target.value };
                  setForm({ ...form, testimonials: next });
                }}
                className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <textarea
              rows={2}
              placeholder="Authorized parent testimonial quote..."
              value={t.quote}
              onChange={(e) => {
                const next = [...(form.testimonials || [])];
                next[idx] = { ...t, quote: e.target.value };
                setForm({ ...form, testimonials: next });
              }}
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
            />
            <div className="flex items-center justify-between">
              <label className="text-xs flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={t.approved}
                  onChange={(e) => {
                    const next = [...(form.testimonials || [])];
                    next[idx] = { ...t, approved: e.target.checked };
                    setForm({ ...form, testimonials: next });
                  }}
                />
                <span>Approved for public display</span>
              </label>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    testimonials: (form.testimonials || []).filter((_, i) => i !== idx),
                  })
                }
                className="text-xs text-red-600 hover:underline"
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </form>
  );
}

export function AboutUsModule({
  messages,
  management,
  onReload,
}: {
  messages: SchoolMessage[];
  management: ManagementMember[];
  onReload: () => Promise<void>;
}) {
  const [activeMsg, setActiveMsg] = useState<SchoolMessage>(
    messages[0] || {
      id: 'msg-overview',
      schoolId: DEFAULT_SCHOOL_ID,
      type: 'overview',
      title: 'School Overview',
      content: '',
    },
  );
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [memberName, setMemberName] = useState('');
  const [memberDesig, setMemberDesig] = useState('');
  const [memberBio, setMemberBio] = useState('');
  const [memberPhoto, setMemberPhoto] = useState('');

  const handleSaveMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    await adminSaveDoc(
      'schoolMessages',
      activeMsg.id,
      activeMsg as unknown as Record<string, unknown>,
      `Updated "${activeMsg.title}"`,
    );
    await onReload();
    setSavedNotice(`Saved "${activeMsg.title}" successfully.`);
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberName.trim() || !memberDesig.trim()) return;
    const id = makeSafeId('mgmt');
    await adminSaveDoc(
      'managementMembers',
      id,
      {
        schoolId: DEFAULT_SCHOOL_ID,
        name: memberName.trim(),
        designation: memberDesig.trim(),
        biography: memberBio.trim(),
        photoUrl: memberPhoto.trim(),
        displayOrder: management.length + 1,
        published: true,
      },
      `Added committee member "${memberName}"`,
    );
    setMemberName('');
    setMemberDesig('');
    setMemberBio('');
    setMemberPhoto('');
    await onReload();
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">About Us &amp; Leadership</h2>
        <p className="text-sm text-slate-600">
          Manage School Overview, Vision &amp; Mission, Chairman &amp; Principal messages, and Management Committee.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {messages.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => {
              setActiveMsg(m);
              setSavedNotice(null);
            }}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg border ${
              activeMsg.id === m.id
                ? 'bg-[#162C4E] text-white border-[#162C4E]'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {m.title}
          </button>
        ))}
      </div>

      <form onSubmit={handleSaveMessage} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        {savedNotice && <p className="text-xs text-emerald-800 bg-emerald-50 p-2.5 rounded-lg">{savedNotice}</p>}
        <input
          type="text"
          value={activeMsg.title}
          onChange={(e) => setActiveMsg({ ...activeMsg, title: e.target.value })}
          placeholder="Section Title"
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
        />
        {(activeMsg.type === 'chairman' || activeMsg.type === 'principal') && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={activeMsg.personName || ''}
              onChange={(e) => setActiveMsg({ ...activeMsg, personName: e.target.value })}
              placeholder="Full Name"
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              value={activeMsg.designation || ''}
              onChange={(e) => setActiveMsg({ ...activeMsg, designation: e.target.value })}
              placeholder="Designation"
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              value={activeMsg.qualification || ''}
              onChange={(e) => setActiveMsg({ ...activeMsg, qualification: e.target.value })}
              placeholder="Qualifications (optional)"
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        )}
        <textarea
          rows={5}
          value={activeMsg.content}
          onChange={(e) => setActiveMsg({ ...activeMsg, content: e.target.value })}
          placeholder="Primary Content / Statement"
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
        />
        {(activeMsg.type === 'overview' || activeMsg.type === 'vision_mission') && (
          <textarea
            rows={4}
            value={activeMsg.secondaryContent || ''}
            onChange={(e) => setActiveMsg({ ...activeMsg, secondaryContent: e.target.value })}
            placeholder="Secondary Statement / Mission"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        )}
        {(activeMsg.type === 'chairman' || activeMsg.type === 'principal') && (
          <div className="flex flex-wrap items-center gap-4">
            <FileUploadButton
              accept="image/jpeg,image/png,image/webp"
              label="Upload Portrait Photo"
              onUploaded={(url) => setActiveMsg({ ...activeMsg, photoUrl: url })}
            />
            {activeMsg.photoUrl && (
              <span className="text-xs font-mono text-slate-500">{activeMsg.photoUrl}</span>
            )}
          </div>
        )}
        <button
          type="submit"
          className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg"
        >
          <Save className="w-3.5 h-3.5" />
          <span>Save Changes</span>
        </button>
      </form>

      {/* Management Committee */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <h3 className="font-semibold text-slate-900">Management Committee Members</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {management.map((m) => (
            <div key={m.id} className="p-4 border border-slate-200 rounded-lg flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">{m.name}</p>
                <p className="text-xs text-[#9A6B2F]">{m.designation}</p>
                <p className="text-xs text-slate-600 mt-1">{m.biography}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await adminDeleteDoc('managementMembers', m.id, `Removed committee member "${m.name}"`);
                  await onReload();
                }}
                className="text-red-600 p-1.5 hover:bg-red-50 rounded"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddMember} className="pt-4 border-t border-slate-200 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Add Committee Member
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Member Name"
              value={memberName}
              onChange={(e) => setMemberName(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              required
              placeholder="Designation"
              value={memberDesig}
              onChange={(e) => setMemberDesig(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <textarea
            rows={2}
            placeholder="Short Biography"
            value={memberBio}
            onChange={(e) => setMemberBio(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <FileUploadButton
              accept="image/jpeg,image/png,image/webp"
              label="Upload Member Photo"
              onUploaded={(url) => setMemberPhoto(url)}
            />
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg"
            >
              Add Member
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
