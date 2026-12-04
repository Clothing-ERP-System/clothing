'use client';

import React from 'react';
import Image from 'next/image';

export default function AuthLayout({
  title,
  subtitle,
  heroImage = '/branding/auth-hero.jpg',
  heroAlt = 'ERP DOST — Stitching Unit Garment Production Studio',
  compact = false,
  children,
}) {
  return (
    <main className="min-h-dvh lg:h-dvh w-full relative overflow-x-hidden bg-[#F3EDFF] flex flex-col lg:grid lg:grid-cols-12">
      {/* Desktop Full-Bleed Studio Background (fading smoothly toward right card) */}
      <div className="hidden lg:block absolute inset-0 pointer-events-none select-none overflow-hidden">
        <Image
          src={heroImage}
          alt={heroAlt}
          fill
          unoptimized
          priority
          className="object-cover object-left"
        />
        {/* Crisp studio photo on left fading smoothly into lavender-white behind right card */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(255,255,255,0.02) 0%, rgba(255,255,255,0.06) 44%, rgba(243,237,255,0.86) 57%, rgba(243,237,255,0.97) 73%, rgba(243,237,255,1) 100%)',
          }}
        />
        <div
          className="absolute left-0 top-0 w-[48%] h-44"
          style={{
            background: 'radial-gradient(ellipse at 35% 25%, rgba(255,255,255,0.65) 0%, rgba(255,255,255,0) 75%)',
          }}
        />
      </div>

      {/* Top-Left Decorative Purple Wave */}
      <svg
        className="hidden lg:block absolute top-0 left-0 w-72 h-40 pointer-events-none select-none z-10"
        viewBox="0 0 320 180"
        fill="none"
        aria-hidden="true"
      >
        <path d="M0 0H260C205 62 125 96 0 112V0Z" fill="#7028E4" fillOpacity="0.22" />
        <path d="M0 0H185C138 56 82 95 0 115V0Z" fill="#5018B5" fillOpacity="0.82" />
        <path d="M0 0H120C82 48 44 76 0 92V0Z" fill="#210D50" />
      </svg>

      {/* Top-Right Decorative Lavender Wave + Dot Grid */}
      <svg
        className="hidden lg:block absolute top-0 right-0 w-80 h-44 pointer-events-none select-none z-10"
        viewBox="0 0 320 180"
        fill="none"
        aria-hidden="true"
      >
        <path d="M110 0H320V135C245 110 185 68 110 0Z" fill="#9747FF" fillOpacity="0.18" />
        <path d="M175 0H320V92C265 78 220 46 175 0Z" fill="#7028E4" fillOpacity="0.26" />
        <g fill="#9747FF" fillOpacity="0.45">
          <circle cx="272" cy="112" r="3" />
          <circle cx="290" cy="112" r="3" />
          <circle cx="272" cy="130" r="3" />
          <circle cx="290" cy="130" r="3" />
          <circle cx="272" cy="148" r="3" />
          <circle cx="290" cy="148" r="3" />
        </g>
      </svg>

      {/* Bottom-Left Decorative Purple Wave + Sewing Machine Footer Badge */}
      <div className="hidden lg:block absolute bottom-0 left-0 w-[56%] h-24 pointer-events-none select-none z-10 overflow-hidden">
        <svg className="w-full h-full" viewBox="0 0 800 100" preserveAspectRatio="none" fill="none" aria-hidden="true">
          <path d="M0 24C160 -8 360 12 620 74C700 92 760 98 800 100H0V24Z" fill="#7028E4" fillOpacity="0.88" />
          <path d="M0 44C145 14 320 34 540 100H0V44Z" fill="#351078" />
        </svg>
        <div className="absolute bottom-3.5 left-7 flex items-center gap-3 text-white">
          <svg className="w-7 h-7 text-white shrink-0" viewBox="0 0 36 28" fill="none" aria-hidden="true">
            <path d="M4 23H32M7 23V19H27V9.5C27 7.5 25.4 6 23.4 6H12.5C10.5 6 9 7.5 9 9.5V13.5H13.5V10.5H21.5V19" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M11 13.5V18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="29.5" cy="11.5" r="2.2" fill="currentColor" />
            <path d="M16 3.5V6M20 3.5V6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <span className="text-sm font-extrabold tracking-wide">ERP DOST</span>
          <span className="h-4 w-px bg-white/40" />
          <span className="text-xs font-medium text-[#E4D4FF]">Stitching Unit</span>
        </div>
      </div>

      {/* Bottom-Right Decorative Needle & Dashed Stitch Line */}
      <svg
        className="hidden lg:block absolute bottom-0 right-0 w-72 h-28 pointer-events-none select-none z-10"
        viewBox="0 0 300 120"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M15 112C95 96 185 82 270 74"
          stroke="#7028E4"
          strokeOpacity="0.45"
          strokeWidth="2"
          strokeDasharray="6 6"
          strokeLinecap="round"
        />
        <path d="M270 74L286 30" stroke="#351078" strokeWidth="2.4" strokeLinecap="round" />
        <ellipse cx="284" cy="34" rx="2" ry="4" transform="rotate(20 284 34)" stroke="#F3EDFF" strokeWidth="1.2" />
        <path d="M284 34C295 44 282 58 273 66" stroke="#9747FF" strokeWidth="1.6" strokeLinecap="round" />
      </svg>

      {/* Mobile / Tablet Compact Top Brand Banner */}
      <header className="lg:hidden relative overflow-hidden bg-gradient-to-br from-[#210D50] via-[#5018B5] to-[#7028E4] px-5 pt-4 sm:pt-6 pb-11 sm:pb-14 text-center text-white shrink-0">
        <div className="relative z-10 flex flex-col items-center">
          <Image
            src="/branding/erp-dost-logo-dark.svg"
            alt="ERP DOST — Stitching Unit"
            width={220}
            height={105}
            unoptimized
            priority
            className="h-16 sm:h-20 w-auto"
          />
          <p className="font-tagline text-sm sm:text-base text-[#E4D4FF] mt-0.5">
            Stitching Excellence... Together
          </p>
        </div>
      </header>

      {/* Desktop Left Studio Brand Composition */}
      <section className="hidden lg:flex lg:col-span-7 relative z-10 flex-col items-center justify-start pt-8 xl:pt-12 px-8 pointer-events-none select-none">
        <div className="flex flex-col items-center text-center max-w-md -ml-10 xl:-ml-20">
          <Image
            src="/branding/erp-dost-logo.svg"
            alt="ERP DOST — Stitching Unit"
            width={380}
            height={181}
            unoptimized
            priority
            className="w-80 xl:w-[365px] h-auto drop-shadow-[0_6px_18px_rgba(255,255,255,0.95)]"
          />
          <div className="mt-1 flex flex-col items-center">
            <p className="font-tagline text-[26px] xl:text-[30px] leading-tight font-bold text-[#210D50]">
              Stitching Excellence...
            </p>
            <p className="font-tagline text-[24px] xl:text-[28px] leading-tight font-bold text-[#210D50] -mt-1">
              Together
            </p>
            <svg className="w-40 h-4 mt-0.5" viewBox="0 0 180 18" fill="none" aria-hidden="true">
              <path d="M12 14C62 4 122 2 168 9" stroke="#7028E4" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          </div>
        </div>
      </section>

      {/* Right Section: Floating White Authentication Card */}
      <section className="flex-1 lg:col-span-5 relative z-20 flex items-center justify-center px-4 sm:px-8 pb-4 sm:pb-8 pt-2 lg:py-6 lg:pr-10 xl:pr-14 -mt-8 lg:mt-0">
        <div
          className={`auth-card w-full max-w-[425px] relative rounded-[28px] bg-white border border-[#E2D4FA] shadow-[0_26px_65px_-10px_rgba(112,40,228,0.28)] px-6 sm:px-9 ${
            compact ? 'pt-12 pb-5 sm:pb-6' : 'pt-14 pb-6 sm:pb-8'
          }`}
        >
          {/* Floating Circular Hanger Icon */}
          <div className="absolute -top-11 left-1/2 -translate-x-1/2 w-[84px] h-[84px] rounded-full bg-white border border-[#E2D4FA] shadow-[0_12px_32px_rgba(112,40,228,0.26)] flex items-center justify-center">
            <Image
              src="/branding/erp-dost-icon.svg"
              alt="ERP DOST Hanger"
              width={48}
              height={34}
              unoptimized
              className="w-12 h-auto"
            />
          </div>

          <div className={`text-center ${compact ? 'mb-4' : 'mb-5'}`}>
            <h1 className="text-[26px] sm:text-[28px] font-extrabold tracking-tight text-[#190B3F]">
              {title}
            </h1>
            {subtitle && (
              <p className="text-xs sm:text-[13px] text-[#77738D] mt-1 font-medium">
                {subtitle}
              </p>
            )}
          </div>

          {children}
        </div>
      </section>
    </main>
  );
}
