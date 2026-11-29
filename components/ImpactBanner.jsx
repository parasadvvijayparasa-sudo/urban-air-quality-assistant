'use client';

import { ShieldCheck } from 'lucide-react';

export default function ImpactBanner({ summary, source }) {
  if (!summary) return null;

  return (
    <section
      className="rounded-3xl bg-gradient-to-br from-emerald-900 via-emerald-800 to-emerald-700 text-white p-5 sm:p-6 mb-6 shadow-md flex flex-wrap items-center justify-between gap-5"
      aria-labelledby="impact-heading"
      role="status"
      aria-live="polite"
    >
      <div className="max-w-xl">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300 mb-1">
          <ShieldCheck className="w-4 h-4 text-amber-300" aria-hidden="true" />
          <span>
            Step 3 · {source === 'gemini' ? 'Live Gemini AI' : 'Smart Backup Plan'}
          </span>
        </div>
        <h2 id="impact-heading" className="font-display text-xl sm:text-2xl font-extrabold text-amber-300 mb-1.5">
          Impact of Your Choice
        </h2>
        <p className="text-base sm:text-lg font-semibold leading-snug text-emerald-50">
          {summary.headline}
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="rounded-2xl bg-white/10 border border-white/20 px-4 py-3 min-w-[148px]">
          <div className="font-display text-2xl font-extrabold leading-tight">
            ~{summary.pm25ReductionPercent}%
          </div>
          <div className="text-xs text-emerald-100 mt-0.5">Less Bad Air Breathed</div>
        </div>
        <div className="rounded-2xl bg-white/10 border border-white/20 px-4 py-3 min-w-[148px]">
          <div className="font-display text-2xl font-extrabold leading-tight">
            ~{summary.co2SavedKg} kg
          </div>
          <div className="text-xs text-emerald-100 mt-0.5">Car Smoke Saved Today</div>
        </div>
      </div>
    </section>
  );
}
