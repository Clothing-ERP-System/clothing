'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, KeyRound, LockKeyhole, LogIn, Mail, UserRound } from 'lucide-react';
import AuthLayout from '@/components/AuthLayout';
import { useAuth } from '@/context/AuthContext';
import { apiFetch } from '@/lib/apiFetch.js';
import { evaluatePasswordStrength } from '@/lib/password-policy.js';

const REMEMBER_EMAIL_KEY = 'erpdost_remembered_email';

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
  const [rememberMe, setRememberMe] = useState(false);
  const [setupToken, setSetupToken] = useState('');

  const passwordStrength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const passwordsMatch = password.length > 0 && password === confirmPassword;

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const saved = window.localStorage.getItem(REMEMBER_EMAIL_KEY);
        if (saved) {
          setEmail(saved);
          setRememberMe(true);
        }
      } catch {}
    });
    return () => { active = false; };
  }, []);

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

      try {
        if (!setupRequired && rememberMe && email.trim()) {
          window.localStorage.setItem(REMEMBER_EMAIL_KEY, email.trim());
        } else {
          window.localStorage.removeItem(REMEMBER_EMAIL_KEY);
        }
      } catch {}

      setUser(result.data.user);
      addToast(setupRequired ? 'SuperAdmin initialized' : 'Signed in successfully', 'success');
      router.replace('/');
    } catch (error) {
      setErrorMsg(error.message || 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  const title = checking ? 'Checking Workspace…' : setupRequired ? 'Initialize SuperAdmin' : 'Sign In';
  const subtitle = checking
    ? 'Connecting to ERP DOST workspace'
    : setupRequired
      ? 'Set up the primary administrator account'
      : 'Welcome back! Please sign in to your account';

  const inputClass =
    'h-11 w-full rounded-xl border border-[#DDD4EF] bg-white pl-10 pr-3.5 text-sm text-[#190B3F] placeholder:text-[#77738D]/75 focus:border-[#7028E4] focus:outline-none focus:ring-3 focus:ring-[#7028E4]/15 transition-colors';

  return (
    <AuthLayout title={title} subtitle={subtitle}>
      {errorMsg && (
        <div role="alert" className="mb-3.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {setupRequired && (
          <>
            <div>
              <label htmlFor="setup-name" className="sr-only">Full Name</label>
              <div className="relative">
                <UserRound className="w-4 h-4 text-[#5018B5] absolute left-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none" />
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
                <label htmlFor="setup-token" className="sr-only">Setup Token</label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#5018B5] absolute left-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none" />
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
          <label htmlFor="login-email" className="sr-only">Email Address</label>
          <div className="relative">
            <Mail className="w-4 h-4 text-[#5018B5] absolute left-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none" />
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email Address"
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label htmlFor="login-password" className="sr-only">Password</label>
          <div className="relative">
            <LockKeyhole className="w-4 h-4 text-[#5018B5] absolute left-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none" />
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete={setupRequired ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={setupRequired ? '12+ chars, upper, lower, number, symbol' : 'Password'}
              className={`${inputClass} pr-10`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 z-10 text-[#5018B5] hover:text-[#7028E4] p-1"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {setupRequired && (
          <div>
            <label htmlFor="setup-confirm" className="sr-only">Confirm Password</label>
            <div className="relative">
              <LockKeyhole className="w-4 h-4 text-[#5018B5] absolute left-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none" />
              <input
                id="setup-confirm"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm Password"
                className={inputClass}
              />
            </div>
          </div>
        )}

        {!setupRequired && (
          <div className="flex items-center justify-between pt-0.5">
            <label htmlFor="remember-me" className="inline-flex items-center gap-2 text-xs font-medium text-[#190B3F] cursor-pointer select-none">
              <input
                id="remember-me"
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded border-[#DDD4EF] text-[#7028E4] focus:ring-[#7028E4]/30 accent-[#7028E4]"
              />
              <span>Remember me</span>
            </label>
            <Link href="/forgot-password" className="text-xs font-semibold text-[#5018B5] hover:text-[#7028E4] hover:underline">
              Forgot password?
            </Link>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || checking}
          className="h-11 w-full rounded-xl erp-btn-gradient text-sm font-bold !text-white disabled:opacity-60 transition inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <LogIn className="w-4 h-4" />
          <span>{submitting ? 'Please wait…' : setupRequired ? 'Create SuperAdmin' : 'Sign In'}</span>
        </button>
      </form>

      {!setupRequired && (
        <p className="mt-4 text-center text-xs text-[#77738D]">
          Need an account?{' '}
          <Link href="/signup" className="font-bold text-[#5018B5] hover:text-[#7028E4] hover:underline">
            Create Account
          </Link>
        </p>
      )}
    </AuthLayout>
  );
}
