/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React from 'react';
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AuthProvider } from './context/AuthContext';
import { SchoolDataProvider, useSchoolData } from './context/SchoolDataContext';
import { SiteHeader } from './components/public/SiteHeader';
import { SiteFooter } from './components/public/SiteFooter';
import { HomePage } from './pages/public/HomePage';
import {
  AboutOverviewPage,
  ChairmanMessagePage,
  ManagementCommitteePage,
  PrincipalMessagePage,
  VisionMissionPage,
} from './pages/public/AboutModulePages';
import {
  AcademicCalendarPage,
  AcademicOverviewPage,
  ClassesOfferedPage,
  CurriculumPage,
} from './pages/public/AcademicsModulePages';
import {
  AdmissionGuidelinesPage,
  AdmissionProcessPage,
  AdmissionsOverviewPage,
  FeeStructurePage,
} from './pages/public/AdmissionsModulePages';
import { AdmissionApplicationPage } from './pages/public/AdmissionApplicationPage';
import {
  FacilitiesOverviewPage,
  FacilityDetailPage,
} from './pages/public/FacilitiesModulePages';
import {
  AchievementsPage,
  ContactPage,
  CustomDynamicPage,
  DownloadsPage,
  GalleryPage,
  MandatoryDisclosurePage,
  NewsEventsPage,
  NoticesPage,
} from './pages/public/CampusLifePages';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { PortalLoginPage } from './pages/portals/PortalLoginPage';
import { TeacherPortalPage } from './pages/portals/TeacherPortalPage';
import { ParentPortalPage } from './pages/portals/ParentPortalPage';

function PublicLayout() {
  const { settings } = useSchoolData();

  if (settings.maintenanceMode) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] flex flex-col items-center justify-center px-6 text-center">
        <div className="max-w-lg w-full bg-white border border-stone-200 rounded-xl p-8 space-y-4">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9A6B2F]">
            Scheduled Update
          </p>
          <h1 className="font-display text-3xl font-semibold text-[#1A1D20]">
            {settings.schoolName}
          </h1>
          <p className="text-sm text-stone-600 leading-relaxed">
            Our school website is currently undergoing scheduled content maintenance. For urgent
            admissions or office assistance, please contact {settings.phone} or {settings.email}.
          </p>
          <div className="pt-2">
            <Link
              to="/admin/login"
              className="text-xs font-semibold text-[#162C4E] underline underline-offset-4"
            >
              Administrator Login
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#1A1D20]">
      <SiteHeader />
      <main className="flex-1">
        <Outlet />
      </main>
      <SiteFooter />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <SchoolDataProvider>
          <BrowserRouter>
            <Routes>
              {/* Admin CMS & Portals Routes */}
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
              <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="/portal/login" element={<PortalLoginPage />} />
              <Route path="/teacher/dashboard" element={<TeacherPortalPage />} />
              <Route path="/teacher" element={<Navigate to="/teacher/dashboard" replace />} />
              <Route path="/parent/dashboard" element={<ParentPortalPage />} />
              <Route path="/parent" element={<Navigate to="/parent/dashboard" replace />} />

              {/* Public School Website Routes */}
              <Route element={<PublicLayout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/about" element={<AboutOverviewPage />} />
                <Route path="/vision-mission" element={<VisionMissionPage />} />
                <Route path="/chairman-message" element={<ChairmanMessagePage />} />
                <Route path="/principal-message" element={<PrincipalMessagePage />} />
                <Route path="/management-committee" element={<ManagementCommitteePage />} />

                <Route path="/academics" element={<AcademicOverviewPage />} />
                <Route path="/classes-offered" element={<ClassesOfferedPage />} />
                <Route path="/curriculum" element={<CurriculumPage />} />
                <Route path="/academic-calendar" element={<AcademicCalendarPage />} />

                <Route path="/admissions" element={<AdmissionsOverviewPage />} />
                <Route path="/admission-application" element={<AdmissionApplicationPage />} />
                <Route path="/admission-process" element={<AdmissionProcessPage />} />
                <Route path="/admission-guidelines" element={<AdmissionGuidelinesPage />} />
                <Route path="/fee-structure" element={<FeeStructurePage />} />

                <Route path="/facilities" element={<FacilitiesOverviewPage />} />
                <Route path="/infrastructure" element={<FacilitiesOverviewPage />} />
                <Route path="/facilities/:slug" element={<FacilityDetailPage />} />

                <Route path="/gallery" element={<GalleryPage />} />
                <Route path="/news-events" element={<NewsEventsPage />} />
                <Route path="/notices" element={<NoticesPage />} />
                <Route path="/achievements" element={<AchievementsPage />} />
                <Route path="/mandatory-disclosure" element={<MandatoryDisclosurePage />} />
                <Route path="/downloads" element={<DownloadsPage />} />
                <Route path="/contact" element={<ContactPage />} />

                <Route path="/pages/:slug" element={<CustomDynamicPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </SchoolDataProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
