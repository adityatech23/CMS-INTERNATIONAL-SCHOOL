import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';

export function AdminLoginPage() {
  const { user, isStaff, authReady, authError, signInWithGoogle, signOut } = useAuth();
  const { settings } = useSchoolData();
  const navigate = useNavigate();
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    if (authReady && user && isStaff) {
      navigate('/admin/dashboard', { replace: true });
    }
  }, [authReady, user, isStaff, navigate]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch {
      // handled in authError
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] flex flex-col justify-center items-center px-4 py-12">
      <div className="max-w-md w-full bg-white border border-stone-200 rounded-xl p-8 shadow-sm space-y-6">
        <div className="space-y-2">
          <div className="w-10 h-10 rounded-lg bg-[#162C4E] text-white flex items-center justify-center">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-[#1A1D20] pt-2">
            School CMS Sign In
          </h1>
          <p className="text-sm text-stone-600">
            Authorized administrators and content editors for{' '}
            <span className="font-medium text-stone-800">{settings.schoolName}</span>.
          </p>
        </div>

        {authError && (
          <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-900 rounded-lg p-3 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
            <span>{authError}</span>
          </div>
        )}

        {authReady && user && !isStaff ? (
          <div className="space-y-4">
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-xs text-amber-950 space-y-1">
              <p className="font-semibold">Access Restricted</p>
              <p>
                Signed in as <span className="font-mono">{user.email}</span>, which does not currently
                hold an administrator or content editor role for this institution.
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
        ) : (
          <button
            type="button"
            disabled={signingIn || !authReady}
            onClick={() => void handleGoogleSignIn()}
            className="w-full py-3 px-4 text-sm font-semibold bg-[#162C4E] text-white rounded-lg hover:opacity-95 transition-opacity disabled:opacity-50"
          >
            {signingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>
        )}

        <div className="pt-4 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
          <Link to="/" className="inline-flex items-center gap-1.5 hover:text-[#162C4E]">
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Return to School Website</span>
          </Link>
          <Link to="/portal/login" className="font-semibold text-[#162C4E] hover:underline">
            Parent &amp; Teacher Portals &rarr;
          </Link>
        </div>
      </div>
    </div>
  );
}
