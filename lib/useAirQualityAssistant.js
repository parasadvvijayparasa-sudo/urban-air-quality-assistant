'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchLiveAqi, fetchLiveAqiByCoords, getAqiMeta } from './aqi.js';
import { DEFAULT_LOCATION, GEOLOCATION_TIMEOUT_MS } from './constants.js';
import { logWarn } from './logger.js';

export function useAirQualityAssistant() {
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
  const stateRef = useRef({ city, profile, commute, aqi });
  stateRef.current = { city, profile, commute, aqi };

  const runPlanGeneration = useCallback(async (overrides = {}) => {
    const safeOverrides =
      overrides && typeof overrides === 'object' && !Array.isArray(overrides)
        ? overrides
        : {};
    const nextCity = safeOverrides.city ?? stateRef.current.city;
    const nextProfile = safeOverrides.profile ?? stateRef.current.profile;
    const nextCommute = safeOverrides.commute ?? stateRef.current.commute;
    const nextAqi = safeOverrides.aqi ?? stateRef.current.aqi;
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
      if (!res.ok) {
        let errorMessage = 'Unable to generate your air-quality plan.';
        try {
          const errorData = await res.json();
          errorMessage = errorData?.error || errorMessage;
        } catch (parseError) {
          logWarn('GeneratePlan', 'Failed to parse error response', parseError);
        }
        throw new Error(errorMessage);
      }
      let data;
      try {
        data = await res.json();
      } catch (parseError) {
        logWarn('GeneratePlan', 'Invalid JSON response', parseError);
        throw new Error('The plan service returned an invalid response.');
      }
      if (data?.source === 'fallback' && data?.fallbackReason) {
        logWarn('GeneratePlan', 'Fallback Mode triggered', data.fallbackReason);
      }
      setPlanResult(data);
    } catch (err) {
      logWarn('GeneratePlan', 'Plan generation failed', err?.message || err);
    } finally {
      setIsGenerating(false);
    }
  }, []);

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
        logWarn('HomePage', 'Initial live AQI fetch failed; using default', err?.message || err);
      }
      if (!cancelled) await runPlanGeneration({ aqi: resolvedAqi });
    }
    initLive();
    return () => { cancelled = true; };
  }, [runPlanGeneration]);

  const handleSelectPlace = useCallback(async (place) => {
    const nextCity = place.shortName || place.label;
    setCity(nextCity);
    setCoords({ lat: place.lat, lon: place.lon, label: place.shortName || place.label });
    setLiveAqiError('');
    setLiveAqiLoading(true);
    let nextAqi = aqi;
    try {
      const live = await fetchLiveAqiByCoords({ lat: place.lat, lon: place.lon, resolvedName: nextCity });
      nextAqi = live.aqi;
      setAqi(live.aqi);
      setLiveAqiInfo(live);
    } catch (err) {
      logWarn('HomePage', 'Live AQI fetch failed for place', err?.message || err);
    } finally {
      setLiveAqiLoading(false);
      await runPlanGeneration({ city: nextCity, aqi: nextAqi });
    }
  }, [aqi, runPlanGeneration]);

  const handleFetchLiveAqi = useCallback(async () => {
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
  }, [aqi, city, runPlanGeneration]);

  const handleUseMyLocation = useCallback(() => {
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
          logWarn('HomePage', 'GPS live AQI detection failed', err?.message || err);
        } finally {
          setGpsLoading(false);
          await runPlanGeneration({ city: nextCity, aqi: nextAqi });
        }
      },
      (geoErr) => {
        setGpsLoading(false);
        setLiveAqiError(geoErr?.message || 'Location permission denied.');
      },
      { enableHighAccuracy: false, timeout: GEOLOCATION_TIMEOUT_MS }
    );
  }, [aqi, city, runPlanGeneration]);

  return {
    city, setCity, coords, profile, setProfile, commute, setCommute, aqi,
    liveAqiLoading, gpsLoading, liveAqiInfo, liveAqiError, isGenerating,
    planResult, handleSelectPlace, handleFetchLiveAqi, handleUseMyLocation,
    runPlanGeneration,
  };
}
