'use client';

import { useState, Suspense, useEffect } from 'react';
import { createAuthBrowserClient } from '@/lib/supabase/client';
import Logo from '@/components/nav/Logo';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';

type Mode = 'signin' | 'signup';

export default function LoginPage() {
  return (
    <Suspense fallback={
      <main className="min-h-[70vh] flex items-center justify-center px-4">
        <div className="h-6 w-6 border-2 border-black border-t-transparent rounded-full animate-spin" />
      </main>
    }>
      <LoginContent />
    </Suspense>
  );
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get('redirect') || '/';
  const [mode, setMode] = useState<Mode>(
    searchParams.get('mode') === 'signup' ? 'signup' : 'signin',
  );

  useEffect(() => {
    setMode(searchParams.get('mode') === 'signup' ? 'signup' : 'signin');
  }, [searchParams]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [discordLoading, setDiscordLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState(searchParams.get('error') || '');
  const [success, setSuccess] = useState('');

  const handleOAuth = async (provider: 'discord' | 'google') => {
    setError('');
    setSuccess('');
    if (provider === 'discord') setDiscordLoading(true);
    else setGoogleLoading(true);

    const supabase = createAuthBrowserClient();
    if (!supabase) {
      setError('Auth not configured. Set Supabase env vars in Vercel.');
      setDiscordLoading(false);
      setGoogleLoading(false);
      return;
    }

    const safeNext = redirectTo.startsWith('/') ? redirectTo : '/';
    document.cookie = `ow_auth_next=${encodeURIComponent(safeNext)}; path=/; max-age=600; SameSite=Lax`;
    const callbackUrl = `${window.location.origin}/auth/callback`;

    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: callbackUrl,
        ...(provider === 'discord' ? { scopes: 'identify email' } : {}),
      },
    });

    if (oauthError) {
      setError(oauthError.message || `Could not start ${provider} sign in.`);
      setDiscordLoading(false);
      setGoogleLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (mode === 'signup' && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    const supabase = createAuthBrowserClient();
    if (!supabase) {
      setError('Auth not configured. Set Supabase env vars in Vercel.');
      setLoading(false);
      return;
    }

    if (mode === 'signup') {
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({ email, password });
      if (signUpError) {
        setError(signUpError.message);
        setLoading(false);
        return;
      }
      // If Supabase returns a session immediately, email confirmation is OFF — redirect now.
      // If no session, confirmation email was sent — tell the user to check their inbox.
      if (signUpData.session) {
        setSuccess(`Account created! Redirecting…`);
        setTimeout(() => { window.location.href = redirectTo; }, 800);
      } else {
        setSuccess(`Check your inbox — we sent a confirmation link to ${email}.`);
        setLoading(false);
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setError(error.message);
      } else {
        setSuccess(`Signed in as ${email}. Redirecting to ${redirectTo}…`);
        setTimeout(() => { window.location.href = redirectTo; }, 800);
      }
    }
    setLoading(false);
  };

  return (
    <main className="min-h-[70vh] flex items-center justify-center px-4">
      <div className="w-full max-w-sm">

        {/* Masthead mini */}
        <div className="flex flex-col items-center mb-10 gap-2">
          <Logo size="lg" />
          <p className="text-[0.65rem] tracking-[0.2em] text-gray-400 font-sans uppercase">
            Space · Engineering · Science
          </p>
        </div>

        {/* Card */}
        <div className="border-2 border-black bg-white p-8">
          <h1 className="text-xl font-black tracking-tight mb-1">
            {mode === 'signin' ? 'Sign in' : 'Create account'}
          </h1>
          <p className="text-sm text-gray-500 mb-8">
            Save articles, track your reading, and personalise your feed.
          </p>

          {error && (
            <div className="mb-4 px-3 py-2 bg-red-50 border border-red-200 text-red-700 text-sm rounded">
              {error}
            </div>
          )}
          {success && (
            <div className="mb-4 px-3 py-2 bg-green-50 border border-green-200 text-green-700 text-sm rounded">
              {success}
            </div>
          )}

          {/* OAuth Providers */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => handleOAuth('discord')}
              disabled={discordLoading || googleLoading || loading}
              className="w-full bg-[#5865F2] hover:bg-[#4752C4] text-white px-4 py-3 font-bold text-sm tracking-wide transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2.5"
            >
              {discordLoading ? (
                <span className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                </svg>
              )}
              {mode === 'signin' ? 'Sign in with Discord' : 'Sign up with Discord'}
            </button>

            <button
              type="button"
              onClick={() => handleOAuth('google')}
              disabled={discordLoading || googleLoading || loading}
              className="w-full border-2 border-black bg-white hover:bg-gray-50 text-black px-4 py-3 font-bold text-sm tracking-wide transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2.5"
            >
              {googleLoading ? (
                <span className="h-4 w-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
              ) : (
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.37 24 12 24Z" />
                  <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.37 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                </svg>
              )}
              {mode === 'signin' ? 'Continue with Google' : 'Sign up with Google'}
            </button>
          </div>

          <div className="relative my-6 flex items-center">
            <div className="flex-grow border-t border-gray-200" />
            <span className="mx-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
              or with email
            </span>
            <div className="flex-grow border-t border-gray-200" />
          </div>

          {/* Email / Password form */}
          <form onSubmit={handleEmailAuth} className="space-y-3">
            <input
              type="email"
              placeholder="Email address"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              className="w-full border-2 border-gray-200 focus:border-black outline-none px-3 py-2.5 text-sm transition-colors"
            />
            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              minLength={6}
              className="w-full border-2 border-gray-200 focus:border-black outline-none px-3 py-2.5 text-sm transition-colors"
            />
            {mode === 'signup' && (
              <input
                type="password"
                placeholder="Confirm password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                required
                minLength={6}
                className="w-full border-2 border-gray-200 focus:border-black outline-none px-3 py-2.5 text-sm transition-colors"
              />
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-black text-white px-4 py-3 font-bold text-sm tracking-wide hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {loading && <span className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />}
              {mode === 'signin' ? 'Sign in with Email' : 'Create Account'}
            </button>
          </form>

          {/* Toggle mode */}
          <p className="text-center text-xs text-gray-500 mt-5">
            {mode === 'signin' ? (
              <>No account?{' '}
                <button onClick={() => { setMode('signup'); setError(''); setSuccess(''); setConfirmPassword(''); }} className="font-bold underline hover:text-black">
                  Create one
                </button>
              </>
            ) : (
              <>Already have an account?{' '}
                <button onClick={() => { setMode('signin'); setError(''); setSuccess(''); setConfirmPassword(''); }} className="font-bold underline hover:text-black">
                  Sign in
                </button>
              </>
            )}
          </p>

          <p className="text-[11px] text-gray-400 text-center mt-5 leading-relaxed">
            By signing in you agree to our{' '}
            <Link href="/terms-of-service" className="underline hover:text-black">Terms</Link>{' '}
            and{' '}
            <Link href="/privacy-policy" className="underline hover:text-black">Privacy Policy</Link>.
          </p>
        </div>

        <p className="text-center text-xs text-gray-400 mt-6">
          <Link href="/" className="hover:text-black underline">← Back to OzoneNews</Link>
        </p>
      </div>
    </main>
  );
}
