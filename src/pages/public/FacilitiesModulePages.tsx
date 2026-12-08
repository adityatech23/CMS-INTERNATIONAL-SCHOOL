import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check } from 'lucide-react';
import { useSchoolData } from '../../context/SchoolDataContext';
import { SafeImage } from '../../components/common/SafeImage';
import { SeoHead } from '../../components/common/SeoHead';

export function FacilitiesOverviewPage() {
  const { settings, facilities } = useSchoolData();

  return (
    <div>
      <SeoHead
        pageKey="facilities"
        defaultTitle={`Facilities & Infrastructure | ${settings.schoolName}`}
      />
      <section className="bg-[#121D2F] text-white py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E6C088] mb-2">
            Campus Infrastructure
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-semibold">
            Campus Facilities &amp; Learning Spaces
          </h1>
          <p className="mt-3 text-base text-stone-300 max-w-2xl">
            Purpose-built classrooms, laboratories, libraries, athletic arenas, and safety systems.
          </p>
        </div>
      </section>

      <section className="py-14 sm:py-16 bg-[#FAF9F6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {facilities.map((fac) => (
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
              <div className="p-6 flex-1 flex flex-col justify-between">
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#1A1D20]">{fac.title}</h2>
                  <p className="text-sm text-stone-600 mt-2 leading-relaxed">{fac.summary}</p>
                </div>
                <span className="mt-4 text-xs font-semibold text-[#162C4E]">
                  View Facility Details &rarr;
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

export function FacilityDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { settings, facilities } = useSchoolData();
  const facility = facilities.find((f) => f.slug === slug) || facilities[0];

  if (!facility) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-semibold">Facility not found</h1>
        <Link to="/facilities" className="mt-4 inline-block text-sm text-[#162C4E] underline">
          Back to Facilities
        </Link>
      </div>
    );
  }

  return (
    <div>
      <SeoHead
        pageKey={`facility-${facility.slug}`}
        defaultTitle={`${facility.title} | ${settings.schoolName}`}
        defaultDescription={facility.summary}
      />
      <section className="bg-[#121D2F] text-white py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <Link
            to="/facilities"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-300 hover:text-white mb-4"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>All Facilities</span>
          </Link>
          <h1 className="font-display text-3xl sm:text-5xl font-semibold">{facility.title}</h1>
          <p className="mt-3 text-base text-stone-300 max-w-2xl">{facility.summary}</p>
        </div>
      </section>

      <section className="py-14 sm:py-16 bg-[#FAF9F6]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-7 space-y-6">
            <div className="aspect-[16/10] rounded-xl overflow-hidden border border-stone-200 bg-stone-100">
              <SafeImage src={facility.featuredImage} alt={facility.title} />
            </div>

            {facility.additionalImages && facility.additionalImages.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {facility.additionalImages.map((imgUrl, i) => (
                  <div
                    key={i}
                    className="aspect-[4/3] rounded-lg overflow-hidden border border-stone-200"
                  >
                    <SafeImage src={imgUrl} alt={`${facility.title} ${i + 2}`} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-4">
              <h2 className="font-display text-2xl font-semibold text-[#1A1D20]">Overview</h2>
              <p className="text-sm sm:text-base text-stone-700 leading-relaxed whitespace-pre-line">
                {facility.description}
              </p>

              {facility.highlights && facility.highlights.length > 0 && (
                <div className="pt-4 border-t border-stone-200">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-3">
                    Key Highlights
                  </h3>
                  <ul className="space-y-2.5">
                    {facility.highlights.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-sm text-stone-700">
                        <Check className="w-4 h-4 text-[#9A6B2F] shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="bg-white border border-stone-200 rounded-xl p-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-3">
                Explore Other Facilities
              </p>
              <div className="flex flex-wrap gap-2">
                {facilities
                  .filter((f) => f.slug !== facility.slug)
                  .map((other) => (
                    <Link
                      key={other.id}
                      to={`/facilities/${other.slug}`}
                      className="text-xs font-medium px-3 py-1.5 bg-[#FAF9F6] border border-stone-200 rounded-md hover:border-[#162C4E] text-stone-700"
                    >
                      {other.title}
                    </Link>
                  ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
