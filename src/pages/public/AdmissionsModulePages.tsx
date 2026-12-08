import React from 'react';
import { Link } from 'react-router-dom';
import { FileText } from 'lucide-react';
import { useSchoolData } from '../../context/SchoolDataContext';
import { SeoHead } from '../../components/common/SeoHead';
import { AdmissionEnquiryForm } from '../../components/public/AdmissionEnquiryForm';
import { sanitizeExternalUrl } from '../../lib/urlSafety';

export function AdmissionSubNav({ current }: { current: string }) {
  const links = [
    { to: '/admissions', label: 'Admissions & Enquiry' },
    { to: '/admission-application', label: 'Online Application' },
    { to: '/admission-process', label: 'Admission Process' },
    { to: '/admission-guidelines', label: 'Guidelines & Eligibility' },
    { to: '/fee-structure', label: 'Fee Structure' },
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

export function AdmissionsOverviewPage() {
  const { settings } = useSchoolData();

  return (
    <div>
      <SeoHead
        pageKey="admissions"
        defaultTitle={`Admissions ${settings.currentAcademicYear} | ${settings.schoolName}`}
      />
      <section className="bg-[#121D2F] text-white py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E6C088] mb-2">
            Session {settings.currentAcademicYear}
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-semibold">
            Admissions &amp; Online Enquiry
          </h1>
          <p className="mt-3 text-base text-stone-300 max-w-2xl">
            Transparent, family-friendly admissions for Pre-Primary through Senior Secondary grades.
          </p>
        </div>
      </section>
      <AdmissionSubNav current="/admissions" />

      <section className="py-14 sm:py-16 bg-[#FAF9F6]" id="enquiry-form">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
              <h2 className="font-display text-2xl font-semibold text-[#1A1D20]">
                4-Step Admission Journey
              </h2>
              <ol className="space-y-3 text-sm text-stone-700">
                <li>
                  <span className="font-mono text-xs text-[#9A6B2F] mr-2">01.</span>
                  Submit the Online Admission Enquiry form and receive a unique reference ID.
                </li>
                <li>
                  <span className="font-mono text-xs text-[#9A6B2F] mr-2">02.</span>
                  Admissions Office contacts parents within 48 hours to schedule a campus visit.
                </li>
                <li>
                  <span className="font-mono text-xs text-[#9A6B2F] mr-2">03.</span>
                  Student-parent interaction &amp; document verification.
                </li>
                <li>
                  <span className="font-mono text-xs text-[#9A6B2F] mr-2">04.</span>
                  Admission offer &amp; enrollment confirmation.
                </li>
              </ol>
            </div>

            <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-3">
              <h3 className="font-display text-lg font-semibold text-[#1A1D20]">
                Required Documents
              </h3>
              <ul className="text-sm text-stone-600 space-y-1.5">
                <li>· Birth Certificate of the student</li>
                <li>· Previous academic progress report (Grades II+)</li>
                <li>· Transfer Certificate (for incoming transfers)</li>
                <li>· Two passport-size photographs of student &amp; parents</li>
                <li>· Address and identity proof of parent/guardian</li>
              </ul>
            </div>

            <div className="bg-[#121D2F] text-white rounded-xl p-6 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#E6C088]">
                Direct Enrollment Portal
              </p>
              <h3 className="font-display text-xl font-semibold">
                Ready to Apply Online?
              </h3>
              <p className="text-xs text-stone-300 leading-relaxed">
                Submit the complete admission application with protected document uploads and
                download an official acknowledgement slip.
              </p>
              <Link
                to="/admission-application"
                className="inline-block mt-1 px-5 py-2.5 text-xs font-semibold bg-[#E6C088] text-[#121D2F] rounded-lg hover:opacity-95"
              >
                Open Online Application Form &rarr;
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 sm:p-8">
            <h2 className="font-display text-2xl font-semibold text-[#1A1D20] mb-2">
              Submit Admission Enquiry
            </h2>
            <p className="text-sm text-stone-600 mb-6">
              Complete the form below to register your child&apos;s admission enquiry for{' '}
              {settings.currentAcademicYear}.
            </p>
            <AdmissionEnquiryForm />
          </div>
        </div>
      </section>
    </div>
  );
}

export function AdmissionProcessPage() {
  const { settings } = useSchoolData();

  return (
    <div>
      <SeoHead pageKey="admission-process" defaultTitle={`Admission Process | ${settings.schoolName}`} />
      <section className="bg-[#121D2F] text-white py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h1 className="font-display text-3xl sm:text-5xl font-semibold">Admission Process</h1>
        </div>
      </section>
      <AdmissionSubNav current="/admission-process" />
      <section className="py-14 sm:py-16 bg-[#FAF9F6]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          {[
            {
              step: '01',
              title: 'Online Registration / Enquiry',
              body: 'Parents submit student details and preferred grade through our Admissions Enquiry portal. A unique reference ID (ADM-YYYY-XXXX) is generated immediately.',
            },
            {
              step: '02',
              title: 'Counseling & Guided Campus Tour',
              body: 'Our admissions counselor schedules a personal campus walkthrough so families can observe classrooms, science laboratories, library facilities, and transport options.',
            },
            {
              step: '03',
              title: 'Student Interaction & Readiness Review',
              body: 'For Pre-Primary, an informal readiness play interaction is conducted. For Grades I–XI, a grade-appropriate foundational skills assessment is held.',
            },
            {
              step: '04',
              title: 'Fee Remittance & Seat Confirmation',
              body: 'Selected candidates receive a formal offer letter and confirm admission by submitting original transfer documents and the admission confirmation fee.',
            },
          ].map((item) => (
            <div key={item.step} className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8">
              <p className="font-mono text-xs text-[#9A6B2F] mb-1">Step {item.step}</p>
              <h2 className="font-display text-xl font-semibold text-[#1A1D20]">{item.title}</h2>
              <p className="text-sm text-stone-700 mt-2 leading-relaxed">{item.body}</p>
            </div>
          ))}
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <Link
              to="/admission-application"
              className="inline-block px-6 py-3 text-sm font-semibold bg-[#162C4E] text-white rounded-lg"
            >
              Start Online Admission Application
            </Link>
            <Link
              to="/admissions"
              className="inline-block px-6 py-3 text-sm font-semibold border border-stone-300 bg-white text-[#1A1D20] rounded-lg"
            >
              Submit Enquiry First
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

export function AdmissionGuidelinesPage() {
  const { settings, programs } = useSchoolData();

  return (
    <div>
      <SeoHead
        pageKey="admission-guidelines"
        defaultTitle={`Admission Guidelines & Eligibility | ${settings.schoolName}`}
      />
      <section className="bg-[#121D2F] text-white py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h1 className="font-display text-3xl sm:text-5xl font-semibold">
            Admission Guidelines &amp; Eligibility
          </h1>
        </div>
      </section>
      <AdmissionSubNav current="/admission-guidelines" />
      <section className="py-14 sm:py-16 bg-[#FAF9F6]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8">
            <h2 className="font-display text-2xl font-semibold text-[#1A1D20] mb-4">
              Age &amp; Division Eligibility ({settings.currentAcademicYear})
            </h2>
            <div className="divide-y divide-stone-200">
              {programs.map((prog) => (
                <div key={prog.id} className="py-3.5 flex flex-col sm:flex-row sm:justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#1A1D20]">{prog.name}</p>
                    <p className="text-xs text-stone-500">{prog.gradeRange}</p>
                  </div>
                  <p className="text-sm text-stone-700 font-medium">{prog.ageGroup}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export function FeeStructurePage() {
  const { settings, publicDocuments } = useSchoolData();
  const feeDocs = publicDocuments.filter(
    (d) =>
      d.publicAccess &&
      (d.category.toLowerCase().includes('fee') || d.title.toLowerCase().includes('fee')),
  );

  const feeRows = [
    { division: 'Pre-Primary (Nursery, LKG, UKG)', tuition: 'INR 22,500 / quarter', annual: 'INR 90,000' },
    { division: 'Primary (Grades I – V)', tuition: 'INR 26,000 / quarter', annual: 'INR 1,04,000' },
    { division: 'Middle School (Grades VI – VIII)', tuition: 'INR 29,500 / quarter', annual: 'INR 1,18,000' },
    { division: 'Secondary & Senior Secondary (Grades IX – XII)', tuition: 'INR 33,000 / quarter', annual: 'INR 1,32,000' },
  ];

  return (
    <div>
      <SeoHead pageKey="fee-structure" defaultTitle={`Fee Structure | ${settings.schoolName}`} />
      <section className="bg-[#121D2F] text-white py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h1 className="font-display text-3xl sm:text-5xl font-semibold">
            Fee Structure ({settings.currentAcademicYear})
          </h1>
        </div>
      </section>
      <AdmissionSubNav current="/fee-structure" />
      <section className="py-14 sm:py-16 bg-[#FAF9F6]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="p-6 border-b border-stone-200">
              <h2 className="font-display text-2xl font-semibold text-[#1A1D20]">
                Tuition &amp; Academic Schedule
              </h2>
              <p className="text-sm text-stone-600 mt-1">
                One-time Registration Fee: INR 1,500 · Admission Confirmation Fee (New Entrants): INR 25,000
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#FAF9F6] text-stone-600 border-b border-stone-200">
                  <tr>
                    <th className="px-6 py-3.5 font-semibold">Division</th>
                    <th className="px-6 py-3.5 font-semibold">Quarterly Tuition</th>
                    <th className="px-6 py-3.5 font-semibold text-right">Annual Equivalent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {feeRows.map((row) => (
                    <tr key={row.division}>
                      <td className="px-6 py-4 font-medium text-[#1A1D20]">{row.division}</td>
                      <td className="px-6 py-4 font-mono tabular-nums text-stone-700">{row.tuition}</td>
                      <td className="px-6 py-4 font-mono tabular-nums text-stone-900 font-semibold text-right">
                        {row.annual}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {feeDocs.length > 0 && (
            <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-3">
              <h3 className="font-display text-lg font-semibold text-[#1A1D20]">
                Official Fee Circulars
              </h3>
              {feeDocs.map((docItem) => (
                <div
                  key={docItem.id}
                  className="flex items-center justify-between gap-4 p-4 bg-[#FAF9F6] border border-stone-200 rounded-lg"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#1A1D20]">{docItem.title}</p>
                    <p className="text-xs text-stone-600">{docItem.description}</p>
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
          )}
        </div>
      </section>
    </div>
  );
}
