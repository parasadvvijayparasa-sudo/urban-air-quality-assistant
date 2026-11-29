'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchLiveAqi, fetchLiveAqiByCoords, getAqiMeta } from './aqi.js';
import { DEFAULT_LOCATION, GEOLOCATION_TIMEOUT_MS } from './constants.js';
import { logWarn } from './logger.js';

/** Manages household setup, live AQI lookups, and personalized plan generation state. */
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
      overrides && typeof overrides === 'object' && !Array.isArray(overrides) ? overrides : {};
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
      logWarn('GeneratePlan', 'Plan generation failed', err);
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
        logWarn('HomePage', 'Initial live AQI fetch failed; using default', err);
      }
      if (!cancelled) await runPlanGeneration({ aqi: resolvedAqi });
    }
    initLive();
    return () => {
      cancelled = true;
    };
  }, [runPlanGeneration]);

  const refreshAqiAndPlan = useCallback(
    async ({ cityOverride, fetchLiveFn, surfaceError = false, useGpsLoader = false }) => {
      const setBusy = useGpsLoader ? setGpsLoading : setLiveAqiLoading;
      setBusy(true);
      setLiveAqiError('');
      let nextCity = cityOverride ?? stateRef.current.city;
      let nextAqi = stateRef.current.aqi;

      try {
        const result = await fetchLiveFn();
        if (result.city) {
          nextCity = result.city;
          setCity(nextCity);
        }
        if (result.coords) setCoords(result.coords);
        if (result.live) {
          nextAqi = result.live.aqi;
          setAqi(nextAqi);
          setLiveAqiInfo(result.live);
        }
      } catch (err) {
        if (surfaceError) {
          setLiveAqiError(err?.message || 'Failed to fetch live AQI; using current AQI.');
        } else {
          logWarn('HomePage', 'Live AQI refresh failed', err);
        }
      } finally {
        setBusy(false);
        await runPlanGeneration({ city: nextCity, aqi: nextAqi });
      }
    },
    [runPlanGeneration]
  );

  const handleSelectPlace = useCallback(
    (place) => {
      const nextCity = place.shortName || place.label;
      setCity(nextCity);
      setCoords({ lat: place.lat, lon: place.lon, label: nextCity });
      return refreshAqiAndPlan({
        cityOverride: nextCity,
        fetchLiveFn: async () => ({
          live: await fetchLiveAqiByCoords({
            lat: place.lat,
            lon: place.lon,
            resolvedName: nextCity,
          }),
        }),
      });
    },
    [refreshAqiAndPlan]
  );

  const handleFetchLiveAqi = useCallback(
    () =>
      refreshAqiAndPlan({
        surfaceError: true,
        fetchLiveFn: async () => {
          const live = await fetchLiveAqi(stateRef.current.city);
          const nextCoords =
            Number.isFinite(live.lat) && Number.isFinite(live.lon)
              ? { lat: live.lat, lon: live.lon, label: live.resolvedName }
              : null;
          return { live, coords: nextCoords };
        },
      }),
    [refreshAqiAndPlan]
  );

  const handleUseMyLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setLiveAqiError('Geolocation is not supported by your browser.');
      return;
    }
    setGpsLoading(true);
    setLiveAqiError('');
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        refreshAqiAndPlan({
          useGpsLoader: true,
          fetchLiveFn: async () => {
            const { latitude: lat, longitude: lon } = pos.coords;
            const geoData = await (await fetch(`/api/geocode?lat=${lat}&lon=${lon}`)).json();
            const fallbackName = `${lat.toFixed(3)}, ${lon.toFixed(3)}`;
            const place = geoData?.result || { shortName: fallbackName, label: fallbackName };
            const resolvedCity = place.shortName || place.label;
            const live = await fetchLiveAqiByCoords({ lat, lon, resolvedName: resolvedCity });
            return {
              city: resolvedCity,
              coords: { lat, lon, label: resolvedCity },
              live,
            };
          },
        }),
      (geoErr) => {
        setGpsLoading(false);
        setLiveAqiError(geoErr?.message || 'Location permission denied.');
      },
      { enableHighAccuracy: false, timeout: GEOLOCATION_TIMEOUT_MS }
    );
  }, [refreshAqiAndPlan]);

  return {
    city, setCity, coords, profile, setProfile, commute, setCommute, aqi,
    liveAqiLoading, gpsLoading, liveAqiInfo, liveAqiError, isGenerating,
    planResult, handleSelectPlace, handleFetchLiveAqi, handleUseMyLocation,
    runPlanGeneration,
  };
}
