'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Eye, EyeOff, KeyRound, LockKeyhole, Mail, UserRound } from 'lucide-react';
import AuthLayout from '@/components/AuthLayout';
import { useAuth } from '@/context/AuthContext';
import { apiFetch } from '@/lib/apiFetch.js';
import { evaluatePasswordStrength } from '@/lib/password-policy.js';

export default function LoginPage() {
  const router = useRouter();
  const { addToast, setUser } = useAuth();
  const [setupRequired, setSetupRequired] = useState(false);
  const [tokenRequired, setTokenRequired] = useState(false);
  const [checking, setChecking] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [setupToken, setSetupToken] = useState('');

  const passwordStrength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const passwordsMatch = password.length > 0 && password === confirmPassword;

  useEffect(() => {
    let active = true;
    apiFetch('/api/auth/setup')
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || 'Database connection unavailable');
        if (active) {
          setSetupRequired(Boolean(result.data?.setupRequired));
          setTokenRequired(Boolean(result.data?.tokenRequired));
        }
      })
      .catch((error) => {
        if (active) setErrorMsg(error.message);
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => { active = false; };
  }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMsg('');

    if (setupRequired) {
      if (!passwordStrength.isValid) {
        setErrorMsg('Password must be 12+ characters with uppercase, lowercase, number, and symbol.');
        return;
      }
      if (!passwordsMatch) {
        setErrorMsg('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const response = await fetch(setupRequired ? '/api/auth/setup' : '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          setupRequired
            ? { name, email, password, ...(tokenRequired ? { setupToken } : {}) }
            : { email, password }
        ),
      });
      const result = await response.json();
      if (!response.ok) {
        if (result.errors?.setupRequired) setSetupRequired(true);
        throw new Error(result.message || 'Unable to sign in');
      }
      if (!result.data?.user) throw new Error('The server did not return an authenticated user');
      setUser(result.data.user);
      addToast(setupRequired ? 'SuperAdmin initialized' : 'Signed in successfully', 'success');
      router.replace('/');
    } catch (error) {
      setErrorMsg(error.message || 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  const title = checking ? 'Checking workspace…' : setupRequired ? 'Initialize SuperAdmin' : 'Sign in';
  const inputClass =
    'h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20';

  return (
    <AuthLayout title={title}>
      {errorMsg && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {setupRequired && (
          <>
            <div>
              <label htmlFor="setup-name" className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
              <div className="relative">
                <UserRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="setup-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Administrator Name"
                  className={inputClass}
                />
              </div>
            </div>
            {tokenRequired && (
              <div>
                <label htmlFor="setup-token" className="block text-xs font-semibold text-slate-700 mb-1">Setup Token</label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="setup-token"
                    type="password"
                    required
                    value={setupToken}
                    onChange={(e) => setSetupToken(e.target.value)}
                    placeholder="Server setup token"
                    className={inputClass}
                  />
                </div>
              </div>
            )}
          </>
        )}

        <div>
          <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
          <div className="relative">
            <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700">Password</label>
            {!setupRequired && (
              <Link href="/forgot-password" className="text-xs font-semibold text-[#4F46E5] hover:text-[#4338CA] hover:underline">
                Forgot password?
              </Link>
            )}
          </div>
          <div className="relative">
            <LockKeyhole className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete={setupRequired ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={setupRequired ? '12+ chars, upper, lower, number, symbol' : '••••••••••••'}
              className={`${inputClass} pr-10`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {setupRequired && (
          <div>
            <label htmlFor="setup-confirm" className="block text-xs font-semibold text-slate-700 mb-1">Confirm Password</label>
            <div className="relative">
              <LockKeyhole className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="setup-confirm"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className={inputClass}
              />
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || checking}
          className="h-10 w-full rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 disabled:opacity-50 transition inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>{submitting ? 'Please wait…' : setupRequired ? 'Create SuperAdmin' : 'Sign In'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>

      {!setupRequired && (
        <p className="text-center text-xs text-slate-600">
          Need an account?{' '}
          <Link href="/signup" className="font-semibold text-[#4F46E5] hover:text-[#4338CA] hover:underline">
            Create account
          </Link>
        </p>
      )}
    </AuthLayout>
  );
}
