'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, LockKeyhole, Mail, UserPlus, UserRound } from 'lucide-react';
import AuthLayout from '@/components/AuthLayout';
import { useAuth } from '@/context/AuthContext';
import { apiFetch } from '@/lib/apiFetch.js';
import { evaluatePasswordStrength } from '@/lib/password-policy.js';

export default function SignupPage() {
  const router = useRouter();
  const { setUser, addToast } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const inputClass =
    'h-10 w-full rounded-xl border border-[#DDD4EF] bg-white pl-10 pr-3.5 text-sm text-[#190B3F] placeholder:text-[#77738D]/75 focus:border-[#7028E4] focus:outline-none focus:ring-3 focus:ring-[#7028E4]/15 transition-colors';

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMsg('');

    if (!strength.isValid) {
      setErrorMsg('Password must be 12+ characters with uppercase, lowercase, number, and symbol.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.message || 'Unable to create account');

      setUser(json.data.user);
      addToast('Account created successfully', 'success');
      router.replace('/');
    } catch (err) {
      setErrorMsg(err.message || 'Unable to create account');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Create Account"
      subtitle="Create your ERP DOST account"
      heroImage="/branding/signup-hero.jpg"
      heroAlt="ERP DOST — Stitching Unit Textile & Tailoring Studio"
      compact
    >
      {errorMsg && (
        <div role="alert" className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="signup-name" className="sr-only">Full Name</label>
          <div className="relative">
            <UserRound className="w-4 h-4 text-[#5018B5] absolute left-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none" />
            <input
              id="signup-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full Name"
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label htmlFor="signup-email" className="sr-only">Email Address</label>
          <div className="relative">
            <Mail className="w-4 h-4 text-[#5018B5] absolute left-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none" />
            <input
              id="signup-email"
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
          <label htmlFor="signup-password" className="sr-only">Password</label>
          <div className="relative">
            <LockKeyhole className="w-4 h-4 text-[#5018B5] absolute left-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none" />
            <input
              id="signup-password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (12+ chars, mixed & symbol)"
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
          {password.length > 0 && (
            <div className="mt-1.5 flex gap-1">
              {strength.checks.map((c) => (
                <span
                  key={c.key}
                  title={c.label}
                  className={`h-1 flex-1 rounded-full transition-colors ${c.passed ? 'bg-[#7028E4]' : 'bg-[#DDD4EF]'}`}
                />
              ))}
            </div>
          )}
        </div>

        <div>
          <label htmlFor="signup-confirm" className="sr-only">Confirm Password</label>
          <div className="relative">
            <LockKeyhole className="w-4 h-4 text-[#5018B5] absolute left-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none" />
            <input
              id="signup-confirm"
              type={showConfirmPassword ? 'text' : 'password'}
              required
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm Password"
              className={`${inputClass} pr-10`}
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 z-10 text-[#5018B5] hover:text-[#7028E4] p-1"
              aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
            >
              {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="h-11 w-full rounded-xl erp-btn-gradient text-sm font-bold !text-white disabled:opacity-60 transition inline-flex items-center justify-center gap-2 cursor-pointer mt-1"
        >
          <UserPlus className="w-4 h-4" />
          <span>{submitting ? 'Creating account…' : 'Create Account'}</span>
        </button>
      </form>

      <p className="mt-4 text-center text-xs text-[#77738D]">
        Already have an account?{' '}
        <Link href="/login" className="font-bold text-[#5018B5] hover:text-[#7028E4] hover:underline">
          Sign In
        </Link>
      </p>
    </AuthLayout>
  );
}
