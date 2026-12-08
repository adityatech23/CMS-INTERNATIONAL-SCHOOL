import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Calendar, FileText, Mail, MapPin, MessageSquare, Phone, Search, X, Clock } from 'lucide-react';
import { useSchoolData } from '../../context/SchoolDataContext';
import { SafeImage } from '../../components/common/SafeImage';
import { SeoHead } from '../../components/common/SeoHead';
import { ContactEnquiryForm } from '../../components/public/ContactEnquiryForm';
import { GalleryItem, NewsArticle } from '../../types/cms';
import { sanitizeEmbedMapUrl, sanitizeExternalUrl, sanitizeInternalPath } from '../../lib/urlSafety';

export function GalleryPage() {
  const { settings, galleries, galleryCategories } = useSchoolData();
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [lightboxItem, setLightboxItem] = useState<GalleryItem | null>(null);

  const filtered = galleries.filter((item) => {
    const matchCat = selectedCategory === 'all' || item.categoryId === selectedCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchSearch =
      !q ||
      item.title.toLowerCase().includes(q) ||
      (item.description || '').toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  return (
    <div>
      <SeoHead pageKey="gallery" defaultTitle={`School Gallery | ${settings.schoolName}`} />
      <section className="bg-[#121D2F] text-white py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E6C088] mb-2">
            Visual Archive
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-semibold">School Gallery</h1>
        </div>
      </section>

      <section className="py-12 sm:py-16 bg-[#FAF9F6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  selectedCategory === 'all' ? 'bg-white text-[#1A1D20] shadow-sm' : 'text-stone-600'
                }`}
              >
                All Categories
              </button>
              {galleryCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    selectedCategory === cat.id
                      ? 'bg-white text-[#1A1D20] shadow-sm'
                      : 'text-stone-600'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-72">
              <Search
                className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search photographs..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-[#162C4E]"
              />
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-xl p-12 text-center text-sm text-stone-600">
              No gallery photographs match your filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLightboxItem(item)}
                  className="text-left group bg-white border border-stone-200 rounded-xl overflow-hidden hover:border-stone-400 transition-colors"
                >
                  <div className="aspect-[4/3] overflow-hidden bg-stone-100">
                    <SafeImage
                      src={item.imageUrl}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <div className="p-4">
                    <p className="text-xs text-[#9A6B2F] font-medium">{item.categoryName}</p>
                    <h2 className="text-base font-semibold text-[#1A1D20] mt-0.5">{item.title}</h2>
                    {item.description && (
                      <p className="text-xs text-stone-600 mt-1 line-clamp-2">{item.description}</p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {lightboxItem && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setLightboxItem(null)}
        >
          <div
            className="max-w-4xl w-full bg-white rounded-xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-stone-200">
              <div>
                <p className="text-xs text-stone-500">{lightboxItem.categoryName}</p>
                <h3 className="font-display text-lg font-semibold text-[#1A1D20]">
                  {lightboxItem.title}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close lightbox"
                onClick={() => setLightboxItem(null)}
                className="p-2 rounded-lg hover:bg-stone-100 text-stone-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-stone-950 max-h-[70vh] flex items-center justify-center">
              <SafeImage
                src={lightboxItem.imageUrl}
                alt={lightboxItem.title}
                className="max-h-[70vh] w-auto object-contain"
              />
            </div>
            {lightboxItem.description && (
              <p className="px-5 py-4 text-sm text-stone-700">{lightboxItem.description}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function NewsEventsPage() {
  const { settings, newsArticles, events } = useSchoolData();
  const [selectedArticle, setSelectedArticle] = useState<NewsArticle | null>(null);

  return (
    <div>
      <SeoHead pageKey="news-events" defaultTitle={`News & Events | ${settings.schoolName}`} />
      <section className="bg-[#121D2F] text-white py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h1 className="font-display text-3xl sm:text-5xl font-semibold">News &amp; Events</h1>
        </div>
      </section>

      <section className="py-14 sm:py-16 bg-[#FAF9F6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-7 space-y-6">
            <h2 className="font-display text-2xl font-semibold text-[#1A1D20]">School News</h2>
            {newsArticles.map((article) => (
              <article
                key={article.id}
                className="bg-white border border-stone-200 rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-12"
              >
                <div className="sm:col-span-4 aspect-[4/3] sm:aspect-auto bg-stone-100">
                  <SafeImage src={article.imageUrl} alt={article.title} />
                </div>
                <div className="sm:col-span-8 p-6 space-y-2">
                  <p className="text-xs font-mono text-stone-500 tabular-nums">
                    {article.publishedDate}
                  </p>
                  <h3 className="font-display text-xl font-semibold text-[#1A1D20]">
                    {article.title}
                  </h3>
                  <p className="text-sm text-stone-600 leading-relaxed">{article.summary}</p>
                  <button
                    type="button"
                    onClick={() => setSelectedArticle(article)}
                    className="pt-1 text-xs font-semibold text-[#162C4E] hover:underline underline-offset-4"
                  >
                    Read Full Article &rarr;
                  </button>
                </div>
              </article>
            ))}
          </div>

          <div className="lg:col-span-5 space-y-6">
            <h2 className="font-display text-2xl font-semibold text-[#1A1D20]">Events Calendar</h2>
            <div className="space-y-4">
              {events.map((evt) => (
                <div key={evt.id} className="bg-white border border-stone-200 rounded-xl p-5 space-y-2">
                  <div className="flex items-center justify-between text-xs text-stone-500">
                    <span className="capitalize font-semibold text-[#9A6B2F]">
                      {evt.eventStatus}
                    </span>
                    <span className="font-mono tabular-nums">{evt.eventDate}</span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-[#1A1D20]">{evt.title}</h3>
                  {evt.location && (
                    <p className="text-xs text-stone-500 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{evt.location}</span>
                    </p>
                  )}
                  <p className="text-sm text-stone-600 leading-relaxed">{evt.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {selectedArticle && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setSelectedArticle(null)}
        >
          <div
            className="max-w-2xl w-full bg-white rounded-xl border border-stone-200 overflow-hidden max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="aspect-[16/9] bg-stone-100">
              <SafeImage src={selectedArticle.imageUrl} alt={selectedArticle.title} />
            </div>
            <div className="p-6 sm:p-8 space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-mono text-stone-500 tabular-nums">
                  {selectedArticle.publishedDate}
                </p>
                <button
                  type="button"
                  onClick={() => setSelectedArticle(null)}
                  className="p-1.5 rounded-lg hover:bg-stone-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <h2 className="font-display text-2xl font-semibold text-[#1A1D20]">
                {selectedArticle.title}
              </h2>
              <p className="text-sm sm:text-base text-stone-700 leading-relaxed whitespace-pre-line">
                {selectedArticle.content}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function NoticesPage() {
  const { settings, notices } = useSchoolData();
  const [catFilter, setCatFilter] = useState('all');

  const categories = Array.from(new Set(notices.map((n) => n.category || 'General')));
  const visible =
    catFilter === 'all'
      ? notices
      : notices.filter((n) => (n.category || 'General') === catFilter);

  return (
    <div>
      <SeoHead pageKey="notices" defaultTitle={`Notices & Announcements | ${settings.schoolName}`} />
      <section className="bg-[#121D2F] text-white py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h1 className="font-display text-3xl sm:text-5xl font-semibold">
            Notices &amp; Official Circulars
          </h1>
        </div>
      </section>

      <section className="py-14 sm:py-16 bg-[#FAF9F6]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-wrap gap-1 p-1 bg-stone-200/70 rounded-lg w-fit">
            <button
              type="button"
              onClick={() => setCatFilter('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                catFilter === 'all' ? 'bg-white text-[#1A1D20] shadow-sm' : 'text-stone-600'
              }`}
            >
              All Notices
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                  catFilter === cat ? 'bg-white text-[#1A1D20] shadow-sm' : 'text-stone-600'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="space-y-4">
            {visible.map((notice) => (
              <div
                key={notice.id}
                className="bg-white border border-stone-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                    <span className="font-semibold text-[#9A6B2F]">
                      {notice.category || 'Circular'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">Issued: {notice.noticeDate}</span>
                    {notice.expiryDate && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">Valid till: {notice.expiryDate}</span>
                      </>
                    )}
                  </div>
                  <h2 className="font-display text-xl font-semibold text-[#1A1D20]">
                    {notice.title}
                  </h2>
                  {notice.description && (
                    <p className="text-sm text-stone-600">{notice.description}</p>
                  )}
                </div>

                {sanitizeExternalUrl(notice.pdfUrl) && (
                  <a
                    href={`${sanitizeExternalUrl(notice.pdfUrl)}?download=1`}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg hover:opacity-90 whitespace-nowrap shrink-0"
                  >
                    <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Download PDF</span>
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export function AchievementsPage() {
  const { settings, achievements } = useSchoolData();

  return (
    <div>
      <SeoHead pageKey="achievements" defaultTitle={`Achievements | ${settings.schoolName}`} />
      <section className="bg-[#121D2F] text-white py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h1 className="font-display text-3xl sm:text-5xl font-semibold">
            School &amp; Student Achievements
          </h1>
        </div>
      </section>
      <section className="py-14 sm:py-16 bg-[#FAF9F6]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 gap-6">
          {achievements.map((ach) => (
            <div key={ach.id} className="bg-white border border-stone-200 rounded-xl p-6 space-y-2">
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span className="font-semibold text-[#9A6B2F]">{ach.category}</span>
                <span className="font-mono tabular-nums">{ach.year}</span>
              </div>
              {ach.metric && (
                <p className="font-display text-2xl font-semibold text-[#162C4E] tabular-nums">
                  {ach.metric}
                </p>
              )}
              <h2 className="font-display text-xl font-semibold text-[#1A1D20]">{ach.title}</h2>
              <p className="text-sm text-stone-600 leading-relaxed">{ach.description}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function MandatoryDisclosurePage() {
  const { settings, publicDocuments } = useSchoolData();
  const docs = publicDocuments.filter(
    (d) => d.publicAccess && (d.section === 'disclosure' || d.section === 'both'),
  );

  return (
    <div>
      <SeoHead
        pageKey="mandatory-disclosure"
        defaultTitle={`Mandatory Public Disclosure | ${settings.schoolName}`}
      />
      <section className="bg-[#121D2F] text-white py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E6C088] mb-2">
            Regulatory Transparency
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-semibold">
            Mandatory Public Disclosure
          </h1>
        </div>
      </section>
      <section className="py-14 sm:py-16 bg-[#FAF9F6]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8">
            <h2 className="font-display text-2xl font-semibold text-[#1A1D20] mb-4">
              General Institution Particulars
            </h2>
            <dl className="divide-y divide-stone-200 text-sm">
              <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <dt className="font-semibold text-stone-600">Name of School</dt>
                <dd className="sm:col-span-2 text-[#1A1D20]">{settings.schoolName}</dd>
              </div>
              <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <dt className="font-semibold text-stone-600">Affiliation / Board</dt>
                <dd className="sm:col-span-2 text-[#1A1D20]">
                  {settings.board} ({settings.affiliationCode})
                </dd>
              </div>
              <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <dt className="font-semibold text-stone-600">Campus Address</dt>
                <dd className="sm:col-span-2 text-[#1A1D20]">{settings.address}</dd>
              </div>
              <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <dt className="font-semibold text-stone-600">Official Contact</dt>
                <dd className="sm:col-span-2 text-[#1A1D20] tabular-nums">
                  {settings.phone} · {settings.email}
                </dd>
              </div>
            </dl>
          </div>

          <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-4">
            <h2 className="font-display text-2xl font-semibold text-[#1A1D20]">
              Verified Disclosure Certificates &amp; Records
            </h2>
            <div className="divide-y divide-stone-200">
              {docs.map((docItem) => (
                <div
                  key={docItem.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <p className="text-xs text-[#9A6B2F] font-semibold">
                      {docItem.category} · {docItem.publishedDate}
                    </p>
                    <h3 className="text-base font-semibold text-[#1A1D20] mt-0.5">{docItem.title}</h3>
                    <p className="text-sm text-stone-600 mt-0.5">{docItem.description}</p>
                  </div>
                  {sanitizeExternalUrl(docItem.pdfUrl) && (
                    <a
                      href={`${sanitizeExternalUrl(docItem.pdfUrl)}?download=1`}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#162C4E] text-white rounded-lg whitespace-nowrap shrink-0"
                    >
                      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Download PDF</span>
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export function DownloadsPage() {
  const { settings, publicDocuments } = useSchoolData();
  const docs = publicDocuments.filter(
    (d) => d.publicAccess && (d.section === 'downloads' || d.section === 'both'),
  );

  return (
    <div>
      <SeoHead pageKey="downloads" defaultTitle={`Downloads | ${settings.schoolName}`} />
      <section className="bg-[#121D2F] text-white py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h1 className="font-display text-3xl sm:text-5xl font-semibold">
            School Downloads &amp; Documents
          </h1>
        </div>
      </section>
      <section className="py-14 sm:py-16 bg-[#FAF9F6]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          {docs.map((docItem) => (
            <div
              key={docItem.id}
              className="bg-white border border-stone-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div>
                <p className="text-xs text-[#9A6B2F] font-semibold">
                  {docItem.category} · {docItem.publishedDate}
                </p>
                <h2 className="font-display text-xl font-semibold text-[#1A1D20] mt-0.5">
                  {docItem.title}
                </h2>
                <p className="text-sm text-stone-600 mt-1">{docItem.description}</p>
              </div>
              {sanitizeExternalUrl(docItem.pdfUrl) && (
                <a
                  href={`${sanitizeExternalUrl(docItem.pdfUrl)}?download=1`}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#162C4E] text-white rounded-lg whitespace-nowrap shrink-0"
                >
                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download PDF</span>
                </a>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function ContactPage() {
  const { settings } = useSchoolData();
  const whatsappClean = (settings.whatsappNumber || '').replace(/[^0-9]/g, '');

  return (
    <div>
      <SeoHead pageKey="contact" defaultTitle={`Contact Us | ${settings.schoolName}`} />
      <section className="bg-[#121D2F] text-white py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h1 className="font-display text-3xl sm:text-5xl font-semibold">Contact Us</h1>
          <p className="mt-3 text-base text-stone-300 max-w-2xl">
            Reach our admissions, transport, and administrative offices.
          </p>
        </div>
      </section>

      <section className="py-14 sm:py-16 bg-[#FAF9F6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4 text-sm text-stone-700">
              <h2 className="font-display text-2xl font-semibold text-[#1A1D20]">
                Campus Office Details
              </h2>
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-[#162C4E] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{settings.address}</span>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="w-5 h-5 text-[#162C4E] shrink-0" aria-hidden="true" />
                <span className="tabular-nums">{settings.phone}</span>
              </div>
              <div className="flex items-center gap-3">
                <Mail className="w-5 h-5 text-[#162C4E] shrink-0" aria-hidden="true" />
                <span>{settings.email}</span>
              </div>
              <div className="flex items-center gap-3">
                <Clock className="w-5 h-5 text-[#162C4E] shrink-0" aria-hidden="true" />
                <span>{settings.officeHours}</span>
              </div>

              {whatsappClean && (
                <a
                  href={`https://wa.me/${whatsappClean}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-emerald-950 bg-emerald-100 border border-emerald-300 rounded-lg"
                >
                  <MessageSquare className="w-4 h-4" aria-hidden="true" />
                  <span>WhatsApp School Desk</span>
                </a>
              )}
            </div>

            {sanitizeEmbedMapUrl(settings.googleMapsUrl) && (
              <div className="rounded-xl overflow-hidden border border-stone-200 h-64 bg-white">
                <iframe
                  title="School Location Map"
                  src={sanitizeEmbedMapUrl(settings.googleMapsUrl)!}
                  className="w-full h-full border-0"
                  loading="lazy"
                />
              </div>
            )}
          </div>

          <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 sm:p-8">
            <h2 className="font-display text-2xl font-semibold text-[#1A1D20] mb-2">
              Submit a Contact Enquiry
            </h2>
            <p className="text-sm text-stone-600 mb-6">
              All messages are logged directly to our administration dashboard with a tracking
              reference ID.
            </p>
            <ContactEnquiryForm />
          </div>
        </div>
      </section>
    </div>
  );
}

export function CustomDynamicPage() {
  const { slug } = useParams<{ slug: string }>();
  const { settings, websitePages, websiteSections } = useSchoolData();

  const page = websitePages.find((p) => p.slug === slug && p.status === 'published');
  if (!page) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-3xl font-semibold text-[#1A1D20]">Page Not Found</h1>
        <p className="text-sm text-stone-600 mt-2">
          The requested page is either unpublished or does not exist.
        </p>
        <Link
          to="/"
          className="mt-6 inline-block px-5 py-2.5 text-sm font-semibold bg-[#162C4E] text-white rounded-lg"
        >
          Return Home
        </Link>
      </div>
    );
  }

  const sections = websiteSections
    .filter((s) => s.pageId === page.id && s.published)
    .sort((a, b) => a.sectionOrder - b.sectionOrder);

  return (
    <div>
      <SeoHead
        pageKey={page.slug}
        defaultTitle={`${page.title} | ${settings.schoolName}`}
        defaultDescription={page.subtitle}
      />
      <section className="bg-[#121D2F] text-white py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h1 className="font-display text-3xl sm:text-5xl font-semibold">{page.title}</h1>
          {page.subtitle && <p className="mt-3 text-base text-stone-300 max-w-2xl">{page.subtitle}</p>}
        </div>
      </section>

      <section className="py-14 sm:py-16 bg-[#FAF9F6]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          {sections.map((sec) => (
            <div key={sec.id} className="bg-white border border-stone-200 rounded-xl p-6 sm:p-10">
              {sec.layout === 'image-left' || sec.layout === 'image-right' ? (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
                  {sec.layout === 'image-left' && sec.imageUrl && (
                    <div className="md:col-span-5 aspect-[4/3] rounded-lg overflow-hidden border border-stone-200">
                      <SafeImage src={sec.imageUrl} alt={sec.heading} />
                    </div>
                  )}
                  <div className={sec.imageUrl ? 'md:col-span-7 space-y-4' : 'md:col-span-12 space-y-4'}>
                    <h2 className="font-display text-2xl font-semibold text-[#1A1D20]">
                      {sec.heading}
                    </h2>
                    <p className="text-base text-stone-700 leading-relaxed whitespace-pre-line">
                      {sec.body}
                    </p>
                    {sec.ctaText && sec.ctaLink && (
                      <Link
                        to={sanitizeInternalPath(sec.ctaLink)}
                        className="inline-block px-5 py-2.5 text-sm font-semibold bg-[#162C4E] text-white rounded-lg"
                      >
                        {sec.ctaText}
                      </Link>
                    )}
                  </div>
                  {sec.layout === 'image-right' && sec.imageUrl && (
                    <div className="md:col-span-5 aspect-[4/3] rounded-lg overflow-hidden border border-stone-200">
                      <SafeImage src={sec.imageUrl} alt={sec.heading} />
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <h2 className="font-display text-2xl font-semibold text-[#1A1D20]">{sec.heading}</h2>
                  <p className="text-base text-stone-700 leading-relaxed whitespace-pre-line">
                    {sec.body}
                  </p>
                  {sec.ctaText && sec.ctaLink && (
                    <Link
                      to={sanitizeInternalPath(sec.ctaLink)}
                      className="inline-block px-5 py-2.5 text-sm font-semibold bg-[#162C4E] text-white rounded-lg"
                    >
                      {sec.ctaText}
                    </Link>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
