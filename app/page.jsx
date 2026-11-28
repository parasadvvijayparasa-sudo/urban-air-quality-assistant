'use client';

import { useState, useEffect } from 'react';
import { Wind, Sparkles } from 'lucide-react';
import SetupSection from '@/components/SetupSection';
import ImpactBanner from '@/components/ImpactBanner';
import ActionPlanSection from '@/components/ActionPlanSection';
import AirAssistantChat from '@/components/AirAssistantChat';
import { fetchLiveAqi, fetchLiveAqiByCoords, getAqiMeta } from '@/lib/aqi';
import { DEFAULT_LOCATION } from '@/lib/constants';

export default function HomePage() {
  const [city, setCity] = useState(DEFAULT_LOCATION.city);
  const [coords, setCoords] = useState({
    lat: DEFAULT_LOCATION.lat,
    lon: DEFAULT_LOCATION.lon,
    label: DEFAULT_LOCATION.label,
  });
  const [profile, setProfile] = useState(DEFAULT_LOCATION.profile);
  const [commute, setCommute] = useState(DEFAULT_LOCATION.commute);
  const [aqi, setAqi] = useState(DEFAULT_LOCATION.aqi);

  const [liveAqiLoading, setLiveAqiLoading] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [liveAqiInfo, setLiveAqiInfo] = useState(null);
  const [liveAqiError, setLiveAqiError] = useState('');

  const [isGenerating, setIsGenerating] = useState(false);
  const [planResult, setPlanResult] = useState(null);

  const runPlanGeneration = async (overrides = {}) => {
    const nextCity = overrides.city ?? city;
    const nextProfile = overrides.profile ?? profile;
    const nextCommute = overrides.commute ?? commute;
    const nextAqi = overrides.aqi ?? aqi;
    const nextMeta = getAqiMeta(nextAqi);

    setIsGenerating(true);
    try {
      const res = await fetch('/api/generate-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          city: nextCity,
          profile: nextProfile,
          commute: nextCommute,
          aqi: nextAqi,
          aqiLabel: nextMeta.label,
        }),
      });
      const data = await res.json();
      if (data?.source === 'fallback' && data?.fallbackReason) {
        console.warn('[GeneratePlan] Fallback Mode triggered:', data.fallbackReason);
      }
      setPlanResult(data);
    } finally {
      setIsGenerating(false);
    }
  };

  // On initial load, automatically fetch Live AQI for default location,
  // silently falling back to default AQI behind the scenes if live API fails.
  useEffect(() => {
    let cancelled = false;
    async function initLive() {
      let resolvedAqi = DEFAULT_LOCATION.aqi;
      try {
        const live = await fetchLiveAqiByCoords({
          lat: DEFAULT_LOCATION.lat,
          lon: DEFAULT_LOCATION.lon,
          resolvedName: DEFAULT_LOCATION.label,
        });
        if (!cancelled) {
          resolvedAqi = live.aqi;
          setAqi(live.aqi);
          setLiveAqiInfo(live);
        }
      } catch (err) {
        console.warn('[HomePage] Initial live AQI fetch failed; using default:', err?.message || err);
      }
      if (!cancelled) {
        await runPlanGeneration({ aqi: resolvedAqi });
      }
    }
    initLive();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectPlace = async (place) => {
    const nextCity = place.shortName || place.label;
    setCity(nextCity);
    setCoords({ lat: place.lat, lon: place.lon, label: place.shortName || place.label });
    setLiveAqiError('');
    setLiveAqiLoading(true);
    let nextAqi = aqi;
    try {
      const live = await fetchLiveAqiByCoords({
        lat: place.lat,
        lon: place.lon,
        resolvedName: nextCity,
      });
      nextAqi = live.aqi;
      setAqi(live.aqi);
      setLiveAqiInfo(live);
    } catch (err) {
      console.warn('[HomePage] Live AQI fetch failed for place:', err?.message || err);
    } finally {
      setLiveAqiLoading(false);
      await runPlanGeneration({ city: nextCity, aqi: nextAqi });
    }
  };

  const handleFetchLiveAqi = async () => {
    setLiveAqiLoading(true);
    setLiveAqiError('');
    let nextAqi = aqi;
    try {
      const live = await fetchLiveAqi(city);
      nextAqi = live.aqi;
      setAqi(live.aqi);
      setLiveAqiInfo(live);
      if (Number.isFinite(live.lat) && Number.isFinite(live.lon)) {
        setCoords({ lat: live.lat, lon: live.lon, label: live.resolvedName });
      }
    } catch (err) {
      setLiveAqiError(err.message || 'Failed to fetch live AQI; using current AQI.');
    } finally {
      setLiveAqiLoading(false);
      await runPlanGeneration({ aqi: nextAqi });
    }
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setLiveAqiError('Geolocation is not supported by your browser.');
      return;
    }

    setGpsLoading(true);
    setLiveAqiError('');

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        let nextCity = city;
        let nextAqi = aqi;
        try {
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          const geoRes = await fetch(`/api/geocode?lat=${lat}&lon=${lon}`);
          const geoData = await geoRes.json();
          const place = geoData?.result || {
            shortName: `${lat.toFixed(3)}, ${lon.toFixed(3)}`,
            label: `${lat.toFixed(3)}, ${lon.toFixed(3)}`,
            lat,
            lon,
          };

          nextCity = place.shortName || place.label;
          setCity(nextCity);
          setCoords({ lat, lon, label: nextCity });

          const live = await fetchLiveAqiByCoords({ lat, lon, resolvedName: nextCity });
          nextAqi = live.aqi;
          setAqi(live.aqi);
          setLiveAqiInfo(live);
        } catch (err) {
          console.warn('[HomePage] GPS live AQI detection failed:', err?.message || err);
        } finally {
          setGpsLoading(false);
          await runPlanGeneration({ city: nextCity, aqi: nextAqi });
        }
      },
      (geoErr) => {
        setGpsLoading(false);
        setLiveAqiError(geoErr?.message || 'Location permission denied.');
      },
      { enableHighAccuracy: false, timeout: 10000 }
    );
  };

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
      <main id="main-content" tabIndex={-1} className="focus:outline-none">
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
        {planResult && <ActionPlanSection plan={planResult.plan} />}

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
