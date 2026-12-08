import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, FileText } from 'lucide-react';
import { useSchoolData } from '../../context/SchoolDataContext';
import { SeoHead } from '../../components/common/SeoHead';
import { sanitizeExternalUrl } from '../../lib/urlSafety';

function AcademicSubNav({ current }: { current: string }) {
  const links = [
    { to: '/academics', label: 'Academic Overview' },
    { to: '/classes-offered', label: 'Classes & Subjects' },
    { to: '/curriculum', label: 'Curriculum & Methodology' },
    { to: '/academic-calendar', label: 'Academic Calendar' },
  ];
  return (
    <div className="bg-white border-b border-stone-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center gap-6 overflow-x-auto">
        {links.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className={`py-3.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
              current === item.to
                ? 'border-[#162C4E] text-[#162C4E] font-semibold'
                : 'border-transparent text-stone-600 hover:text-[#1A1D20]'
            }`}
          >
            {item.label}
          </Link>
        ))}
      </div>
    </div>
  );
}

export function AcademicOverviewPage() {
  const { settings, programs } = useSchoolData();

  return (
    <div>
      <SeoHead pageKey="academics" defaultTitle={`Academics | ${settings.schoolName}`} />
      <section className="bg-[#121D2F] text-white py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E6C088] mb-2">
            {settings.board} · Session {settings.currentAcademicYear}
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-semibold">Academic Overview</h1>
          <p className="mt-3 text-base text-stone-300 max-w-2xl">
            Structured intellectual progression from foundational literacy to pre-university scholarship.
          </p>
        </div>
      </section>
      <AcademicSubNav current="/academics" />
      <section className="py-14 sm:py-16 bg-[#FAF9F6]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          {programs.map((prog, index) => (
            <div
              key={prog.id}
              className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6"
            >
              <div className="lg:col-span-4">
                <p className="font-mono text-xs text-stone-400 tabular-nums mb-1">
                  0{index + 1} · {prog.gradeRange}
                </p>
                <h2 className="font-display text-2xl font-semibold text-[#1A1D20]">{prog.name}</h2>
                <p className="text-xs text-[#9A6B2F] font-medium mt-1">Age Group: {prog.ageGroup}</p>
              </div>
              <div className="lg:col-span-8 space-y-3">
                <p className="text-base text-stone-700 leading-relaxed">{prog.description}</p>
                {prog.methodology && (
                  <p className="text-sm text-stone-600">
                    <span className="font-semibold text-stone-800">Teaching Methodology:</span>{' '}
                    {prog.methodology}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function ClassesOfferedPage() {
  const { settings, classes } = useSchoolData();

  return (
    <div>
      <SeoHead
        pageKey="classes-offered"
        defaultTitle={`Classes Offered & Subjects | ${settings.schoolName}`}
      />
      <section className="bg-[#121D2F] text-white py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E6C088] mb-2">
            Class &amp; Subject Architecture
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-semibold">Classes Offered</h1>
        </div>
      </section>
      <AcademicSubNav current="/classes-offered" />
      <section className="py-14 sm:py-16 bg-[#FAF9F6]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          {classes.map((cls) => (
            <div key={cls.id} className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-stone-200">
                <div>
                  <p className="text-xs text-[#9A6B2F] font-semibold uppercase tracking-wider">
                    {cls.programName}
                  </p>
                  <h2 className="font-display text-2xl font-semibold text-[#1A1D20] mt-0.5">
                    {cls.className}
                  </h2>
                </div>
                <p className="text-xs font-mono text-stone-500">
                  Sections: {cls.sections.join(', ')}
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-5">
                <div className="md:col-span-5">
                  <p className="text-xs font-semibold text-stone-500 uppercase tracking-wider mb-2">
                    Core Subjects
                  </p>
                  <ul className="space-y-1.5 text-sm text-stone-700">
                    {cls.subjects.map((sub, i) => (
                      <li key={i}>· {sub}</li>
                    ))}
                  </ul>
                </div>
                <div className="md:col-span-7 space-y-3">
                  <div>
                    <p className="text-xs font-semibold text-stone-500 uppercase tracking-wider mb-1">
                      Curriculum Focus
                    </p>
                    <p className="text-sm text-stone-700 leading-relaxed">{cls.curriculumSummary}</p>
                  </div>
                  {cls.examinationInfo && (
                    <div>
                      <p className="text-xs font-semibold text-stone-500 uppercase tracking-wider mb-1">
                        Assessment &amp; Examinations
                      </p>
                      <p className="text-sm text-stone-600">{cls.examinationInfo}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function CurriculumPage() {
  const { settings, programs, classes } = useSchoolData();

  return (
    <div>
      <SeoHead pageKey="curriculum" defaultTitle={`Curriculum & Pedagogy | ${settings.schoolName}`} />
      <section className="bg-[#121D2F] text-white py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E6C088] mb-2">
            {settings.board}
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-semibold">
            Curriculum &amp; Teaching Methodology
          </h1>
        </div>
      </section>
      <AcademicSubNav current="/curriculum" />
      <section className="py-14 sm:py-16 bg-[#FAF9F6]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-4">
            <h2 className="font-display text-2xl font-semibold text-[#1A1D20]">
              Balanced Academic &amp; Assessment Design
            </h2>
            <p className="text-base text-stone-700 leading-relaxed">
              Our curriculum framework follows {settings.board} guidelines, integrating conceptual
              clarity, bilingual fluency, laboratory experimentation, computational thinking, and
              continuous diagnostic feedback rather than rote memorization.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {programs.map((p) => (
              <div key={p.id} className="bg-white border border-stone-200 rounded-xl p-6 space-y-2">
                <p className="text-xs text-stone-500">{p.gradeRange}</p>
                <h3 className="font-display text-xl font-semibold text-[#1A1D20]">{p.name}</h3>
                <p className="text-sm text-stone-700 leading-relaxed">{p.methodology || p.description}</p>
              </div>
            ))}
          </div>

          <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8">
            <h3 className="font-display text-xl font-semibold text-[#1A1D20] mb-4">
              Examination &amp; Progression Overview
            </h3>
            <div className="divide-y divide-stone-200">
              {classes.map((c) => (
                <div key={c.id} className="py-3 flex flex-col sm:flex-row sm:justify-between gap-2">
                  <span className="text-sm font-semibold text-[#1A1D20]">{c.className}</span>
                  <span className="text-sm text-stone-600">{c.examinationInfo}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export function AcademicCalendarPage() {
  const { settings, events, publicDocuments, academicYears } = useSchoolData();
  const calendarDocs = publicDocuments.filter(
    (d) =>
      d.publicAccess &&
      (d.category.toLowerCase().includes('calendar') ||
        d.title.toLowerCase().includes('calendar')),
  );

  return (
    <div>
      <SeoHead pageKey="academic-calendar" defaultTitle={`Academic Calendar | ${settings.schoolName}`} />
      <section className="bg-[#121D2F] text-white py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E6C088] mb-2">
            Session {settings.currentAcademicYear}
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-semibold">Academic Calendar</h1>
        </div>
      </section>
      <AcademicSubNav current="/academic-calendar" />
      <section className="py-14 sm:py-16 bg-[#FAF9F6]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          {academicYears.map((ay) => (
            <div
              key={ay.id}
              className="bg-white border border-stone-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4"
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#9A6B2F]">
                  Active Academic Session
                </p>
                <h2 className="font-display text-2xl font-semibold text-[#1A1D20] mt-1">
                  Academic Year {ay.label}
                </h2>
              </div>
              <p className="font-mono text-sm text-stone-600 tabular-nums">
                {ay.startDate} to {ay.endDate}
              </p>
            </div>
          ))}

          {calendarDocs.length > 0 && (
            <div className="bg-white border border-stone-200 rounded-xl p-6">
              <h3 className="font-display text-xl font-semibold text-[#1A1D20] mb-4">
                Downloadable Calendar Documents
              </h3>
              <div className="space-y-3">
                {calendarDocs.map((docItem) => (
                  <div
                    key={docItem.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-[#FAF9F6] border border-stone-200 rounded-lg"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#1A1D20]">{docItem.title}</p>
                      <p className="text-xs text-stone-600 mt-0.5">{docItem.description}</p>
                    </div>
                    {sanitizeExternalUrl(docItem.pdfUrl) && (
                      <a
                        href={`${sanitizeExternalUrl(docItem.pdfUrl)}?download=1`}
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
          )}

          <div className="bg-white border border-stone-200 rounded-xl p-6">
            <h3 className="font-display text-xl font-semibold text-[#1A1D20] mb-4">
              Scheduled School Events &amp; Key Dates
            </h3>
            <div className="divide-y divide-stone-200">
              {events.map((evt) => (
                <div key={evt.id} className="py-4 flex items-start gap-4">
                  <Calendar className="w-5 h-5 text-[#9A6B2F] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold text-[#1A1D20]">{evt.title}</h4>
                      <span className="font-mono text-xs text-stone-500 tabular-nums">
                        {evt.eventDate} · {evt.eventStatus}
                      </span>
                    </div>
                    <p className="text-sm text-stone-600 mt-1">{evt.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
