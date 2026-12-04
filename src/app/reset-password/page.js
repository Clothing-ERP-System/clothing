'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff, KeyRound, LockKeyhole } from 'lucide-react';
import AuthLayout from '@/components/AuthLayout';
import { apiFetch } from '@/lib/apiFetch.js';
import { evaluatePasswordStrength } from '@/lib/password-policy.js';

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [token, setToken] = useState(searchParams.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const strength = useMemo(() => evaluatePasswordStrength(newPassword), [newPassword]);
  const inputClass =
    'h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm text-[#0F172A] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!strength.isValid) {
      setErrorMsg('Password must be 12+ characters with uppercase, lowercase, number, and symbol.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'RESET', token, newPassword }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.message || 'Unable to reset password');
      setSuccessMsg('Password reset successfully. Redirecting to sign in…');
      setTimeout(() => router.replace('/login'), 1500);
    } catch (err) {
      setErrorMsg(err.message || 'Unable to reset password');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      {errorMsg && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
          {successMsg}
        </div>
      )}

      <div>
        <label htmlFor="reset-token" className="block text-xs font-semibold text-slate-700 mb-1">Reset Token</label>
        <div className="relative">
          <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input id="reset-token" type="text" required value={token} onChange={(e) => setToken(e.target.value)} placeholder="Paste reset token" className={inputClass} />
        </div>
      </div>

      <div>
        <label htmlFor="reset-new-pw" className="block text-xs font-semibold text-slate-700 mb-1">New Password</label>
        <div className="relative">
          <LockKeyhole className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input id="reset-new-pw" type={showPassword ? 'text' : 'password'} required autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="12+ chars, upper, lower, number, symbol" className={`${inputClass} pr-10`} />
          <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700" aria-label={showPassword ? 'Hide password' : 'Show password'}>
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div>
        <label htmlFor="reset-confirm-pw" className="block text-xs font-semibold text-slate-700 mb-1">Confirm New Password</label>
        <div className="relative">
          <LockKeyhole className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input id="reset-confirm-pw" type={showPassword ? 'text' : 'password'} required autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Re-enter new password" className={inputClass} />
        </div>
      </div>

      <button type="submit" disabled={submitting} className="h-11 w-full rounded-xl erp-btn-gradient text-sm font-bold text-white disabled:opacity-50 transition cursor-pointer">
        {submitting ? 'Updating…' : 'Update Password'}
      </button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthLayout title="Set New Password" subtitle="Choose a strong password for your account" compact>
      <Suspense fallback={<div className="text-xs text-[#77738D]">Loading…</div>}>
        <ResetPasswordForm />
      </Suspense>
      <p className="mt-4 text-center text-xs text-[#77738D]">
        <Link href="/login" className="font-bold text-[#5018B5] hover:text-[#7028E4] hover:underline">
          Back to Sign In
        </Link>
      </p>
    </AuthLayout>
  );
}
