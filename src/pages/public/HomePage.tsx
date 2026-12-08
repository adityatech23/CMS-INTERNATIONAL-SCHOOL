import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileText,
  GraduationCap,
  Mail,
  MapPin,
  MessageSquare,
  MonitorPlay,
  Phone,
  Clock,
  Trophy,
} from 'lucide-react';
import { useSchoolData } from '../../context/SchoolDataContext';
import { SafeImage } from '../../components/common/SafeImage';
import { SeoHead } from '../../components/common/SeoHead';
import { ContactEnquiryForm } from '../../components/public/ContactEnquiryForm';
import { sanitizeEmbedMapUrl, sanitizeExternalUrl, sanitizeInternalPath } from '../../lib/urlSafety';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  GraduationCap,
  Building2,
  BookOpenCheck,
  MonitorPlay,
  Trophy,
  Compass,
};

export function HomePage() {
  const {
    settings,
    homepage,
    messages,
    programs,
    facilities,
    achievements,
    newsArticles,
    events,
    notices,
    galleries,
    galleryCategories,
  } = useSchoolData();

  const activeSlides = homepage.heroSlides.filter((s) => s.active);
  const [slideIdx, setSlideIdx] = useState(0);
  const [galleryFilter, setGalleryFilter] = useState('all');

  const currentSlide = activeSlides[slideIdx % Math.max(activeSlides.length, 1)] || homepage.heroSlides[0];
  const principalMsg = messages.find((m) => m.type === 'principal');
  const approvedTestimonials = (homepage.testimonials || []).filter((t) => t.approved);

  const visibleGallery =
    galleryFilter === 'all'
      ? galleries.slice(0, 6)
      : galleries.filter((g) => g.categoryId === galleryFilter).slice(0, 6);

  const primaryColor = settings.primaryColor || '#162C4E';
  const whatsappClean = (settings.whatsappNumber || '').replace(/[^0-9]/g, '');

  return (
    <div>
      <SeoHead
        pageKey="home"
        defaultTitle={settings.websiteTitle || settings.schoolName}
        defaultDescription={settings.description}
      />

      {/* Operational Announcement Ribbon */}
      {settings.admissionAnnouncement && (
        <div className="bg-[#121D2F] text-stone-200 border-b border-stone-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <p className="font-medium">{settings.admissionAnnouncement}</p>
            <div className="flex items-center gap-4 text-stone-300 tabular-nums">
              <span className="hidden sm:inline">{settings.board}</span>
              <Link to="/admissions" className="text-[#E6C088] font-semibold hover:underline whitespace-nowrap">
                Admission Details &rarr;
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Section 2: Hero Banner */}
      {currentSlide && (
        <section className="relative overflow-hidden bg-[#121D2F]">
          <div className="relative min-h-[540px] lg:min-h-[620px] flex items-end">
            <div className="absolute inset-0">
              <SafeImage
                src={currentSlide.imageUrl}
                alt={currentSlide.heading}
                eager
                className="w-full h-full object-cover"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-[#0D1624]/90 via-[#0D1624]/55 to-[#0D1624]/25"
                aria-hidden="true"
              />
            </div>

            <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
              <div className="max-w-3xl">
                {currentSlide.badge && (
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E6C088] mb-3">
                    {currentSlide.badge} · Est. {settings.establishedYear}
                  </p>
                )}
                <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold text-white leading-[1.1] tracking-tight text-balance">
                  {currentSlide.heading}
                </h1>
                <p className="mt-4 text-base sm:text-lg text-stone-200 leading-relaxed max-w-2xl">
                  {currentSlide.description}
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <Link
                    to={sanitizeInternalPath(currentSlide.ctaLink, '/admissions')}
                    className="px-6 py-3 text-sm font-semibold text-[#121D2F] bg-[#E6C088] rounded-lg hover:bg-[#edd0a3] transition-colors whitespace-nowrap"
                  >
                    {currentSlide.ctaText || 'Apply Now'}
                  </Link>
                  <Link
                    to={sanitizeInternalPath(currentSlide.secondaryCtaLink, '/about')}
                    className="px-6 py-3 text-sm font-semibold text-white border border-white/40 rounded-lg hover:bg-white/10 transition-colors whitespace-nowrap"
                  >
                    {currentSlide.secondaryCtaText || 'Explore Our School'}
                  </Link>
                </div>
              </div>

              {activeSlides.length > 1 && (
                <div className="mt-8 flex items-center gap-3">
                  <button
                    type="button"
                    aria-label="Previous slide"
                    onClick={() =>
                      setSlideIdx((prev) => (prev - 1 + activeSlides.length) % activeSlides.length)
                    }
                    className="p-2 rounded-lg border border-white/30 text-white hover:bg-white/10 transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-mono text-stone-300 tabular-nums">
                    0{(slideIdx % activeSlides.length) + 1} / 0{activeSlides.length}
                  </span>
                  <button
                    type="button"
                    aria-label="Next slide"
                    onClick={() => setSlideIdx((prev) => (prev + 1) % activeSlides.length)}
                    className="p-2 rounded-lg border border-white/30 text-white hover:bg-white/10 transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Section 3: School Introduction */}
      <section className="py-16 sm:py-20 bg-[#FAF9F6] border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9A6B2F] mb-2">
              Established {settings.establishedYear} · {settings.board}
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#1A1D20] leading-tight text-balance">
              {homepage.introTitle}
            </h2>
          </div>
          <div className="lg:col-span-7 space-y-5">
            <p className="text-base text-stone-700 leading-relaxed">{homepage.introSummary}</p>
            {homepage.introPhilosophy && (
              <p className="text-base text-stone-600 leading-relaxed">{homepage.introPhilosophy}</p>
            )}
            <div className="pt-2 flex flex-wrap items-center gap-6">
              <Link
                to="/about"
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#162C4E] hover:underline underline-offset-4"
              >
                <span>Read More About Our Institution</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to="/vision-mission"
                className="text-sm font-medium text-stone-600 hover:text-[#162C4E]"
              >
                Vision & Mission
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Principal's Message */}
      {principalMsg && (
        <section className="py-16 sm:py-20 bg-white border-b border-stone-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-4">
              <div className="h-full min-h-[340px] max-h-[440px] rounded-xl overflow-hidden border border-stone-200 bg-stone-100">
                <SafeImage
                  src={principalMsg.photoUrl}
                  alt={principalMsg.personName || 'School Principal'}
                  className="w-full h-full object-cover object-top"
                />
              </div>
            </div>
            <div className="lg:col-span-8 flex flex-col justify-center space-y-4">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9A6B2F]">
                From the Principal&apos;s Desk
              </p>
              <h2 className="font-display text-3xl font-semibold text-[#1A1D20]">
                {principalMsg.personName}
              </h2>
              <p className="text-sm text-stone-600 font-medium">
                {principalMsg.designation}
                {principalMsg.qualification ? ` · ${principalMsg.qualification}` : ''}
              </p>
              <div className="border-t border-stone-200 pt-4">
                <p className="text-base text-stone-700 leading-relaxed whitespace-pre-line line-clamp-6">
                  {principalMsg.content}
                </p>
              </div>
              <div className="pt-2">
                <Link
                  to="/principal-message"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-[#162C4E] hover:underline underline-offset-4"
                >
                  <span>Read Full Message</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Section 5: Why Choose Our School */}
      <section className="py-16 sm:py-20 bg-[#F3F1EC] border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9A6B2F] mb-2">
              Institutional Pillars
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#1A1D20] text-balance">
              Why Families Choose {settings.shortName || settings.schoolName}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[...homepage.whyChooseCards]
              .sort((a, b) => a.displayOrder - b.displayOrder)
              .map((card, idx) => {
                const IconComp = ICON_MAP[card.iconName] || GraduationCap;
                return (
                  <div
                    key={card.id}
                    className="bg-white border border-stone-200 rounded-xl p-6 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <span className="font-mono text-xs font-semibold text-stone-400 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <IconComp className="w-5 h-5 text-[#162C4E]" aria-hidden="true" />
                      </div>
                      <h3 className="font-display text-xl font-semibold text-[#1A1D20] mb-2">
                        {card.title}
                      </h3>
                      <p className="text-sm text-stone-600 leading-relaxed">{card.description}</p>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      </section>

      {/* Section 6: Academic Programs Offered */}
      {programs.length > 0 && (
        <section className="py-16 sm:py-20 bg-white border-b border-stone-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9A6B2F] mb-2">
                  Curriculum Divisions · {settings.board}
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#1A1D20]">
                  Academic Programs
                </h2>
              </div>
              <Link
                to="/academics"
                className="text-sm font-semibold text-[#162C4E] hover:underline underline-offset-4 whitespace-nowrap"
              >
                Explore Curriculum &amp; Classes &rarr;
              </Link>
            </div>

            <div className="divide-y divide-stone-200 border-t border-b border-stone-200">
              {programs.map((prog) => (
                <div
                  key={prog.id}
                  className="py-6 grid grid-cols-1 lg:grid-cols-12 gap-4 items-baseline"
                >
                  <div className="lg:col-span-3">
                    <h3 className="font-display text-xl font-semibold text-[#1A1D20]">
                      {prog.name}
                    </h3>
                    <p className="text-xs text-stone-500 mt-1">
                      {prog.gradeRange} · {prog.ageGroup}
                    </p>
                  </div>
                  <p className="lg:col-span-7 text-sm text-stone-700 leading-relaxed">
                    {prog.description}
                  </p>
                  <div className="lg:col-span-2 lg:text-right">
                    <Link
                      to="/classes-offered"
                      className="text-xs font-semibold text-[#162C4E] hover:underline underline-offset-4"
                    >
                      View Subjects &rarr;
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Section 7: School Facilities */}
      <section className="py-16 sm:py-20 bg-[#FAF9F6] border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9A6B2F] mb-2">
                Campus Infrastructure
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#1A1D20]">
                Facilities Built for Discovery
              </h2>
            </div>
            <Link
              to="/facilities"
              className="text-sm font-semibold text-[#162C4E] hover:underline underline-offset-4 whitespace-nowrap"
            >
              View All Facilities &rarr;
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {facilities.slice(0, 8).map((fac) => (
              <Link
                key={fac.id}
                to={`/facilities/${fac.slug}`}
                className="group bg-white border border-stone-200 rounded-xl overflow-hidden hover:border-stone-400 transition-colors flex flex-col"
              >
                <div className="aspect-[4/3] overflow-hidden bg-stone-100">
                  <SafeImage
                    src={fac.featuredImage}
                    alt={fac.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#1A1D20]">
                      {fac.title}
                    </h3>
                    <p className="mt-1.5 text-xs text-stone-600 leading-relaxed line-clamp-3">
                      {fac.summary}
                    </p>
                  </div>
                  <span className="mt-4 text-xs font-semibold text-[#162C4E]">
                    Explore Facility &rarr;
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Section 8: Achievements */}
      {achievements.length > 0 && (
        <section className="py-16 sm:py-20 bg-[#121D2F] text-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#E6C088] mb-2">
                  Verified Distinctions
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold">
                  Academic &amp; Co-Curricular Achievements
                </h2>
              </div>
              <Link
                to="/achievements"
                className="text-sm font-semibold text-[#E6C088] hover:underline underline-offset-4 whitespace-nowrap"
              >
                All Honours &rarr;
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {achievements.slice(0, 4).map((ach) => (
                <div
                  key={ach.id}
                  className="border border-stone-700/80 bg-[#19263D] rounded-xl p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs text-stone-300 mb-3">
                      <span>{ach.category}</span>
                      <span className="font-mono tabular-nums">{ach.year}</span>
                    </div>
                    {ach.metric && (
                      <p className="font-display text-2xl font-semibold text-[#E6C088] tabular-nums mb-2">
                        {ach.metric}
                      </p>
                    )}
                    <h3 className="font-semibold text-base text-white mb-2">{ach.title}</h3>
                    <p className="text-xs text-stone-300 leading-relaxed">{ach.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Section 9: Latest News, Events & Notices */}
      <section className="py-16 sm:py-20 bg-white border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
            {/* Latest News */}
            <div className="lg:col-span-7 space-y-6">
              <div className="flex items-baseline justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9A6B2F] mb-1">
                    Campus Chronicle
                  </p>
                  <h2 className="font-display text-3xl font-semibold text-[#1A1D20]">
                    Latest News &amp; Events
                  </h2>
                </div>
                <Link
                  to="/news-events"
                  className="text-sm font-semibold text-[#162C4E] hover:underline underline-offset-4 whitespace-nowrap"
                >
                  All News &rarr;
                </Link>
              </div>

              <div className="space-y-6">
                {newsArticles.slice(0, 3).map((article) => (
                  <article
                    key={article.id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-5 border-b border-stone-200 pb-6"
                  >
                    <div className="sm:col-span-4 aspect-[4/3] rounded-lg overflow-hidden bg-stone-100 border border-stone-200">
                      <SafeImage src={article.imageUrl} alt={article.title} />
                    </div>
                    <div className="sm:col-span-8 flex flex-col justify-center">
                      <p className="text-xs text-stone-500 font-mono tabular-nums mb-1.5">
                        {article.publishedDate}
                      </p>
                      <h3 className="font-display text-xl font-semibold text-[#1A1D20]">
                        {article.title}
                      </h3>
                      <p className="text-sm text-stone-600 mt-1.5 line-clamp-2">
                        {article.summary}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </div>

            {/* Notices & Upcoming Events */}
            <div className="lg:col-span-5 space-y-8">
              <div className="bg-[#FAF9F6] border border-stone-200 rounded-xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-display text-xl font-semibold text-[#1A1D20]">
                    Official Notices
                  </h3>
                  <Link
                    to="/notices"
                    className="text-xs font-semibold text-[#162C4E] hover:underline underline-offset-4"
                  >
                    View All &rarr;
                  </Link>
                </div>
                <div className="divide-y divide-stone-200">
                  {notices.slice(0, 4).map((notice) => (
                    <div key={notice.id} className="py-3.5 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
                        <span>{notice.category || 'Circular'}</span>
                        <span className="font-mono tabular-nums">{notice.noticeDate}</span>
                      </div>
                      <p className="text-sm font-semibold text-[#1A1D20] mt-1">
                        {notice.title}
                      </p>
                      {sanitizeExternalUrl(notice.pdfUrl) && (
                        <a
                          href={`${sanitizeExternalUrl(notice.pdfUrl)}?download=1`}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#162C4E] hover:underline mt-1.5"
                        >
                          <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Download PDF Notice</span>
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-[#FAF9F6] border border-stone-200 rounded-xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-display text-xl font-semibold text-[#1A1D20]">
                    School Events
                  </h3>
                  <Link
                    to="/news-events"
                    className="text-xs font-semibold text-[#162C4E] hover:underline underline-offset-4"
                  >
                    Calendar &rarr;
                  </Link>
                </div>
                <div className="space-y-3.5">
                  {events.slice(0, 3).map((evt) => (
                    <div key={evt.id} className="flex items-start gap-3">
                      <Calendar className="w-4 h-4 text-[#9A6B2F] mt-1 shrink-0" aria-hidden="true" />
                      <div>
                        <p className="text-sm font-semibold text-[#1A1D20]">{evt.title}</p>
                        <p className="text-xs text-stone-500 tabular-nums">
                          {evt.eventDate} · {evt.location} ·{' '}
                          <span className="capitalize">{evt.eventStatus}</span>
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 10: Gallery Preview */}
      <section className="py-16 sm:py-20 bg-[#FAF9F6] border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9A6B2F] mb-1">
                Visual Archive
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#1A1D20]">
                Campus Life in Photographs
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => setGalleryFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  galleryFilter === 'all'
                    ? 'bg-white text-[#1A1D20] shadow-sm'
                    : 'text-stone-600 hover:text-[#1A1D20]'
                }`}
              >
                All
              </button>
              {galleryCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setGalleryFilter(cat.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    galleryFilter === cat.id
                      ? 'bg-white text-[#1A1D20] shadow-sm'
                      : 'text-stone-600 hover:text-[#1A1D20]'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {visibleGallery.map((item) => (
              <Link
                key={item.id}
                to="/gallery"
                className="group bg-white border border-stone-200 rounded-xl overflow-hidden"
              >
                <div className="aspect-[4/3] overflow-hidden bg-stone-100">
                  <SafeImage
                    src={item.imageUrl}
                    alt={item.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="p-4">
                  <p className="text-xs text-stone-500">{item.categoryName}</p>
                  <h3 className="text-sm font-semibold text-[#1A1D20] mt-0.5">{item.title}</h3>
                </div>
              </Link>
            ))}
          </div>

          <div className="mt-8 text-center">
            <Link
              to="/gallery"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#162C4E] border border-[#162C4E] rounded-lg hover:bg-[#162C4E] hover:text-white transition-colors"
            >
              <span>View Full School Gallery</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* Section 11: Admission CTA */}
      <section className="py-16 sm:py-20 bg-[#162C4E] text-white" style={{ backgroundColor: primaryColor }}>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E6C088]">
            Admissions · Academic Session {settings.currentAcademicYear}
          </p>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold leading-tight text-balance">
            {homepage.admissionCtaHeadline}
          </h2>
          <p className="text-base text-stone-200 max-w-2xl mx-auto leading-relaxed">
            {homepage.admissionCtaSubtext}
          </p>
          <div className="pt-3 flex flex-wrap items-center justify-center gap-4">
            <Link
              to="/admissions"
              className="px-6 py-3 text-sm font-semibold bg-[#E6C088] text-[#121D2F] rounded-lg hover:bg-[#edd0a3] transition-colors whitespace-nowrap"
            >
              Apply for Admission
            </Link>
            <Link
              to="/admissions#enquiry-form"
              className="px-6 py-3 text-sm font-semibold text-white border border-white/40 rounded-lg hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              Enquire Now
            </Link>
          </div>
        </div>
      </section>

      {/* Section 12: Parent Testimonials (Rendered ONLY when approved testimonials exist) */}
      {approvedTestimonials.length > 0 && (
        <section className="py-16 sm:py-20 bg-white border-b border-stone-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="mb-10">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9A6B2F] mb-1">
                Parent Voices
              </p>
              <h2 className="font-display text-3xl font-semibold text-[#1A1D20]">
                Approved Parent Testimonials
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {approvedTestimonials.map((item) => (
                <blockquote
                  key={item.id}
                  className="bg-[#FAF9F6] border border-stone-200 rounded-xl p-6 flex flex-col justify-between"
                >
                  <p className="text-sm text-stone-700 leading-relaxed italic">
                    &ldquo;{item.quote}&rdquo;
                  </p>
                  <footer className="mt-5 pt-4 border-t border-stone-200 flex items-center gap-3">
                    {item.photoUrl && (
                      <img
                        src={item.photoUrl}
                        alt={item.parentName}
                        className="w-10 h-10 rounded-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    )}
                    <div>
                      <p className="text-sm font-semibold text-[#1A1D20]">{item.parentName}</p>
                      {item.studentClass && (
                        <p className="text-xs text-stone-500">Parent · {item.studentClass}</p>
                      )}
                    </div>
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Section 13: Contact Section */}
      <section className="py-16 sm:py-20 bg-[#FAF9F6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5 space-y-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9A6B2F] mb-1">
                Visit &amp; Connect
              </p>
              <h2 className="font-display text-3xl font-semibold text-[#1A1D20]">
                Contact Admissions &amp; Administration
              </h2>
            </div>

            <div className="space-y-4 text-sm text-stone-700">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-[#162C4E] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{settings.address}</span>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="w-5 h-5 text-[#162C4E] shrink-0" aria-hidden="true" />
                <a href={`tel:${settings.phone}`} className="tabular-nums hover:underline">
                  {settings.phone}
                </a>
              </div>
              <div className="flex items-center gap-3">
                <Mail className="w-5 h-5 text-[#162C4E] shrink-0" aria-hidden="true" />
                <a href={`mailto:${settings.email}`} className="hover:underline">
                  {settings.email}
                </a>
              </div>
              <div className="flex items-center gap-3">
                <Clock className="w-5 h-5 text-[#162C4E] shrink-0" aria-hidden="true" />
                <span>{settings.officeHours}</span>
              </div>
            </div>

            {whatsappClean && (
              <a
                href={`https://wa.me/${whatsappClean}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-emerald-950 bg-emerald-100 border border-emerald-300 rounded-lg hover:bg-emerald-200/80 transition-colors"
              >
                <MessageSquare className="w-4 h-4" aria-hidden="true" />
                <span>Chat on WhatsApp</span>
              </a>
            )}

            {sanitizeEmbedMapUrl(settings.googleMapsUrl) && (
              <div className="rounded-xl overflow-hidden border border-stone-200 h-56 bg-stone-100">
                <iframe
                  title="School Campus Map"
                  src={sanitizeEmbedMapUrl(settings.googleMapsUrl)!}
                  className="w-full h-full border-0"
                  loading="lazy"
                />
              </div>
            )}
          </div>

          <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 sm:p-8">
            <h3 className="font-display text-2xl font-semibold text-[#1A1D20] mb-2">
              Send an Enquiry
            </h3>
            <p className="text-sm text-stone-600 mb-6">
              Submit your questions regarding admissions, campus tours, transport routes, or general
              administration.
            </p>
            <ContactEnquiryForm />
          </div>
        </div>
      </section>
    </div>
  );
}
