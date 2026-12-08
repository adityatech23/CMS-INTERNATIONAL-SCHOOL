import React, { useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { useSchoolData } from '../../context/SchoolDataContext';
import { submitAdmissionEnquiry } from '../../services/cmsService';

export function AdmissionEnquiryForm() {
  const { settings, classes } = useSchoolData();
  const [studentName, setStudentName] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState<'Female' | 'Male' | 'Other'>('Female');
  const [classApplyingFor, setClassApplyingFor] = useState('Grade I');
  const [parentName, setParentName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [previousSchool, setPreviousSchool] = useState('');
  const [message, setMessage] = useState('');
  const [honeypot, setHoneypot] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const [lastSubmitAt, setLastSubmitAt] = useState(0);

  const classOptions = [
    'Nursery',
    'LKG',
    'UKG',
    'Grade I',
    'Grade II',
    'Grade III',
    'Grade IV',
    'Grade V',
    'Grade VI',
    'Grade VII',
    'Grade VIII',
    'Grade IX',
    'Grade XI (Science)',
    'Grade XI (Commerce)',
    'Grade XI (Humanities)',
    ...classes.map((c) => c.className).filter((name) => !name.includes('to')),
  ].filter((v, i, a) => a.indexOf(v) === i);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (honeypot.trim() !== '') {
      setErrorMsg('Unable to process submission.');
      return;
    }

    if (Date.now() - lastSubmitAt < 8000) {
      setErrorMsg('Please wait a few seconds before submitting another enquiry.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const phoneDigits = phone.replace(/[^0-9]/g, '');

    if (studentName.trim().length < 2) {
      setErrorMsg('Please enter the student full name.');
      return;
    }
    if (!dob) {
      setErrorMsg('Please provide the student date of birth.');
      return;
    }
    if (parentName.trim().length < 2) {
      setErrorMsg('Please enter the parent or guardian full name.');
      return;
    }
    if (phoneDigits.length < 7 || phoneDigits.length > 15) {
      setErrorMsg('Please enter a valid 7 to 15 digit contact phone number.');
      return;
    }
    if (!emailRegex.test(email.trim())) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (address.trim().length < 5) {
      setErrorMsg('Please enter a complete residential address.');
      return;
    }

    setSubmitting(true);
    try {
      const code = await submitAdmissionEnquiry({
        studentName,
        dob,
        gender,
        classApplyingFor,
        parentName,
        phone,
        email,
        address,
        previousSchool,
        message,
        academicYear: settings.currentAcademicYear || '2026-2027',
      });
      setLastSubmitAt(Date.now());
      setSubmittedCode(code);
      setStudentName('');
      setDob('');
      setParentName('');
      setPhone('');
      setEmail('');
      setAddress('');
      setPreviousSchool('');
      setMessage('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to submit your enquiry right now. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedCode) {
    return (
      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6 sm:p-8">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h3 className="font-display text-xl font-semibold text-emerald-950">
              Admission Enquiry Submitted
            </h3>
            <p className="text-sm text-emerald-900 mt-2 leading-relaxed">
              Thank you for expressing interest in {settings.schoolName}. Our Admissions Office has
              recorded your enquiry and will contact you shortly to schedule an interaction.
            </p>
            <div className="mt-4 inline-flex items-center gap-2 bg-white border border-emerald-200 rounded-lg px-4 py-2 text-sm">
              <span className="text-stone-600">Reference ID:</span>
              <span className="font-mono font-semibold text-emerald-900 tabular-nums">
                {submittedCode}
              </span>
            </div>
            <div className="mt-5">
              <button
                type="button"
                onClick={() => setSubmittedCode(null)}
                className="text-sm font-medium text-emerald-800 underline underline-offset-4 hover:text-emerald-950"
              >
                Submit another enquiry
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {/* Anti-spam honeypot */}
      <input
        type="text"
        name="website_url"
        value={honeypot}
        onChange={(e) => setHoneypot(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        className="hidden"
        aria-hidden="true"
      />

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 bg-red-50 border border-red-200 text-red-900 rounded-lg p-3.5 text-sm"
        >
          <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="adm-student-name" className="block text-xs font-semibold text-stone-700 mb-1.5">
            Student Full Name *
          </label>
          <input
            id="adm-student-name"
            type="text"
            required
            maxLength={120}
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
            placeholder="e.g. Aarav Sharma"
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#162C4E]/20 focus:border-[#162C4E]"
          />
        </div>

        <div>
          <label htmlFor="adm-dob" className="block text-xs font-semibold text-stone-700 mb-1.5">
            Date of Birth *
          </label>
          <input
            id="adm-dob"
            type="date"
            required
            value={dob}
            onChange={(e) => setDob(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#162C4E]/20 focus:border-[#162C4E]"
          />
        </div>

        <div>
          <label htmlFor="adm-gender" className="block text-xs font-semibold text-stone-700 mb-1.5">
            Gender *
          </label>
          <select
            id="adm-gender"
            value={gender}
            onChange={(e) => setGender(e.target.value as 'Female' | 'Male' | 'Other')}
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#162C4E]/20 focus:border-[#162C4E]"
          >
            <option value="Female">Female</option>
            <option value="Male">Male</option>
            <option value="Other">Other</option>
          </select>
        </div>

        <div>
          <label htmlFor="adm-class" className="block text-xs font-semibold text-stone-700 mb-1.5">
            Class Applying For *
          </label>
          <select
            id="adm-class"
            value={classApplyingFor}
            onChange={(e) => setClassApplyingFor(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#162C4E]/20 focus:border-[#162C4E]"
          >
            {classOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="adm-parent" className="block text-xs font-semibold text-stone-700 mb-1.5">
            Parent / Guardian Name *
          </label>
          <input
            id="adm-parent"
            type="text"
            required
            maxLength={120}
            value={parentName}
            onChange={(e) => setParentName(e.target.value)}
            placeholder="Full name of parent or guardian"
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#162C4E]/20 focus:border-[#162C4E]"
          />
        </div>

        <div>
          <label htmlFor="adm-phone" className="block text-xs font-semibold text-stone-700 mb-1.5">
            Contact Phone Number *
          </label>
          <input
            id="adm-phone"
            type="tel"
            required
            maxLength={30}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98765 43210"
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#162C4E]/20 focus:border-[#162C4E]"
          />
        </div>

        <div>
          <label htmlFor="adm-email" className="block text-xs font-semibold text-stone-700 mb-1.5">
            Email Address *
          </label>
          <input
            id="adm-email"
            type="email"
            required
            maxLength={200}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="parent@example.com"
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#162C4E]/20 focus:border-[#162C4E]"
          />
        </div>

        <div>
          <label htmlFor="adm-prev-school" className="block text-xs font-semibold text-stone-700 mb-1.5">
            Previous School (if applicable)
          </label>
          <input
            id="adm-prev-school"
            type="text"
            maxLength={160}
            value={previousSchool}
            onChange={(e) => setPreviousSchool(e.target.value)}
            placeholder="Name of current or previous school"
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#162C4E]/20 focus:border-[#162C4E]"
          />
        </div>
      </div>

      <div>
        <label htmlFor="adm-address" className="block text-xs font-semibold text-stone-700 mb-1.5">
          Residential Address *
        </label>
        <input
          id="adm-address"
          type="text"
          required
          maxLength={500}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="Street address, locality, city, postal code"
          className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#162C4E]/20 focus:border-[#162C4E]"
        />
      </div>

      <div>
        <label htmlFor="adm-message" className="block text-xs font-semibold text-stone-700 mb-1.5">
          Additional Notes or Questions
        </label>
        <textarea
          id="adm-message"
          rows={3}
          maxLength={2000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Share transport needs, preferred tour timing, or questions for our counselors..."
          className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#162C4E]/20 focus:border-[#162C4E]"
        />
      </div>

      <div className="flex items-center justify-between gap-4 pt-1">
        <p className="text-xs text-stone-500">
          Academic Session: <span className="font-medium text-stone-700">{settings.currentAcademicYear}</span>
        </p>
        <button
          type="submit"
          disabled={submitting}
          className="px-6 py-2.5 text-sm font-semibold text-white rounded-lg transition-opacity hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
          style={{ backgroundColor: settings.primaryColor || '#162C4E' }}
        >
          {submitting ? 'Submitting Enquiry...' : 'Submit Admission Enquiry'}
        </button>
      </div>
    </form>
  );
}
