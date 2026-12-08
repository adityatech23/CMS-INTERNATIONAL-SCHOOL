import React, { useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { useSchoolData } from '../../context/SchoolDataContext';
import { submitContactEnquiry } from '../../services/cmsService';

export function ContactEnquiryForm() {
  const { settings } = useSchoolData();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [honeypot, setHoneypot] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [referenceCode, setReferenceCode] = useState<string | null>(null);
  const [lastSubmitAt, setLastSubmitAt] = useState(0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (honeypot.trim() !== '') {
      setErrorMsg('Unable to submit enquiry.');
      return;
    }

    if (Date.now() - lastSubmitAt < 8000) {
      setErrorMsg('Please wait a few seconds before sending another message.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const phoneDigits = phone.replace(/[^0-9]/g, '');

    if (name.trim().length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (!emailRegex.test(email.trim())) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (phoneDigits.length < 7 || phoneDigits.length > 15) {
      setErrorMsg('Please enter a valid contact number.');
      return;
    }
    if (subject.trim().length < 2) {
      setErrorMsg('Please enter a subject.');
      return;
    }
    if (message.trim().length < 5) {
      setErrorMsg('Please enter a message of at least 5 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const ref = await submitContactEnquiry({
        name,
        email,
        phone,
        subject,
        message,
      });
      setLastSubmitAt(Date.now());
      setReferenceCode(ref);
      setName('');
      setEmail('');
      setPhone('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not send your message right now. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (referenceCode) {
    return (
      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h3 className="font-display text-lg font-semibold text-emerald-950">
              Message Received
            </h3>
            <p className="text-sm text-emerald-900 mt-1.5 leading-relaxed">
              Thank you for contacting {settings.schoolName}. Our office staff will respond within one
              working day.
            </p>
            <p className="mt-3 text-xs font-mono font-semibold text-emerald-900 tabular-nums">
              Reference ID: {referenceCode}
            </p>
            <button
              type="button"
              onClick={() => setReferenceCode(null)}
              className="mt-4 text-xs font-semibold text-emerald-800 underline underline-offset-4"
            >
              Send another message
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <input
        type="text"
        name="contact_hp"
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
          className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-900 rounded-lg p-3 text-sm"
        >
          <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="cnt-name" className="block text-xs font-semibold text-stone-700 mb-1.5">
            Your Name *
          </label>
          <input
            id="cnt-name"
            type="text"
            required
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name"
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#162C4E]/20 focus:border-[#162C4E]"
          />
        </div>
        <div>
          <label htmlFor="cnt-email" className="block text-xs font-semibold text-stone-700 mb-1.5">
            Email Address *
          </label>
          <input
            id="cnt-email"
            type="email"
            required
            maxLength={200}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#162C4E]/20 focus:border-[#162C4E]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="cnt-phone" className="block text-xs font-semibold text-stone-700 mb-1.5">
            Phone Number *
          </label>
          <input
            id="cnt-phone"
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
          <label htmlFor="cnt-subject" className="block text-xs font-semibold text-stone-700 mb-1.5">
            Subject *
          </label>
          <input
            id="cnt-subject"
            type="text"
            required
            maxLength={200}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="e.g. Campus visit or general enquiry"
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#162C4E]/20 focus:border-[#162C4E]"
          />
        </div>
      </div>

      <div>
        <label htmlFor="cnt-message" className="block text-xs font-semibold text-stone-700 mb-1.5">
          Message *
        </label>
        <textarea
          id="cnt-message"
          rows={4}
          required
          maxLength={3000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="How can our school office assist you?"
          className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#162C4E]/20 focus:border-[#162C4E]"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="px-6 py-2.5 text-sm font-semibold text-white rounded-lg transition-opacity hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
        style={{ backgroundColor: settings.primaryColor || '#162C4E' }}
      >
        {submitting ? 'Sending Message...' : 'Send Message'}
      </button>
    </form>
  );
}
