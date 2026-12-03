'use client';

import React from 'react';
import Image from 'next/image';

export default function AuthLayout({
  title,
  heroImage = '/branding/auth-hero.jpg',
  heroAlt = 'ERP DOST — Stitching Unit Garment Production Facility',
  children,
}) {
  return (
    <main className="min-h-screen min-h-dvh lg:h-dvh grid grid-cols-1 lg:grid-cols-2 bg-[#EEF2FF]">
      <section className="relative hidden lg:block h-full overflow-hidden bg-[#0B0F19]">
        <Image
          src={heroImage}
          alt={heroAlt}
          fill
          unoptimized
          priority
          className="object-cover object-center opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F19]/80 via-[#0F172A]/25 to-[#0B0F19]/50" />
        <div className="absolute top-8 left-8 flex flex-col gap-1">
          <Image src="/branding/erp-dost-logo-dark.svg" alt="ERP DOST — Stitching Unit" width={203} height={44} unoptimized className="h-11 w-auto" />
          <span className="text-[11px] font-semibold tracking-widest uppercase text-indigo-200/90 pl-1">
            Stitching Unit
          </span>
        </div>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-10 bg-white overflow-y-auto">
        <div className="w-full max-w-sm space-y-5">
          <div className="flex flex-col items-start gap-2">
            <div className="flex items-center gap-2 lg:hidden">
              <Image src="/branding/erp-dost-logo.svg" alt="ERP DOST — Stitching Unit" width={185} height={40} unoptimized className="h-10 w-auto" />
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#EEF2FF] text-[#4F46E5]">
                Stitching Unit
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">{title}</h1>
          </div>
          {children}
        </div>
      </section>
    </main>
  );
}
