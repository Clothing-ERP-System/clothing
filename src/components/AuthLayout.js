'use client';

import React from 'react';

export default function AuthLayout({ title, children }) {
  return (
    <main className="min-h-screen min-h-dvh lg:h-dvh grid grid-cols-1 lg:grid-cols-2 bg-[#EEF2FF]">
      <section className="relative hidden lg:block h-full overflow-hidden bg-[#0B0F19]">
        <img
          src="/branding/auth-hero.jpg"
          alt="ERP DOST Garment Manufacturing Atelier"
          className="h-full w-full object-cover object-center opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F19]/80 via-[#0F172A]/25 to-[#0B0F19]/50" />
        <div className="absolute top-8 left-8">
          <img src="/branding/erp-dost-logo-dark.svg" alt="ERP DOST" className="h-11 w-auto" />
        </div>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-10 bg-white overflow-y-auto">
        <div className="w-full max-w-sm space-y-5">
          <div className="flex flex-col items-start gap-2.5">
            <img src="/branding/erp-dost-logo.svg" alt="ERP DOST" className="h-10 w-auto lg:hidden" />
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">{title}</h1>
          </div>
          {children}
        </div>
      </section>
    </main>
  );
}
