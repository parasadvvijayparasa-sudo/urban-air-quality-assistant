'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchJson, postJson } from './apiClient.js';
import { fetchLiveAqi, fetchLiveAqiByCoords, getAqiMeta } from './aqi.js';
import { DEFAULT_LOCATION, GEOLOCATION_TIMEOUT_MS } from './constants.js';
import { logWarn } from './logger.js';
import { createRequestTracker } from './requestTracker.js';

function resolvePlanInput(overrides, current) {
  const safe =
    overrides && typeof overrides === 'object' && !Array.isArray(overrides) ? overrides : {};
  const nextAqi = safe.aqi ?? current.aqi;
  return {
    city: safe.city ?? current.city,
    profile: safe.profile ?? current.profile,
    commute: safe.commute ?? current.commute,
    aqi: nextAqi,
    aqiLabel: getAqiMeta(nextAqi).label,
  };
}

function handleAqiRefreshError(err, surfaceError, setLiveAqiError) {
  if (surfaceError) {
    setLiveAqiError(err?.message || 'Failed to fetch live AQI; using current AQI.');
  } else {
    logWarn('HomePage', 'Live AQI refresh failed', err);
  }
}

async function resolveGpsLocationAndAqi(pos, signal) {
  const { latitude: lat, longitude: lon } = pos.coords;
  const geoData = await fetchJson(
    `/api/geocode?lat=${lat}&lon=${lon}`,
    { signal },
    'Unable to resolve your location.'
  );
  const fallbackName = `${lat.toFixed(3)}, ${lon.toFixed(3)}`;
  const place = geoData?.result || { shortName: fallbackName, label: fallbackName };
  const resolvedCity = place.shortName || place.label;
  const live = await fetchLiveAqiByCoords({ lat, lon, resolvedName: resolvedCity });
  return {
    city: resolvedCity,
    coords: { lat, lon, label: resolvedCity },
    live,
  };
}

function useInitialLiveAqi({ runPlanGeneration, setAqi, setLiveAqiInfo, planTrackerRef, aqiTrackerRef }) {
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
    const planTracker = planTrackerRef.current;
    const aqiTracker = aqiTrackerRef.current;
    return () => {
      cancelled = true;
      planTracker?.reset();
      aqiTracker?.reset();
    };
  }, [runPlanGeneration, setAqi, setLiveAqiInfo, planTrackerRef, aqiTrackerRef]);
}

function usePlanRunner(stateRef, planTrackerRef) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [planResult, setPlanResult] = useState(null);

  const runPlanGeneration = useCallback(
    async (overrides = {}) => {
      const payload = resolvePlanInput(overrides, stateRef.current);
      const req = planTrackerRef.current.begin();
      setIsGenerating(true);

      try {
        const data = await postJson('/api/generate-plan', payload, {
          signal: req.signal,
          fallbackError: 'Unable to generate your air-quality plan.',
        });
        if (!req.isCurrent()) return;
        if (data?.source === 'fallback' && data?.fallbackReason) {
          logWarn('GeneratePlan', 'Fallback Mode triggered', data.fallbackReason);
        }
        setPlanResult(data);
      } catch (err) {
        if (err?.name !== 'AbortError' && req.isCurrent()) {
          logWarn('GeneratePlan', 'Plan generation failed', err);
        }
      } finally {
        if (req.isCurrent()) {
          setIsGenerating(false);
        }
      }
    },
    [stateRef, planTrackerRef]
  );

  return { isGenerating, planResult, runPlanGeneration };
}

function useAqiRefresher({ stateRef, aqiTrackerRef, setters, runPlanGeneration }) {
  const { setCity, setCoords, setAqi, setLiveAqiInfo, setLiveAqiError, setLiveAqiLoading, setGpsLoading } =
    setters;

  return useCallback(
    async ({ cityOverride, fetchLiveFn, surfaceError = false, useGpsLoader = false }) => {
      const req = aqiTrackerRef.current.begin();
      const setBusy = useGpsLoader ? setGpsLoading : setLiveAqiLoading;
      setBusy(true);
      setLiveAqiError('');
      let nextCity = cityOverride ?? stateRef.current.city;
      let nextAqi = stateRef.current.aqi;

      try {
        const result = await fetchLiveFn(req.signal);
        if (!req.isCurrent()) return;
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
        if (err?.name === 'AbortError' || !req.isCurrent()) return;
        handleAqiRefreshError(err, surfaceError, setLiveAqiError);
      } finally {
        if (req.isCurrent()) {
          setBusy(false);
        }
      }

      if (req.isCurrent()) {
        await runPlanGeneration({ city: nextCity, aqi: nextAqi });
      }
    },
    [stateRef, aqiTrackerRef, setCity, setCoords, setAqi, setLiveAqiInfo, setLiveAqiError, setLiveAqiLoading, setGpsLoading, runPlanGeneration]
  );
}

const DEFAULT_COORDS = {
  lat: DEFAULT_LOCATION.lat,
  lon: DEFAULT_LOCATION.lon,
  label: DEFAULT_LOCATION.label,
};

/** Manages household setup, live AQI lookups, and personalized plan generation state. */
export function useAirQualityAssistant() {
  const [city, setCity] = useState(DEFAULT_LOCATION.city);
  const [coords, setCoords] = useState(DEFAULT_COORDS);
  const [profile, setProfile] = useState(DEFAULT_LOCATION.profile);
  const [commute, setCommute] = useState(DEFAULT_LOCATION.commute);
  const [aqi, setAqi] = useState(DEFAULT_LOCATION.aqi);
  const [liveAqiLoading, setLiveAqiLoading] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [liveAqiInfo, setLiveAqiInfo] = useState(null);
  const [liveAqiError, setLiveAqiError] = useState('');
  const stateRef = useRef({ city, profile, commute, aqi });
  stateRef.current = { city, profile, commute, aqi };
  const planTrackerRef = useRef(null);
  const aqiTrackerRef = useRef(null);
  if (!planTrackerRef.current) planTrackerRef.current = createRequestTracker();
  if (!aqiTrackerRef.current) aqiTrackerRef.current = createRequestTracker();

  const { isGenerating, planResult, runPlanGeneration } = usePlanRunner(stateRef, planTrackerRef);

  useInitialLiveAqi({
    runPlanGeneration,
    setAqi,
    setLiveAqiInfo,
    planTrackerRef,
    aqiTrackerRef,
  });

  const refreshAqiAndPlan = useAqiRefresher({
    stateRef,
    aqiTrackerRef,
    setters: { setCity, setCoords, setAqi, setLiveAqiInfo, setLiveAqiError, setLiveAqiLoading, setGpsLoading },
    runPlanGeneration,
  });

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
          fetchLiveFn: (signal) => resolveGpsLocationAndAqi(pos, signal),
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
