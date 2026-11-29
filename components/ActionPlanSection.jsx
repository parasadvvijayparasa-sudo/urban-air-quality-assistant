'use client';

import { Leaf, Sparkles, Home, Route } from 'lucide-react';
import PlanCard from './PlanCard';

const CATEGORY_ICONS = { routine: Route, indoor: Home, sustainable: Leaf };

export default function ActionPlanSection({ plan, isGenerating = false }) {
  if (!plan || !Array.isArray(plan.categories)) return null;
  return (
    <section className="mb-6" aria-labelledby="plan-heading" aria-busy={isGenerating}>
      <div className="mb-4">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-700 mb-1"><Sparkles className="w-3.5 h-3.5" aria-hidden="true" /><span>Step 2 · Your Daily Air Plan</span></div>
        <h2 id="plan-heading" className="font-display text-xl font-bold text-indigo-950">Easy steps for your day, home, and town</h2>
        <p role="status" aria-live="polite" className="sr-only">
          {isGenerating
            ? 'Updating your daily air plan…'
            : plan.summary?.headline || 'Your daily air plan is ready.'}
        </p>
      </div>
      <div className="flex flex-col gap-5">
        {plan.categories.map((category, categoryIndex) => {
          const CategoryIcon = CATEGORY_ICONS[category.id] || Sparkles;
          const categoryHeadingId = `plan-category-${category.id || categoryIndex}`;
          if (!Array.isArray(category.cards)) return null;
          return (
            <section key={category.id || `category-${categoryIndex}`} className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm" aria-labelledby={categoryHeadingId}>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 grid place-items-center shrink-0" aria-hidden="true"><CategoryIcon className="w-5 h-5" /></div>
                <div><h3 id={categoryHeadingId} className="font-display text-lg font-bold text-slate-900">{category.title}</h3>{category.subtitle && <p className="text-xs sm:text-sm text-slate-600">{category.subtitle}</p>}</div>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
                {category.cards.map((card, cardIndex) => <PlanCard key={`${category.id || categoryIndex}-${card.title || cardIndex}`} card={card} />)}
              </div>
            </section>
          );
        })}
      </div>
    </section>
  );
}
