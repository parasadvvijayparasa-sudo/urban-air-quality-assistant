'use client';

import {
  Clock,
  Train,
  Shield,
  Wind,
  Droplets,
  Fan,
  Leaf,
  Zap,
  Sun,
  Sparkles,
  Home,
  Route,
} from 'lucide-react';

const CARD_ICONS = {
  clock: Clock,
  train: Train,
  mask: Shield,
  wind: Wind,
  droplets: Droplets,
  fan: Fan,
  leaf: Leaf,
  zap: Zap,
  sun: Sun,
};

const CATEGORY_ICONS = {
  routine: Route,
  indoor: Home,
  sustainable: Leaf,
};

export default function ActionPlanSection({ plan }) {
  if (!plan || !Array.isArray(plan.categories)) return null;

  return (
    <section className="mb-6" aria-labelledby="plan-heading">
      <div className="mb-4">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-700 mb-1">
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Step 2 · Your Daily Air Plan</span>
        </div>
        <h2 id="plan-heading" className="font-display text-xl font-bold text-indigo-950">
          Easy steps for your day, home, and town
        </h2>
        <p role="status" aria-live="polite" className="sr-only">
          {plan.summary?.headline || 'Your daily air plan is ready.'}
        </p>
      </div>

      <div className="flex flex-col gap-5">
        {plan.categories.map((category, categoryIndex) => {
          const CategoryIcon = CATEGORY_ICONS[category.id] || Sparkles;
          const categoryHeadingId = `plan-category-${category.id || categoryIndex}`;
          if (!Array.isArray(category.cards)) return null;

          return (
            <section
              key={category.id || categoryIndex}
              className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm"
              aria-labelledby={categoryHeadingId}
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 grid place-items-center shrink-0" aria-hidden="true">
                  <CategoryIcon className="w-5 h-5" />
                </div>
                <div>
                  <h3 id={categoryHeadingId} className="font-display text-lg font-bold text-slate-900">
                    {category.title}
                  </h3>
                  {category.subtitle && <p className="text-xs sm:text-sm text-slate-600">{category.subtitle}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
                {category.cards.map((card, idx) => {
                  const CardIcon = CARD_ICONS[card.icon] || Leaf;
                  return (
                    <article
                      key={`${category.id || categoryIndex}-${idx}`}
                      className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 flex flex-col justify-between gap-3 hover:bg-white hover:shadow-sm transition"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="w-9 h-9 rounded-xl bg-white border border-slate-200/80 text-emerald-800 grid place-items-center shrink-0" aria-hidden="true">
                            <CardIcon className="w-4 h-4" />
                          </div>
                          {card.impactBadge && (
                            <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-900">
                              {card.impactBadge}
                            </span>
                          )}
                        </div>

                        <h4 className="font-display text-base font-bold text-slate-900 mt-3">
                          {card.title}
                        </h4>
                        {card.action && <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{card.action}</p>}
                      </div>

                      {card.whyItWorks && (
                        <div className="pt-2.5 border-t border-dashed border-slate-200 text-xs text-slate-600 leading-relaxed">
                          <span className="font-bold text-emerald-800">Why this works: </span>
                          {card.whyItWorks}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </section>
  );
}
