import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  AcademicClass,
  AcademicProgram,
  AcademicSession,
  AcademicYear,
  Achievement,
  AdmissionSettings,
  Facility,
  GalleryCategory,
  GalleryItem,
  HomepageSettings,
  ManagementMember,
  NewsArticle,
  Notice,
  PublicDocument,
  SchoolClass,
  SchoolEvent,
  SchoolMessage,
  SchoolSettings,
  SeoMetadata,
  WebsitePage,
  WebsiteSection,
} from '../types/cms';
import {
  DEFAULT_ACADEMIC_CLASSES,
  DEFAULT_ACADEMIC_PROGRAMS,
  DEFAULT_ACADEMIC_SESSIONS,
  DEFAULT_ACADEMIC_YEARS,
  DEFAULT_ACHIEVEMENTS,
  DEFAULT_ADMISSION_SETTINGS,
  DEFAULT_EVENTS,
  DEFAULT_FACILITIES,
  DEFAULT_GALLERY_CATEGORIES,
  DEFAULT_GALLERY_ITEMS,
  DEFAULT_HOMEPAGE_SETTINGS,
  DEFAULT_MANAGEMENT_MEMBERS,
  DEFAULT_NEWS_ARTICLES,
  DEFAULT_NOTICES,
  DEFAULT_PUBLIC_DOCUMENTS,
  DEFAULT_SCHOOL_CLASSES,
  DEFAULT_SCHOOL_MESSAGES,
  DEFAULT_SCHOOL_SETTINGS,
  DEFAULT_SEO_METADATA,
  DEFAULT_WEBSITE_PAGES,
  DEFAULT_WEBSITE_SECTIONS,
} from '../data/defaultSchoolSeed';
import { fetchPublicSchoolBundle } from '../services/cmsService';

export interface SchoolDataState {
  settings: SchoolSettings;
  homepage: HomepageSettings;
  messages: SchoolMessage[];
  management: ManagementMember[];
  academicYears: AcademicYear[];
  programs: AcademicProgram[];
  classes: AcademicClass[];
  facilities: Facility[];
  galleryCategories: GalleryCategory[];
  galleries: GalleryItem[];
  newsArticles: NewsArticle[];
  events: SchoolEvent[];
  notices: Notice[];
  publicDocuments: PublicDocument[];
  achievements: Achievement[];
  websitePages: WebsitePage[];
  websiteSections: WebsiteSection[];
  seoMetadata: SeoMetadata[];
  admissionSettings: AdmissionSettings;
  academicSessions: AcademicSession[];
  schoolClasses: SchoolClass[];
  loading: boolean;
  refreshData: () => Promise<void>;
}

const initialState: SchoolDataState = {
  settings: DEFAULT_SCHOOL_SETTINGS,
  homepage: DEFAULT_HOMEPAGE_SETTINGS,
  messages: DEFAULT_SCHOOL_MESSAGES,
  management: DEFAULT_MANAGEMENT_MEMBERS,
  academicYears: DEFAULT_ACADEMIC_YEARS,
  programs: DEFAULT_ACADEMIC_PROGRAMS,
  classes: DEFAULT_ACADEMIC_CLASSES,
  facilities: DEFAULT_FACILITIES,
  galleryCategories: DEFAULT_GALLERY_CATEGORIES,
  galleries: DEFAULT_GALLERY_ITEMS,
  newsArticles: DEFAULT_NEWS_ARTICLES,
  events: DEFAULT_EVENTS,
  notices: DEFAULT_NOTICES,
  publicDocuments: DEFAULT_PUBLIC_DOCUMENTS,
  achievements: DEFAULT_ACHIEVEMENTS,
  websitePages: DEFAULT_WEBSITE_PAGES,
  websiteSections: DEFAULT_WEBSITE_SECTIONS,
  seoMetadata: DEFAULT_SEO_METADATA,
  admissionSettings: DEFAULT_ADMISSION_SETTINGS,
  academicSessions: DEFAULT_ACADEMIC_SESSIONS,
  schoolClasses: DEFAULT_SCHOOL_CLASSES,
  loading: true,
  refreshData: async () => {},
};

const SchoolDataContext = createContext<SchoolDataState>(initialState);

export function SchoolDataProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<Omit<SchoolDataState, 'refreshData'>>(initialState);

  const refreshData = useCallback(async () => {
    try {
      const bundle = await fetchPublicSchoolBundle();
      setData({ ...bundle, loading: false });
    } catch {
      setData((prev) => ({ ...prev, loading: false }));
    }
  }, []);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  // Keep global Structured Data & title synced with verified CMS schoolSettings
  useEffect(() => {
    const s = data.settings;
    if (s.websiteTitle) {
      document.title = s.websiteTitle;
    }

    const scriptId = 'school-jsonld';
    let scriptEl = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!scriptEl) {
      scriptEl = document.createElement('script');
      scriptEl.id = scriptId;
      scriptEl.type = 'application/ld+json';
      document.head.appendChild(scriptEl);
    }

    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'EducationalOrganization',
      name: s.schoolName,
      description: s.description,
      url: window.location.origin,
      foundingDate: String(s.establishedYear),
      telephone: s.phone,
      email: s.email,
      address: {
        '@type': 'PostalAddress',
        streetAddress: s.address,
      },
      sameAs: [s.facebookUrl, s.instagramUrl, s.youtubeUrl, s.linkedinUrl].filter(Boolean),
    };
    scriptEl.textContent = JSON.stringify(jsonLd);
  }, [data.settings]);

  return (
    <SchoolDataContext.Provider value={{ ...data, refreshData }}>
      {children}
    </SchoolDataContext.Provider>
  );
}

export function useSchoolData() {
  return useContext(SchoolDataContext);
}
