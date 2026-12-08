import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone, X } from 'lucide-react';
import { useSchoolData } from '../../context/SchoolDataContext';
import { sanitizeExternalUrl } from '../../lib/urlSafety';

export function SiteFooter() {
  const { settings } = useSchoolData();
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);

  return (
    <footer className="bg-[#121D2F] text-stone-200 border-t border-stone-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
        {/* School Brand & Intro */}
        <div className="space-y-4">
          <div className="flex items-center gap-2.5">
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={settings.schoolName}
                className="w-8 h-8 object-contain rounded bg-white p-0.5"
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="w-8 h-8 rounded bg-[#9A6B2F] text-white font-display font-semibold flex items-center justify-center text-sm">
                {settings.schoolName.charAt(0)}
              </span>
            )}
            <span className="font-display font-semibold text-lg text-white">
              {settings.schoolName}
            </span>
          </div>
          <p className="text-sm text-stone-300 leading-relaxed">
            {settings.footerSummary || settings.description}
          </p>
          <p className="text-xs text-stone-400">
            Est. {settings.establishedYear} · {settings.board}
          </p>
        </div>

        {/* Quick Links */}
        <div>
          <h3 className="text-sm font-semibold text-white tracking-wide mb-4">
            Quick Links
          </h3>
          <ul className="space-y-2.5 text-sm text-stone-300">
            <li><Link to="/about" className="hover:text-white transition-colors">About Us</Link></li>
            <li><Link to="/vision-mission" className="hover:text-white transition-colors">Vision & Mission</Link></li>
            <li><Link to="/principal-message" className="hover:text-white transition-colors">Principal&apos;s Message</Link></li>
            <li><Link to="/facilities" className="hover:text-white transition-colors">Campus Facilities</Link></li>
            <li><Link to="/gallery" className="hover:text-white transition-colors">School Gallery</Link></li>
            <li><Link to="/news-events" className="hover:text-white transition-colors">News & Events</Link></li>
            <li><Link to="/contact" className="hover:text-white transition-colors">Contact Us</Link></li>
          </ul>
        </div>

        {/* Academics & Important Documents */}
        <div>
          <h3 className="text-sm font-semibold text-white tracking-wide mb-4">
            Academics & Disclosures
          </h3>
          <ul className="space-y-2.5 text-sm text-stone-300">
            <li><Link to="/academics" className="hover:text-white transition-colors">Academic Overview</Link></li>
            <li><Link to="/classes-offered" className="hover:text-white transition-colors">Classes & Subjects</Link></li>
            <li><Link to="/academic-calendar" className="hover:text-white transition-colors">Academic Calendar</Link></li>
            <li><Link to="/admissions" className="hover:text-white transition-colors">Admissions & Enquiry</Link></li>
            <li><Link to="/fee-structure" className="hover:text-white transition-colors">Fee Structure</Link></li>
            <li><Link to="/mandatory-disclosure" className="hover:text-white transition-colors">Mandatory Public Disclosure</Link></li>
            <li><Link to="/downloads" className="hover:text-white transition-colors">Downloads & Circulars</Link></li>
          </ul>
        </div>

        {/* Contact & Social */}
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-white tracking-wide">
            Campus Contact
          </h3>
          <div className="space-y-3 text-sm text-stone-300">
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 mt-0.5 text-[#D4A664] shrink-0" aria-hidden="true" />
              <span>{settings.address}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Phone className="w-4 h-4 text-[#D4A664] shrink-0" aria-hidden="true" />
              <a href={`tel:${settings.phone}`} className="hover:text-white tabular-nums">
                {settings.phone}
              </a>
            </div>
            <div className="flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-[#D4A664] shrink-0" aria-hidden="true" />
              <a href={`mailto:${settings.email}`} className="hover:text-white break-all">
                {settings.email}
              </a>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-3 text-xs text-stone-300">
            {sanitizeExternalUrl(settings.facebookUrl) && (
              <a href={sanitizeExternalUrl(settings.facebookUrl)!} target="_blank" rel="noreferrer" className="hover:text-white underline underline-offset-4">
                Facebook
              </a>
            )}
            {sanitizeExternalUrl(settings.instagramUrl) && (
              <a href={sanitizeExternalUrl(settings.instagramUrl)!} target="_blank" rel="noreferrer" className="hover:text-white underline underline-offset-4">
                Instagram
              </a>
            )}
            {sanitizeExternalUrl(settings.youtubeUrl) && (
              <a href={sanitizeExternalUrl(settings.youtubeUrl)!} target="_blank" rel="noreferrer" className="hover:text-white underline underline-offset-4">
                YouTube
              </a>
            )}
            {sanitizeExternalUrl(settings.linkedinUrl) && (
              <a href={sanitizeExternalUrl(settings.linkedinUrl)!} target="_blank" rel="noreferrer" className="hover:text-white underline underline-offset-4">
                LinkedIn
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Legal Bar */}
      <div className="border-t border-stone-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-400">
          <p>{settings.copyrightText}</p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setLegalModal('privacy')}
              className="hover:text-white transition-colors"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setLegalModal('terms')}
              className="hover:text-white transition-colors"
            >
              Terms & Conditions
            </button>
            <Link to="/portal/login?portal=parent" className="hover:text-white transition-colors">
              Parent Portal
            </Link>
            <Link to="/portal/login?portal=teacher" className="hover:text-white transition-colors">
              Teacher Portal
            </Link>
            <Link to="/admin/login" className="hover:text-white transition-colors">
              Staff CMS
            </Link>
          </div>
        </div>
      </div>

      {/* Legal Policy Modal */}
      {legalModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white text-[#1A1D20] max-w-xl w-full rounded-xl border border-stone-200 p-6 sm:p-8 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-xl font-semibold">
                {legalModal === 'privacy' ? 'Privacy Policy' : 'Terms & Conditions'}
              </h2>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-md hover:bg-stone-100 text-stone-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-stone-700 leading-relaxed whitespace-pre-line">
              {legalModal === 'privacy' ? settings.privacyPolicyText : settings.termsText}
            </p>
          </div>
        </div>
      )}
    </footer>
  );
}
