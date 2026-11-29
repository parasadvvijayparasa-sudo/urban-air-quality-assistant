'use client';

import { Wind, Sparkles } from 'lucide-react';
import SetupSection from '@/components/SetupSection';
import ImpactBanner from '@/components/ImpactBanner';
import ActionPlanSection from '@/components/ActionPlanSection';
import AirAssistantChat from '@/components/AirAssistantChat';
import { useAirQualityAssistant } from '@/lib/useAirQualityAssistant';

export default function HomePage() {
  const {
    city, setCity, coords, profile, setProfile, commute, setCommute, aqi,
    liveAqiLoading, gpsLoading, liveAqiInfo, liveAqiError, isGenerating,
    planResult, handleSelectPlace, handleFetchLiveAqi, handleUseMyLocation,
    runPlanGeneration,
  } = useAirQualityAssistant();

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3.5">
          <div
            className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-800 to-emerald-600 text-white grid place-items-center shadow-md shrink-0"
            aria-hidden="true"
          >
            <Wind className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold bg-gradient-to-r from-emerald-800 via-teal-600 to-sky-600 bg-clip-text text-transparent">
              Urban Air Quality Assistant
            </h1>
            <p className="text-sm text-slate-600">
              Simple daily steps to keep your family safe from winter smog
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {planResult && (
            <div
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-bold ${
                planResult.source === 'gemini'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  planResult.source === 'gemini' ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              <span>
                {planResult.source === 'gemini' ? 'Live Gemini AI' : 'Fallback Mode'}
              </span>
            </div>
          )}
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/90 px-3.5 py-2 text-xs font-semibold text-emerald-800 shadow-sm backdrop-blur">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Live AI + Local Weather</span>
          </div>
        </div>
      </header>

      {/* Step 1: Household & Location Setup */}
      <main id="main-content" tabIndex={-1} aria-busy={isGenerating} className="focus:outline-none">
        <SetupSection
          city={city}
          onCityChange={setCity}
          coords={coords}
          onSelectPlace={handleSelectPlace}
          onUseMyLocation={handleUseMyLocation}
          gpsLoading={gpsLoading}
          profile={profile}
          onProfileChange={setProfile}
          commute={commute}
          onCommuteChange={setCommute}
          aqi={aqi}
          onFetchLiveAqi={handleFetchLiveAqi}
          liveAqiLoading={liveAqiLoading}
          liveAqiInfo={liveAqiInfo}
          liveAqiError={liveAqiError}
          onGeneratePlan={() => runPlanGeneration()}
          isGenerating={isGenerating}
        />

        {/* Step 2: GenAI Personalized Action Plan */}
        {planResult && <ActionPlanSection plan={planResult.plan} isGenerating={isGenerating} />}

        {/* Step 3: Direct Impact Explainer (Summary Banner) */}
        {planResult && <ImpactBanner summary={planResult.plan?.summary} source={planResult.source} />}

        {/* Step 4: Ask the Air Assistant */}
        <AirAssistantChat city={city} profile={profile} commute={commute} aqi={aqi} />
      </main>

      <footer className="mt-8 text-center text-xs text-slate-600">
        Urban Air Quality Assistant · Built for H2S × Google for Developers PromptWars · No login
        required
      </footer>
    </div>
  );
}
