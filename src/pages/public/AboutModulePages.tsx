import React from 'react';
import { Link } from 'react-router-dom';
import { useSchoolData } from '../../context/SchoolDataContext';
import { SafeImage } from '../../components/common/SafeImage';
import { SeoHead } from '../../components/common/SeoHead';

function PageBanner({ kicker, title, subtitle }: { kicker: string; title: string; subtitle?: string }) {
  return (
    <section className="bg-[#121D2F] text-white py-14 sm:py-16 border-b border-stone-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E6C088] mb-2">
          {kicker}
        </p>
        <h1 className="font-display text-3xl sm:text-5xl font-semibold text-balance">{title}</h1>
        {subtitle && (
          <p className="mt-3 text-base text-stone-300 max-w-2xl leading-relaxed">{subtitle}</p>
        )}
      </div>
    </section>
  );
}

function AboutSubNav({ current }: { current: string }) {
  const links = [
    { to: '/about', label: 'School Overview' },
    { to: '/vision-mission', label: 'Vision & Mission' },
    { to: '/chairman-message', label: "Chairman's Message" },
    { to: '/principal-message', label: "Principal's Message" },
    { to: '/management-committee', label: 'Management Committee' },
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

export function AboutOverviewPage() {
  const { settings, messages } = useSchoolData();
  const overview = messages.find((m) => m.type === 'overview');

  return (
    <div>
      <SeoHead
        pageKey="about"
        defaultTitle={`About Us | ${settings.schoolName}`}
        defaultDescription={settings.description}
      />
      <PageBanner
        kicker={`Established ${settings.establishedYear} · ${settings.board}`}
        title={overview?.title || `About ${settings.schoolName}`}
        subtitle={settings.tagline}
      />
      <AboutSubNav current="/about" />
      <section className="py-14 sm:py-16 bg-[#FAF9F6]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-10 space-y-5">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A1D20]">
              Our Institutional History &amp; Philosophy
            </h2>
            <p className="text-base text-stone-700 leading-relaxed whitespace-pre-line">
              {overview?.content}
            </p>
            {overview?.secondaryContent && (
              <p className="text-base text-stone-700 leading-relaxed whitespace-pre-line">
                {overview.secondaryContent}
              </p>
            )}
          </div>

          {overview?.highlights && overview.highlights.length > 0 && (
            <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-10">
              <h3 className="font-display text-xl font-semibold text-[#1A1D20] mb-4">
                Institutional Objectives &amp; Milestones
              </h3>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {overview.highlights.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-3 text-sm text-stone-700">
                    <span className="font-mono text-xs font-semibold text-[#9A6B2F] mt-0.5 tabular-nums">
                      0{idx + 1}
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export function VisionMissionPage() {
  const { settings, messages } = useSchoolData();
  const vm = messages.find((m) => m.type === 'vision_mission');

  return (
    <div>
      <SeoHead pageKey="vision-mission" defaultTitle={`Vision & Mission | ${settings.schoolName}`} />
      <PageBanner
        kicker="Guiding Principles"
        title={vm?.title || 'Vision, Mission & Core Values'}
        subtitle="The educational ideals that shape every classroom, studio, and playing field."
      />
      <AboutSubNav current="/vision-mission" />
      <section className="py-14 sm:py-16 bg-[#FAF9F6]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9A6B2F] mb-2">
                Our Vision
              </p>
              <p className="font-display text-xl sm:text-2xl text-[#1A1D20] leading-relaxed">
                {vm?.content}
              </p>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9A6B2F] mb-2">
                Our Mission
              </p>
              <p className="text-base text-stone-700 leading-relaxed whitespace-pre-line">
                {vm?.secondaryContent}
              </p>
            </div>
          </div>

          {vm?.highlights && vm.highlights.length > 0 && (
            <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8">
              <h2 className="font-display text-2xl font-semibold text-[#1A1D20] mb-5">
                Core Values &amp; Educational Objectives
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {vm.highlights.map((val, idx) => (
                  <div key={idx} className="p-4 bg-[#FAF9F6] border border-stone-200 rounded-lg">
                    <p className="font-mono text-xs text-stone-400 tabular-nums mb-1">
                      0{idx + 1}
                    </p>
                    <p className="text-sm font-semibold text-[#1A1D20]">{val}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export function ChairmanMessagePage() {
  const { settings, messages } = useSchoolData();
  const msg = messages.find((m) => m.type === 'chairman');

  return (
    <div>
      <SeoHead pageKey="chairman-message" defaultTitle={`Chairman's Message | ${settings.schoolName}`} />
      <PageBanner
        kicker="Board Leadership"
        title={msg?.title || "Chairman's Message"}
        subtitle={msg?.designation}
      />
      <AboutSubNav current="/chairman-message" />
      <section className="py-14 sm:py-16 bg-[#FAF9F6]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-10 grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
            <div className="md:col-span-4 aspect-[3/4] rounded-lg overflow-hidden border border-stone-200 bg-stone-100">
              <SafeImage
                src={msg?.photoUrl}
                alt={msg?.personName || 'Chairman'}
                className="w-full h-full object-cover object-top"
              />
            </div>
            <div className="md:col-span-8 space-y-4">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A1D20]">
                  {msg?.personName}
                </h2>
                <p className="text-sm text-[#9A6B2F] font-medium mt-1">{msg?.designation}</p>
              </div>
              <div className="border-t border-stone-200 pt-4 text-base text-stone-700 leading-relaxed whitespace-pre-line">
                {msg?.content}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export function PrincipalMessagePage() {
  const { settings, messages } = useSchoolData();
  const msg = messages.find((m) => m.type === 'principal');

  return (
    <div>
      <SeoHead pageKey="principal-message" defaultTitle={`Principal's Message | ${settings.schoolName}`} />
      <PageBanner
        kicker="Academic Leadership"
        title={msg?.title || "Principal's Message"}
        subtitle={msg?.designation}
      />
      <AboutSubNav current="/principal-message" />
      <section className="py-14 sm:py-16 bg-[#FAF9F6]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-10 grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
            <div className="md:col-span-4 aspect-[3/4] rounded-lg overflow-hidden border border-stone-200 bg-stone-100">
              <SafeImage
                src={msg?.photoUrl}
                alt={msg?.personName || 'Principal'}
                className="w-full h-full object-cover object-top"
              />
            </div>
            <div className="md:col-span-8 space-y-4">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A1D20]">
                  {msg?.personName}
                </h2>
                <p className="text-sm text-[#9A6B2F] font-medium mt-1">
                  {msg?.designation}
                  {msg?.qualification ? ` · ${msg.qualification}` : ''}
                </p>
              </div>
              <div className="border-t border-stone-200 pt-4 text-base text-stone-700 leading-relaxed whitespace-pre-line">
                {msg?.content}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export function ManagementCommitteePage() {
  const { settings, management } = useSchoolData();

  return (
    <div>
      <SeoHead
        pageKey="management-committee"
        defaultTitle={`Management Committee | ${settings.schoolName}`}
      />
      <PageBanner
        kicker="Governance & Stewardship"
        title="School Management Committee"
        subtitle="Educators, trustees, and administrators guiding institutional policy and quality assurance."
      />
      <AboutSubNav current="/management-committee" />
      <section className="py-14 sm:py-16 bg-[#FAF9F6]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 gap-6">
          {management.map((member) => (
            <div
              key={member.id}
              className="bg-white border border-stone-200 rounded-xl p-6 flex flex-col sm:flex-row gap-5 items-start"
            >
              <div className="w-24 h-28 rounded-lg overflow-hidden border border-stone-200 bg-stone-100 shrink-0">
                <SafeImage
                  src={member.photoUrl}
                  alt={member.name}
                  fallbackLabel={member.name}
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div>
                <h2 className="font-display text-xl font-semibold text-[#1A1D20]">{member.name}</h2>
                <p className="text-xs font-semibold text-[#9A6B2F] mt-0.5">{member.designation}</p>
                <p className="text-sm text-stone-600 mt-2.5 leading-relaxed">{member.biography}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
