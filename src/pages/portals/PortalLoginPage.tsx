import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  KeyRound,
  Lock,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';

type PortalRoleHint = 'parent' | 'teacher' | 'admin';

export function PortalLoginPage() {
  const {
    user,
    role,
    authReady,
    authError,
    isStaff,
    isParent,
    canAccessTeacherPortal,
    canAccessParentPortal,
    signInWithGoogle,
    signInWithEmailPassword,
    sendPasswordReset,
    signOut,
  } = useAuth();
  const { settings } = useSchoolData();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialHint = (searchParams.get('portal') as PortalRoleHint) || 'parent';
  const [portalHint, setPortalHint] = useState<PortalRoleHint>(
    initialHint === 'teacher' || initialHint === 'admin' ? initialHint : 'parent',
  );
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [showResetForm, setShowResetForm] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!authReady || !user) return;
    if (portalHint === 'parent' && canAccessParentPortal) {
      navigate('/parent/dashboard', { replace: true });
      return;
    }
    if (portalHint === 'teacher' && canAccessTeacherPortal) {
      navigate('/teacher/dashboard', { replace: true });
      return;
    }
    if (portalHint === 'admin' && isStaff) {
      navigate('/admin/dashboard', { replace: true });
      return;
    }
    // Fallback automatic routing by verified role if user only holds one portal
    if (canAccessParentPortal && !isStaff) {
      navigate('/parent/dashboard', { replace: true });
    } else if (role === 'teacher' && canAccessTeacherPortal) {
      navigate('/teacher/dashboard', { replace: true });
    } else if (isStaff) {
      navigate('/admin/dashboard', { replace: true });
    }
  }, [
    authReady,
    user,
    role,
    portalHint,
    isStaff,
    isParent,
    canAccessTeacherPortal,
    canAccessParentPortal,
    navigate,
  ]);

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setLocalError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setLocalError(null);
    try {
      await signInWithEmailPassword(email, password);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Email/password sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setLocalError(null);
    setResetSuccess(null);
    try {
      await sendPasswordReset(resetEmail);
      setResetSuccess(`Password reset email sent to ${resetEmail}. Check your inbox.`);
      setShowResetForm(false);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to send password reset email.');
    } finally {
      setBusy(false);
    }
  };

  const portalMeta: Record<PortalRoleHint, { title: string; desc: string; icon: React.ComponentType<{ className?: string }> }> = {
    parent: {
      title: 'Parent & Guardian Portal',
      desc: 'Track child attendance, view fee ledgers & receipts, make online payments, review homework, and message faculty.',
      icon: Users,
    },
    teacher: {
      title: 'Faculty & Teacher Portal',
      desc: 'Mark daily class attendance, publish homework & assignments, review student rosters, and respond to assigned parent queries.',
      icon: BookOpen,
    },
    admin: {
      title: 'School Administration & CMS',
      desc: 'Manage institution CMS, admissions, students, staff roles, attendance policies, fee structures, and teacher/parent accounts.',
      icon: ShieldCheck,
    },
  };

  const ActiveIcon = portalMeta[portalHint].icon;
  const hasAnyPortalAccess = isStaff || canAccessParentPortal || canAccessTeacherPortal;

  return (
    <div className="min-h-screen bg-[#FAF9F6] flex flex-col justify-center items-center px-4 py-12">
      <div className="max-w-lg w-full bg-white border border-stone-200 rounded-xl p-7 sm:p-8 shadow-sm space-y-6">
        <div className="flex items-center justify-between gap-3 border-b border-stone-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#162C4E] text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9A6B2F]">
                Digital Campus Portal
              </p>
              <h1 className="font-display text-xl font-semibold text-[#1A1D20]">
                {settings.schoolName}
              </h1>
            </div>
          </div>
          <Lock className="w-4 h-4 text-stone-400 shrink-0" />
        </div>

        {/* Role Switcher Tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-1 bg-stone-100 rounded-lg text-xs">
          {(
            [
              ['parent', 'Parent'],
              ['teacher', 'Teacher'],
              ['admin', 'Admin / Staff'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setPortalHint(key);
                setLocalError(null);
              }}
              className={`py-2 px-2 font-semibold rounded-md transition-colors whitespace-nowrap ${
                portalHint === key
                  ? 'bg-[#162C4E] text-white shadow-sm'
                  : 'text-stone-700 hover:bg-white/70'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="bg-[#FAF9F6] border border-stone-200 rounded-lg p-4 flex items-start gap-3">
          <ActiveIcon className="w-5 h-5 text-[#162C4E] shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-semibold text-stone-900">{portalMeta[portalHint].title}</p>
            <p className="text-stone-600 leading-relaxed">{portalMeta[portalHint].desc}</p>
          </div>
        </div>

        {(authError || localError) && (
          <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-900 rounded-lg p-3 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
            <span>{localError || authError}</span>
          </div>
        )}

        {resetSuccess && (
          <div className="flex items-start gap-2 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg p-3 text-xs">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
            <span>{resetSuccess}</span>
          </div>
        )}

        {/* Signed-in state check */}
        {authReady && user ? (
          hasAnyPortalAccess ? (
            <div className="space-y-3 bg-stone-50 border border-stone-200 rounded-lg p-4 text-xs">
              <p className="text-stone-700">
                Signed in as <strong className="font-mono">{user.email}</strong> ({role.replace(/_/g, ' ')}).
              </p>
              <div className="flex flex-wrap gap-2">
                {canAccessParentPortal && (
                  <Link
                    to="/parent/dashboard"
                    className="px-3.5 py-2 bg-[#162C4E] text-white font-semibold rounded-lg"
                  >
                    Open Parent Portal
                  </Link>
                )}
                {canAccessTeacherPortal && (
                  <Link
                    to="/teacher/dashboard"
                    className="px-3.5 py-2 bg-[#162C4E] text-white font-semibold rounded-lg"
                  >
                    Open Teacher Portal
                  </Link>
                )}
                {isStaff && (
                  <Link
                    to="/admin/dashboard"
                    className="px-3.5 py-2 border border-stone-300 bg-white text-stone-800 font-semibold rounded-lg"
                  >
                    Open Admin Dashboard
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="px-3.5 py-2 border border-stone-300 text-stone-700 rounded-lg hover:bg-white"
                >
                  Sign Out
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-xs text-amber-950 space-y-1.5">
                <p className="font-semibold">Portal Account Pending Activation</p>
                <p>
                  You signed in as <span className="font-mono">{user.email}</span>, which does not
                  currently have an active Teacher, Parent, or Staff account linked at{' '}
                  {settings.schoolName}.
                </p>
                <p>
                  If you are a parent or faculty member, ask the school office to register and
                  activate <span className="font-mono">{user.email}</span> in the portal directory.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void signOut()}
                className="w-full py-2.5 text-sm font-semibold border border-stone-300 rounded-lg hover:bg-stone-50"
              >
                Sign Out &amp; Switch Account
              </button>
            </div>
          )
        ) : (
          <div className="space-y-4">
            <button
              type="button"
              disabled={busy || !authReady}
              onClick={() => void handleGoogleSignIn()}
              className="w-full py-3 px-4 text-sm font-semibold bg-[#162C4E] text-white rounded-lg hover:opacity-95 transition-opacity disabled:opacity-50"
            >
              {busy ? 'Authenticating...' : 'Continue with Google'}
            </button>

            <div className="flex items-center justify-between text-xs text-stone-500">
              <button
                type="button"
                onClick={() => {
                  setShowEmailForm(!showEmailForm);
                  setShowResetForm(false);
                }}
                className="font-medium text-[#162C4E] hover:underline"
              >
                {showEmailForm ? 'Hide Email / Password Form' : 'Sign in with Email & Password'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowResetForm(!showResetForm);
                  setShowEmailForm(false);
                }}
                className="inline-flex items-center gap-1 hover:text-[#162C4E]"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Forgot Password?</span>
              </button>
            </div>

            {showEmailForm && (
              <form
                onSubmit={handleEmailLogin}
                className="space-y-3 border border-stone-200 rounded-lg p-4 bg-stone-50 text-xs"
              >
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">
                    Registered School Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Password</label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 font-semibold bg-[#162C4E] text-white rounded-lg disabled:opacity-50"
                >
                  {busy ? 'Signing in...' : 'Sign In'}
                </button>
              </form>
            )}

            {showResetForm && (
              <form
                onSubmit={handlePasswordReset}
                className="space-y-3 border border-stone-200 rounded-lg p-4 bg-stone-50 text-xs"
              >
                <p className="font-semibold text-stone-800">Reset Portal Password</p>
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="Enter your registered email address..."
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2 font-semibold bg-[#9A6B2F] text-white rounded-lg disabled:opacity-50"
                >
                  {busy ? 'Sending...' : 'Send Password Reset Email'}
                </button>
              </form>
            )}
          </div>
        )}

        <div className="pt-4 border-t border-stone-200 flex items-center justify-between text-xs text-stone-500">
          <Link to="/" className="inline-flex items-center gap-1.5 hover:text-[#162C4E]">
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to School Website</span>
          </Link>
          <span>Role-Verified Portal</span>
        </div>
      </div>
    </div>
  );
}
