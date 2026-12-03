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
    <AuthLayout title="Reset password">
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
            <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="reset-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm text-[#0F172A] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="h-10 w-full rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 disabled:opacity-50 transition cursor-pointer"
        >
          {submitting ? 'Sending…' : 'Send Reset Instructions'}
        </button>
      </form>

      <p className="text-center text-xs text-slate-600">
        Have a reset token?{' '}
        <Link href="/reset-password" className="font-semibold text-[#4F46E5] hover:text-[#4338CA] hover:underline">
          Enter token
        </Link>
        {' · '}
        <Link href="/login" className="font-semibold text-slate-700 hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
