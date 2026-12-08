import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, Menu, X } from 'lucide-react';
import { useSchoolData } from '../../context/SchoolDataContext';

interface NavDropdownItem {
  label: string;
  to: string;
}

interface NavGroup {
  label: string;
  to: string;
  items?: NavDropdownItem[];
}

export function SiteHeader() {
  const { settings, websitePages } = useSchoolData();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);

  const customNavPages = websitePages
    .filter((p) => p.status === 'published' && p.showInNav && !p.isSystem)
    .map((p) => ({ label: p.title, to: `/pages/${p.slug}` }));

  const navGroups: NavGroup[] = [
    { label: 'Home', to: '/' },
    {
      label: 'About',
      to: '/about',
      items: [
        { label: 'School Overview', to: '/about' },
        { label: 'Vision & Mission', to: '/vision-mission' },
        { label: "Chairman's Message", to: '/chairman-message' },
        { label: "Principal's Message", to: '/principal-message' },
        { label: 'Management Committee', to: '/management-committee' },
      ],
    },
    {
      label: 'Academics',
      to: '/academics',
      items: [
        { label: 'Academic Overview', to: '/academics' },
        { label: 'Classes Offered', to: '/classes-offered' },
        { label: 'Curriculum', to: '/curriculum' },
        { label: 'Academic Calendar', to: '/academic-calendar' },
      ],
    },
    {
      label: 'Admissions',
      to: '/admissions',
      items: [
        { label: 'Admissions & Enquiry', to: '/admissions' },
        { label: 'Online Application Form', to: '/admission-application' },
        { label: 'Admission Process', to: '/admission-process' },
        { label: 'Admission Guidelines', to: '/admission-guidelines' },
        { label: 'Fee Structure', to: '/fee-structure' },
      ],
    },
    {
      label: 'Facilities',
      to: '/facilities',
      items: [
        { label: 'All Campus Facilities', to: '/facilities' },
        { label: 'Library', to: '/facilities/library' },
        { label: 'Science Laboratory', to: '/facilities/science-laboratory' },
        { label: 'Computer Laboratory', to: '/facilities/computer-laboratory' },
        { label: 'Sports', to: '/facilities/sports' },
        { label: 'Transportation', to: '/facilities/transportation' },
      ],
    },
    {
      label: 'Campus Life',
      to: '/gallery',
      items: [
        { label: 'School Gallery', to: '/gallery' },
        { label: 'News & Events', to: '/news-events' },
        { label: 'Notices & Announcements', to: '/notices' },
        { label: 'Achievements', to: '/achievements' },
        { label: 'Mandatory Public Disclosure', to: '/mandatory-disclosure' },
        { label: 'Downloads', to: '/downloads' },
        ...customNavPages,
      ],
    },
    { label: 'Contact', to: '/contact' },
    {
      label: 'Portals',
      to: '/portal/login',
      items: [
        { label: 'Parent Portal Login', to: '/portal/login?portal=parent' },
        { label: 'Teacher Portal Login', to: '/portal/login?portal=teacher' },
        { label: 'Admin & Staff Login', to: '/admin/login' },
      ],
    },
  ];

  const primaryColor = settings.primaryColor || '#162C4E';

  return (
    <header className="sticky top-0 z-40 bg-[#FAF9F6]/95 backdrop-blur-md border-b border-stone-200/90">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Brand Crest & Single-Line Wordmark */}
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          {settings.logoUrl ? (
            <img
              src={settings.logoUrl}
              alt={`${settings.schoolName} Crest`}
              className="w-8 h-8 object-contain rounded"
              referrerPolicy="no-referrer"
            />
          ) : (
            <span
              className="w-8 h-8 rounded flex items-center justify-center text-white font-display font-semibold text-sm shrink-0"
              style={{ backgroundColor: primaryColor }}
              aria-hidden="true"
            >
              {settings.shortName?.charAt(0) || 'A'}
            </span>
          )}
          <span className="font-display font-semibold text-base sm:text-lg tracking-tight text-[#1A1D20] whitespace-nowrap">
            {settings.shortName || settings.schoolName}
          </span>
        </Link>

        {/* Zone 2: Desktop Single-Line Navigation */}
        <nav
          aria-label="Primary Navigation"
          className="hidden lg:flex items-center gap-5 text-sm font-medium text-stone-700"
        >
          {navGroups.map((group) => {
            const isActive =
              location.pathname === group.to ||
              group.items?.some((item) => location.pathname === item.to);
            if (!group.items) {
              return (
                <Link
                  key={group.label}
                  to={group.to}
                  className={`whitespace-nowrap shrink-0 py-2 transition-colors hover:text-[#162C4E] ${
                    isActive ? 'text-[#162C4E] font-semibold' : ''
                  }`}
                >
                  {group.label}
                </Link>
              );
            }

            return (
              <div
                key={group.label}
                className="relative"
                onMouseEnter={() => setOpenDropdown(group.label)}
                onMouseLeave={() => setOpenDropdown(null)}
              >
                <button
                  type="button"
                  onClick={() =>
                    setOpenDropdown((prev) => (prev === group.label ? null : group.label))
                  }
                  aria-expanded={openDropdown === group.label}
                  className={`flex items-center gap-1 whitespace-nowrap shrink-0 py-2 transition-colors hover:text-[#162C4E] ${
                    isActive ? 'text-[#162C4E] font-semibold' : ''
                  }`}
                >
                  <span>{group.label}</span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-70" aria-hidden="true" />
                </button>
                {openDropdown === group.label && (
                  <div className="absolute left-0 top-full pt-1 w-60 z-50">
                    <div className="bg-white border border-stone-200 rounded-lg shadow-lg py-2">
                      {group.items.map((item) => (
                        <Link
                          key={item.to}
                          to={item.to}
                          onClick={() => setOpenDropdown(null)}
                          className={`block px-4 py-2 text-sm transition-colors hover:bg-stone-50 hover:text-[#162C4E] ${
                            location.pathname === item.to
                              ? 'text-[#162C4E] font-semibold bg-stone-50/60'
                              : 'text-stone-700'
                          }`}
                        >
                          {item.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Zone 3: Admin Login + Primary Admission CTA */}
        <div className="hidden lg:flex items-center gap-4 shrink-0">
          <Link
            to="/portal/login"
            className="text-sm font-medium text-stone-600 hover:text-[#1A1D20] whitespace-nowrap shrink-0 transition-colors"
          >
            Portal Login
          </Link>
          <Link
            to={settings.primaryCtaLink || '/admissions'}
            className="px-4 py-2 text-sm font-medium text-white rounded-lg whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
            style={{ backgroundColor: primaryColor }}
          >
            {settings.primaryCtaText || 'Admission Enquiry'}
          </Link>
        </div>

        {/* Mobile Hamburger */}
        <div className="flex lg:hidden items-center gap-2 shrink-0">
          <Link
            to="/admissions"
            className="px-3 py-1.5 text-xs font-medium text-white rounded-md whitespace-nowrap shrink-0"
            style={{ backgroundColor: primaryColor }}
          >
            Apply
          </Link>
          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="p-2.5 text-stone-800 rounded-md hover:bg-stone-100"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden bg-white border-b border-stone-200 max-h-[80vh] overflow-y-auto px-4 py-4 space-y-3">
          {navGroups.map((group) => (
            <div key={group.label} className="border-b border-stone-100 pb-2.5">
              <Link
                to={group.to}
                onClick={() => setMobileOpen(false)}
                className="block py-2 text-base font-semibold text-[#1A1D20]"
              >
                {group.label}
              </Link>
              {group.items && (
                <div className="pl-3 space-y-1">
                  {group.items.map((item) => (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileOpen(false)}
                      className="block py-1.5 text-sm text-stone-600 hover:text-[#162C4E]"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ))}
          <div className="pt-2 flex items-center justify-between gap-3">
            <Link
              to="/portal/login"
              onClick={() => setMobileOpen(false)}
              className="flex-1 text-center py-2.5 text-sm font-medium border border-stone-300 rounded-lg text-stone-800"
            >
              Portal Login
            </Link>
            <Link
              to="/admissions"
              onClick={() => setMobileOpen(false)}
              className="flex-1 text-center py-2.5 text-sm font-medium text-white rounded-lg"
              style={{ backgroundColor: primaryColor }}
            >
              Admission Enquiry
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
