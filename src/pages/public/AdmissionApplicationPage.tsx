import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  FileCheck2,
  Printer,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useSchoolData } from '../../context/SchoolDataContext';
import { SeoHead } from '../../components/common/SeoHead';
import { AdmissionSubNav } from './AdmissionsModulePages';
import {
  StagedApplicationDocument,
  submitAdmissionApplication,
  uploadPrivateDocument,
} from '../../services/phase2Service';
import { ProtectedDocType } from '../../types/cms';

export function AdmissionApplicationPage() {
  const { settings, admissionSettings, academicSessions, schoolClasses } = useSchoolData();

  const availableSessions = useMemo(() => {
    const active = academicSessions.filter((s) => s.status === 'active' || s.status === 'upcoming');
    return active.length > 0
      ? active.map((s) => s.label)
      : [settings.currentAcademicYear || '2026-2027'];
  }, [academicSessions, settings.currentAcademicYear]);

  const classOptions = useMemo(() => {
    const activeClasses = schoolClasses
      .filter((c) => c.status === 'active')
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((c) => c.className);
    return activeClasses.length > 0
      ? activeClasses
      : ['Nursery', 'LKG', 'UKG', 'Grade I', 'Grade II', 'Grade III', 'Grade IV', 'Grade V'];
  }, [schoolClasses]);

  const [enquiryCode, setEnquiryCode] = useState('');
  const [studentName, setStudentName] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState<'Female' | 'Male' | 'Other'>('Female');
  const [nationality, setNationality] = useState('Indian');
  const [bloodGroup, setBloodGroup] = useState('');
  const [applyingClass, setApplyingClass] = useState(classOptions[3] || classOptions[0] || 'Grade I');
  const [academicSession, setAcademicSession] = useState(availableSessions[0] || '2026-2027');
  const [previousSchool, setPreviousSchool] = useState('');

  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [alternateNumber, setAlternateNumber] = useState('');
  const [email, setEmail] = useState('');
  const [occupation, setOccupation] = useState('');

  const [currentAddress, setCurrentAddress] = useState('');
  const [sameAddress, setSameAddress] = useState(false);
  const [permanentAddress, setPermanentAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');

  const [parentConsent, setParentConsent] = useState(false);
  const [stagedDocs, setStagedDocs] = useState<Record<string, StagedApplicationDocument>>({});
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    applicationNumber: string;
    submittedDate: string;
    studentName: string;
    applyingClass: string;
    academicSession: string;
    fatherName: string;
    contactNumber: string;
    email: string;
    docs: StagedApplicationDocument[];
  } | null>(null);

  const handleDocumentUpload = async (
    docType: ProtectedDocType,
    docLabel: string,
    file: File | null,
  ) => {
    if (!file) return;
    setErrorMsg(null);
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowedTypes.includes(file.type)) {
      setErrorMsg(`Invalid format for "${docLabel}". Only JPG, PNG, WebP, or PDF allowed.`);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg(`"${docLabel}" exceeds the 10 MB maximum file size.`);
      return;
    }

    setUploadingSlot(docType);
    try {
      const uploaded = await uploadPrivateDocument(file, 'application');
      setStagedDocs((prev) => ({
        ...prev,
        [docType]: {
          docType,
          docLabel,
          fileName: uploaded.fileName,
          docKey: uploaded.docKey,
          secureUrl: uploaded.secureUrl,
          mimeType: uploaded.mimeType,
          sizeBytes: uploaded.sizeBytes,
        },
      }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upload document.');
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const phoneDigits = contactNumber.replace(/[^0-9]/g, '');
    const effPermanent = sameAddress ? currentAddress : permanentAddress;

    if (studentName.trim().length < 2) {
      setErrorMsg('Please enter the applicant student full name.');
      return;
    }
    if (!dob) {
      setErrorMsg('Please enter the student date of birth.');
      return;
    }
    if (!fatherName.trim() || !motherName.trim()) {
      setErrorMsg("Both Father's Name and Mother's Name are required.");
      return;
    }
    if (phoneDigits.length < 7 || phoneDigits.length > 15) {
      setErrorMsg('Please enter a valid 7 to 15 digit primary contact number.');
      return;
    }
    if (!emailRegex.test(email.trim())) {
      setErrorMsg('Please enter a valid parent email address.');
      return;
    }
    if (
      currentAddress.trim().length < 5 ||
      effPermanent.trim().length < 5 ||
      !city.trim() ||
      !stateName.trim() ||
      !postalCode.trim()
    ) {
      setErrorMsg('Please complete all residential address, city, state, and postal code fields.');
      return;
    }

    const missingRequired = admissionSettings.mandatoryDocuments.filter(
      (docCfg) => docCfg.required && !stagedDocs[docCfg.docType],
    );
    if (missingRequired.length > 0) {
      setErrorMsg(
        `Please upload required document(s): ${missingRequired.map((d) => d.label).join(', ')}.`,
      );
      return;
    }

    if (!parentConsent) {
      setErrorMsg(
        'Verifiable parent or legal guardian consent is required before submitting the application.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const docsList = Object.values(stagedDocs);
      const res = await submitAdmissionApplication(
        {
          enquiryCode: enquiryCode.trim().toUpperCase(),
          studentName,
          dob,
          gender,
          nationality,
          bloodGroup,
          applyingClass,
          academicSession,
          previousSchool,
          fatherName,
          motherName,
          guardianName,
          contactNumber,
          alternateNumber,
          email,
          occupation,
          currentAddress,
          permanentAddress: effPermanent,
          city,
          state: stateName,
          postalCode,
          parentConsentAccepted: true,
        },
        docsList,
      );

      setReceipt({
        applicationNumber: res.applicationNumber,
        submittedDate: res.submittedDate,
        studentName: studentName.trim(),
        applyingClass,
        academicSession,
        fatherName: fatherName.trim(),
        contactNumber: contactNumber.trim(),
        email: email.trim().toLowerCase(),
        docs: docsList,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to submit online admission application right now. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <SeoHead
        pageKey="admission-application"
        defaultTitle={`Online Admission Application | ${settings.schoolName}`}
      />
      <section className="bg-[#121D2F] text-white py-14 sm:py-16 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E6C088] mb-2">
            Session {settings.currentAcademicYear}
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-semibold">
            Online Admission Application
          </h1>
          <p className="mt-3 text-base text-stone-300 max-w-2xl">
            Complete the formal admission application and upload required student verification
            documents directly to the Admissions Office.
          </p>
        </div>
      </section>
      <div className="print:hidden">
        <AdmissionSubNav current="/admission-application" />
      </div>

      <section className="py-12 sm:py-16 bg-[#FAF9F6]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          {!admissionSettings.applicationsOpen && !receipt ? (
            <div className="bg-white border border-stone-200 rounded-xl p-8 text-center space-y-4">
              <h2 className="font-display text-2xl font-semibold text-[#1A1D20]">
                Online Applications Currently Closed
              </h2>
              <p className="text-sm text-stone-600 max-w-lg mx-auto">
                Formal application submissions are paused for this intake window. You may still submit
                an admission enquiry for upcoming availability.
              </p>
              <Link
                to="/admissions"
                className="inline-block px-5 py-2.5 text-sm font-semibold bg-[#162C4E] text-white rounded-lg"
              >
                Submit Admission Enquiry
              </Link>
            </div>
          ) : receipt ? (
            <div className="bg-white border border-stone-300 rounded-xl p-6 sm:p-10 space-y-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-stone-200 pb-6">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-7 h-7 text-emerald-700 shrink-0 mt-0.5 print:hidden" />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                      Application Received
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A1D20] mt-1">
                      {settings.schoolName} — Admission Acknowledgement
                    </h2>
                    <p className="text-xs text-stone-500 mt-1">
                      Submitted on <span className="font-mono">{receipt.submittedDate}</span>
                    </p>
                  </div>
                </div>
                <div className="bg-[#FAF9F6] border border-stone-200 rounded-lg px-4 py-3 text-left sm:text-right">
                  <p className="text-[11px] uppercase tracking-wider text-stone-500">
                    Application Number
                  </p>
                  <p className="font-mono text-lg font-semibold text-[#162C4E] tabular-nums">
                    {receipt.applicationNumber}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-xs text-stone-500">Applicant Student Name</p>
                  <p className="font-semibold text-[#1A1D20]">{receipt.studentName}</p>
                </div>
                <div>
                  <p className="text-xs text-stone-500">Class &amp; Academic Session</p>
                  <p className="font-semibold text-[#1A1D20]">
                    {receipt.applyingClass} · {receipt.academicSession}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-stone-500">Father / Primary Parent</p>
                  <p className="font-semibold text-[#1A1D20]">{receipt.fatherName}</p>
                </div>
                <div>
                  <p className="text-xs text-stone-500">Contact &amp; Email</p>
                  <p className="font-semibold text-[#1A1D20]">
                    {receipt.contactNumber} · {receipt.email}
                  </p>
                </div>
              </div>

              <div className="border-t border-stone-200 pt-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-3">
                  Uploaded Documents ({receipt.docs.length})
                </p>
                {receipt.docs.length === 0 ? (
                  <p className="text-xs text-stone-500">No attachments included.</p>
                ) : (
                  <ul className="divide-y divide-stone-100 border border-stone-200 rounded-lg bg-[#FAF9F6]">
                    {receipt.docs.map((d) => (
                      <li
                        key={d.docKey}
                        className="px-4 py-2.5 flex items-center justify-between text-xs"
                      >
                        <span className="font-medium text-stone-800">{d.docLabel}</span>
                        <span className="font-mono text-stone-500">
                          {d.fileName} ({(d.sizeBytes / 1024).toFixed(0)} KB)
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <p className="text-xs text-stone-600 leading-relaxed bg-stone-50 border border-stone-200 rounded-lg p-4">
                Please retain your Application Number{' '}
                <span className="font-mono font-semibold">{receipt.applicationNumber}</span> for
                all future correspondence with the Admissions Office ({settings.phone} /{' '}
                {settings.email}).
              </p>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#162C4E] text-white rounded-lg"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Acknowledgement</span>
                </button>
                <div className="flex items-center gap-4 text-sm">
                  <button
                    type="button"
                    onClick={() => {
                      setReceipt(null);
                      setStagedDocs({});
                      setStudentName('');
                      setParentConsent(false);
                    }}
                    className="text-stone-700 underline underline-offset-4"
                  >
                    Submit Another Application
                  </button>
                  <Link to="/admissions" className="font-semibold text-[#162C4E] hover:underline">
                    Back to Admissions
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-8" noValidate>
              {admissionSettings.instructions && (
                <div className="bg-white border border-stone-200 rounded-xl p-5 flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-[#162C4E] shrink-0 mt-0.5" />
                  <p className="text-xs sm:text-sm text-stone-700 leading-relaxed">
                    {admissionSettings.instructions}
                  </p>
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 bg-red-50 border border-red-200 text-red-900 rounded-xl p-4 text-sm"
                >
                  <AlertCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Section A: Student Information */}
              <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-5">
                <div className="border-b border-stone-100 pb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-mono text-xs text-[#9A6B2F]">Section A</p>
                    <h2 className="font-display text-xl font-semibold text-[#1A1D20]">
                      Student Information
                    </h2>
                  </div>
                  <div className="w-full sm:w-56">
                    <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                      Prior Enquiry ID (Optional)
                    </label>
                    <input
                      type="text"
                      value={enquiryCode}
                      onChange={(e) => setEnquiryCode(e.target.value)}
                      placeholder="e.g. ADM-2026-XXXX"
                      className="w-full px-3 py-1.5 text-xs font-mono border border-stone-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Student Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={studentName}
                      onChange={(e) => setStudentName(e.target.value)}
                      placeholder="Full legal name of student"
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Date of Birth *
                    </label>
                    <input
                      type="date"
                      required
                      value={dob}
                      onChange={(e) => setDob(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Gender *
                    </label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value as 'Female' | 'Male' | 'Other')}
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg bg-white"
                    >
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Nationality *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={nationality}
                      onChange={(e) => setNationality(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Class Applying For *
                    </label>
                    <select
                      value={applyingClass}
                      onChange={(e) => setApplyingClass(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg bg-white"
                    >
                      {classOptions.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Academic Session *
                    </label>
                    <select
                      value={academicSession}
                      onChange={(e) => setAcademicSession(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg bg-white"
                    >
                      {availableSessions.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Blood Group (Optional)
                    </label>
                    <select
                      value={bloodGroup}
                      onChange={(e) => setBloodGroup(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg bg-white"
                    >
                      <option value="">Select if known</option>
                      {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Previous School (if applicable)
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      value={previousSchool}
                      onChange={(e) => setPreviousSchool(e.target.value)}
                      placeholder="Current / last attended school"
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Section B: Parent / Guardian Information */}
              <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-5">
                <div className="border-b border-stone-100 pb-3">
                  <p className="font-mono text-xs text-[#9A6B2F]">Section B</p>
                  <h2 className="font-display text-xl font-semibold text-[#1A1D20]">
                    Parent / Guardian Information
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Father&apos;s Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={fatherName}
                      onChange={(e) => setFatherName(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Mother&apos;s Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={motherName}
                      onChange={(e) => setMotherName(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Guardian Name (if different from parents)
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={guardianName}
                      onChange={(e) => setGuardianName(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Parent Occupation
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={occupation}
                      onChange={(e) => setOccupation(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Primary Contact Number *
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={30}
                      value={contactNumber}
                      onChange={(e) => setContactNumber(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Alternate Phone Number
                    </label>
                    <input
                      type="tel"
                      maxLength={30}
                      value={alternateNumber}
                      onChange={(e) => setAlternateNumber(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Official Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      maxLength={200}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="parent@example.com"
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Section C: Address Details */}
              <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-5">
                <div className="border-b border-stone-100 pb-3">
                  <p className="font-mono text-xs text-[#9A6B2F]">Section C</p>
                  <h2 className="font-display text-xl font-semibold text-[#1A1D20]">
                    Address Details
                  </h2>
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Current Residential Address *
                    </label>
                    <textarea
                      rows={2}
                      required
                      maxLength={500}
                      value={currentAddress}
                      onChange={(e) => setCurrentAddress(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700">
                    <input
                      type="checkbox"
                      checked={sameAddress}
                      onChange={(e) => {
                        setSameAddress(e.target.checked);
                        if (e.target.checked) setPermanentAddress(currentAddress);
                      }}
                    />
                    <span>Permanent address is the same as current residential address</span>
                  </label>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Permanent Address *
                    </label>
                    <textarea
                      rows={2}
                      required
                      maxLength={500}
                      disabled={sameAddress}
                      value={sameAddress ? currentAddress : permanentAddress}
                      onChange={(e) => setPermanentAddress(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg disabled:bg-stone-50"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                        City *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                        State *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={stateName}
                        onChange={(e) => setStateName(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                        Postal / PIN Code *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={24}
                        value={postalCode}
                        onChange={(e) => setPostalCode(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Section D: Protected Document Uploads */}
              <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-5">
                <div className="border-b border-stone-100 pb-3">
                  <p className="font-mono text-xs text-[#9A6B2F]">Section D</p>
                  <h2 className="font-display text-xl font-semibold text-[#1A1D20]">
                    Document Uploads (Protected Storage)
                  </h2>
                  <p className="text-xs text-stone-600 mt-1">
                    Accepted formats: JPG, PNG, WebP, or PDF (max 10 MB per document).
                  </p>
                </div>

                <div className="space-y-3">
                  {admissionSettings.mandatoryDocuments.map((docCfg) => {
                    const staged = stagedDocs[docCfg.docType];
                    const isUploading = uploadingSlot === docCfg.docType;
                    return (
                      <div
                        key={docCfg.docType}
                        className="border border-stone-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#1A1D20]">
                            {docCfg.label}{' '}
                            <span className="text-xs font-normal text-stone-500">
                              {docCfg.required ? '(Required)' : '(Optional)'}
                            </span>
                          </p>
                          <p className="text-xs text-stone-600 mt-0.5">{docCfg.description}</p>
                          {staged && (
                            <p className="text-xs text-emerald-800 font-mono mt-1.5 inline-flex items-center gap-1.5">
                              <FileCheck2 className="w-3.5 h-3.5" />
                              <span>
                                {staged.fileName} ({(staged.sizeBytes / 1024).toFixed(0)} KB)
                              </span>
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {staged && (
                            <button
                              type="button"
                              onClick={() =>
                                setStagedDocs((prev) => {
                                  const next = { ...prev };
                                  delete next[docCfg.docType];
                                  return next;
                                })
                              }
                              className="p-2 text-red-600 hover:bg-red-50 rounded-lg border border-stone-200"
                              title="Remove uploaded file"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                          <label className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold border border-stone-300 rounded-lg bg-[#FAF9F6] hover:bg-stone-100 text-[#1A1D20]">
                            <Upload className="w-3.5 h-3.5" />
                            <span>
                              {isUploading
                                ? 'Uploading...'
                                : staged
                                  ? 'Replace File'
                                  : 'Choose File'}
                            </span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,application/pdf"
                              className="hidden"
                              disabled={isUploading}
                              onChange={(e) => {
                                const file = e.target.files?.[0] || null;
                                void handleDocumentUpload(docCfg.docType, docCfg.label, file);
                                e.target.value = '';
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Section E: Verifiable Parent Consent & Submit */}
              <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-5">
                <div className="border-b border-stone-100 pb-3">
                  <p className="font-mono text-xs text-[#9A6B2F]">Section E</p>
                  <h2 className="font-display text-xl font-semibold text-[#1A1D20]">
                    Parent / Guardian Declaration &amp; Consent
                  </h2>
                </div>
                <label className="flex items-start gap-3 text-sm text-stone-700 leading-relaxed cursor-pointer">
                  <input
                    type="checkbox"
                    checked={parentConsent}
                    onChange={(e) => setParentConsent(e.target.checked)}
                    className="mt-1 shrink-0"
                  />
                  <span>
                    I confirm that I am the parent or legal guardian of the applicant and that all
                    particulars and uploaded documents are accurate. I provide verifiable consent for{' '}
                    {settings.schoolName} to process my child&apos;s personal and academic admission
                    records securely for admission evaluation and enrollment administration.
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                  <Link to="/admissions" className="text-sm text-stone-600 hover:underline">
                    Need help? Submit a quick enquiry first
                  </Link>
                  <button
                    type="submit"
                    disabled={submitting || uploadingSlot !== null}
                    className="px-6 py-3 text-sm font-semibold text-white rounded-lg disabled:opacity-50"
                    style={{ backgroundColor: settings.primaryColor || '#162C4E' }}
                  >
                    {submitting ? 'Submitting Application...' : 'Submit Online Application'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
