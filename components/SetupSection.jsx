'use client';

import { Car, Sparkles, Users, Wind, Loader2 } from 'lucide-react';
import { getAqiMeta } from '@/lib/aqi';
import LocationAutocomplete from './LocationAutocomplete';

const HOUSEHOLD_PROFILES = [
  { value: 'Children at Home', subtitle: 'School kids or toddlers' },
  { value: 'Older Parents / Grandparents', subtitle: 'Age 60+' },
  { value: 'Breathing Issues / Asthma', subtitle: 'Allergy, cough, or asthma' },
  { value: 'Healthy Adults Only', subtitle: 'No kids or seniors' },
];
const COMMUTE_OPTIONS = ['Car', 'Bike / Scooter', 'Bus / Metro', 'Stay at Home'];

export default function SetupSection({
  city, onCityChange, coords, onSelectPlace, onUseMyLocation, gpsLoading,
  profile, onProfileChange, commute, onCommuteChange, aqi, onFetchLiveAqi,
  liveAqiLoading, liveAqiInfo, liveAqiError, onGeneratePlan, isGenerating,
}) {
  const aqiMeta = getAqiMeta(aqi);
  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm mb-6" aria-labelledby="setup-heading">
      <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-700 mb-1">
            <Wind className="w-3.5 h-3.5" aria-hidden="true" /><span>Step 1 · Your Home &amp; Location</span>
          </div>
          <h2 id="setup-heading" className="font-display text-xl font-bold text-sky-950">Tell us where you live and how you travel</h2>
        </div>
        <div className={`inline-flex items-center gap-3 px-4 py-2.5 rounded-2xl border-[1.5px] font-bold transition-colors ${aqiMeta.bgClass}`} role="status" aria-live="polite">
          <span className={`w-3 h-3 rounded-full shrink-0 ${aqiMeta.dotClass}`} aria-hidden="true" />
          <div><div className="font-display text-lg leading-tight">AQI {aqi}</div><div className="text-xs font-semibold opacity-90">{aqiMeta.label}</div></div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <LocationAutocomplete
          city={city} onCityChange={onCityChange} coords={coords} onSelectPlace={onSelectPlace}
          onUseMyLocation={onUseMyLocation} gpsLoading={gpsLoading} onFetchLiveAqi={onFetchLiveAqi}
          liveAqiLoading={liveAqiLoading} liveAqiInfo={liveAqiInfo} liveAqiError={liveAqiError}
        />

        <div className="flex flex-col gap-2">
          <span id="household-profile-label" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900"><Users className="w-4 h-4 text-emerald-800" aria-hidden="true" />Who Lives With You?</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="group" aria-labelledby="household-profile-label">
            {HOUSEHOLD_PROFILES.map((item) => {
              const isSelected = profile === item.value;
              return (
                <button key={item.value} type="button" aria-pressed={isSelected} onClick={() => onProfileChange(item.value)} className={`text-left px-3.5 py-2.5 rounded-xl border-[1.5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 transition ${isSelected ? 'bg-emerald-800 border-emerald-800 text-white shadow-sm' : 'bg-slate-50/70 border-slate-200/80 text-slate-800 hover:border-emerald-700 hover:text-emerald-900'}`}>
                  <div className="text-sm font-semibold leading-tight">{item.value}</div>
                  <div className={`text-xs mt-0.5 ${isSelected ? 'text-emerald-100' : 'text-slate-600'}`}>{item.subtitle}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span id="commute-label" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900"><Car className="w-4 h-4 text-emerald-800" aria-hidden="true" />How Do You Travel?</span>
          <div className="flex flex-wrap gap-2" role="group" aria-labelledby="commute-label">
            {COMMUTE_OPTIONS.map((item) => {
              const isSelected = commute === item;
              return <button key={item} type="button" aria-pressed={isSelected} onClick={() => onCommuteChange(item)} className={`px-3.5 py-2 rounded-xl border-[1.5px] text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 transition ${isSelected ? 'bg-emerald-800 border-emerald-800 text-white shadow-sm' : 'bg-slate-50/70 border-slate-200/80 text-slate-700 hover:border-emerald-700 hover:text-emerald-900'}`}>{item}</button>;
            })}
          </div>
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-slate-200/80 flex flex-col items-center gap-4 text-center">
        <p className="text-sm text-slate-600"><strong className="text-emerald-900">Quick Tip:</strong> {aqiMeta.advice}</p>
        <button type="button" onClick={onGeneratePlan} disabled={isGenerating} aria-label="Start journey and generate personalized daily air plan" className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-700 hover:bg-emerald-800 border border-amber-300/40 px-7 py-3 text-sm font-extrabold text-amber-300 shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-70 transition">
          {isGenerating ? <span role="status" aria-live="polite" className="inline-flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />Making Your Plan…</span> : <><Sparkles className="w-4 h-4" aria-hidden="true" />Start Journey</>}
        </button>
      </div>
    </section>
  );
}
