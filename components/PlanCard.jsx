'use client';

import { Clock, Train, Shield, Wind, Droplets, Fan, Leaf, Zap, Sun } from 'lucide-react';

const CARD_ICONS = { clock: Clock, train: Train, mask: Shield, wind: Wind, droplets: Droplets, fan: Fan, leaf: Leaf, zap: Zap, sun: Sun };

export default function PlanCard({ card }) {
  const CardIcon = CARD_ICONS[card.icon] || Leaf;
  return (
    <article className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 flex flex-col justify-between gap-3 hover:bg-white hover:shadow-sm transition">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="w-9 h-9 rounded-xl bg-white border border-slate-200/80 text-emerald-800 grid place-items-center shrink-0" aria-hidden="true"><CardIcon className="w-4 h-4" /></div>
          {card.impactBadge && <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-900">{card.impactBadge}</span>}
        </div>
        <h4 className="font-display text-base font-bold text-slate-900 mt-3">{card.title}</h4>
        {card.action && <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{card.action}</p>}
      </div>
      {card.whyItWorks && <div className="pt-2.5 border-t border-dashed border-slate-200 text-xs text-slate-600 leading-relaxed"><span className="font-bold text-emerald-800">Why this works: </span>{card.whyItWorks}</div>}
    </article>
  );
}
