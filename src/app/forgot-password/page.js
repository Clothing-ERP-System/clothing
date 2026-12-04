'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Mail } from 'lucide-react';
import AuthLayout from '@/components/AuthLayout';
import { apiFetch } from '@/lib/apiFetch.js';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const res = await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'REQUEST', email }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.message || 'Request failed');
      setStatusMsg(json.message);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout title="Reset Password" subtitle="Enter your email to receive recovery instructions">
      {errorMsg && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
          {statusMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="reset-email" className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
          <div className="relative">
            <Mail className="w-4 h-4 text-[#5018B5] absolute left-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none" />
            <input
              id="reset-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email Address"
              className="h-11 w-full rounded-xl border border-[#DDD4EF] bg-white pl-10 pr-3.5 text-sm text-[#190B3F] placeholder:text-[#77738D]/75 focus:border-[#7028E4] focus:outline-none focus:ring-3 focus:ring-[#7028E4]/15"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="h-11 w-full rounded-xl erp-btn-gradient text-sm font-bold text-white disabled:opacity-50 transition cursor-pointer"
        >
          {submitting ? 'Sending…' : 'Send Reset Instructions'}
        </button>
      </form>

      <p className="mt-4 text-center text-xs text-[#77738D]">
        Have a reset token?{' '}
        <Link href="/reset-password" className="font-bold text-[#5018B5] hover:text-[#7028E4] hover:underline">
          Enter token
        </Link>
        {' · '}
        <Link href="/login" className="font-bold text-[#190B3F] hover:text-[#7028E4] hover:underline">
          Sign In
        </Link>
      </p>
    </AuthLayout>
  );
}
