import { OUTBOUND_API_TIMEOUT_MS } from './constants.js';

const AQI_TIMEOUT_MS = OUTBOUND_API_TIMEOUT_MS;

export const AQI_PRESETS = [
  { id: 'moderate', label: 'Moderate', value: 150 },
  { id: 'very_poor', label: 'Very Poor', value: 312 },
  { id: 'severe', label: 'Severe', value: 420 },
];

const AQI_TIERS = [
  {
    max: 200,
    label: 'Okay / Moderate',
    tier: 'yellow',
    bgClass: 'bg-yellow-100 border-yellow-300 text-yellow-900',
    dotClass: 'bg-yellow-600',
    advice: 'Kids, older adults, and people with asthma should take breaks if outside for long.',
  },
  {
    max: 300,
    label: 'Poor Air',
    tier: 'orange',
    bgClass: 'bg-orange-100 border-orange-300 text-orange-900',
    dotClass: 'bg-orange-600',
    advice: 'Skip hard outdoor games and keep windows shut in the morning and at night.',
  },
  {
    max: 400,
    label: 'Very Poor Air',
    tier: 'red',
    bgClass: 'bg-red-100 border-red-300 text-red-900',
    dotClass: 'bg-red-600',
    advice: 'Stay inside for exercise, wear a tight N95 mask on roads, and close door gaps.',
  },
  {
    max: Infinity,
    label: 'Severe Air',
    tier: 'maroon',
    bgClass: 'bg-rose-950 border-rose-800 text-rose-50',
    dotClass: 'bg-rose-400',
    advice: 'Stay indoors as much as you can, and run an air cleaner or fan filter at home.',
  },
];

/**
 * Returns color-coded status info for an AQI number.
 * Tiers: Yellow (<=200), Orange (201-300), Red (301-400), Maroon (401+).
 */
export function getAqiMeta(aqi) {
  const numericAqi = Number(aqi) || 0;
  const { label, tier, bgClass, dotClass, advice } =
    AQI_TIERS.find((entry) => numericAqi <= entry.max) || AQI_TIERS[AQI_TIERS.length - 1];
  return { label, tier, bgClass, dotClass, advice };
}

function isValidCoordinates(lat, lon) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

/**
 * Fetches live AQI from Open-Meteo Air Quality API using exact coordinates.
 */
export async function fetchLiveAqiByCoords({ lat, lon, resolvedName }) {
  const numLat = Number(lat);
  const numLon = Number(lon);
  if (!isValidCoordinates(numLat, numLon)) {
    throw new Error('Invalid location coordinates.');
  }

  const aqUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${numLat}&longitude=${numLon}&current=pm2_5,pm10,us_aqi`;
  const aqRes = await fetch(aqUrl, { signal: AbortSignal.timeout(AQI_TIMEOUT_MS) });
  if (!aqRes.ok) {
    throw new Error('Could not get live air numbers right now.');
  }
  const aqData = await aqRes.json();
  const current = aqData?.current;

  if (!current || current.us_aqi == null) {
    throw new Error('Live air numbers are not ready for this place right now.');
  }

  return {
    aqi: Math.round(current.us_aqi),
    pm25: current.pm2_5 != null ? Math.round(current.pm2_5) : null,
    pm10: current.pm10 != null ? Math.round(current.pm10) : null,
    lat,
    lon,
    resolvedName: resolvedName || `${lat.toFixed(3)}, ${lon.toFixed(3)}`,
  };
}

/**
 * Resolves a city, town, or village via /api/geocode (Nominatim or Google Maps)
 * and fetches its live AQI from Open-Meteo.
 */
export async function fetchLiveAqi(cityQuery) {
  const cleaned = (cityQuery || '').trim();
  if (!cleaned) {
    throw new Error('Please type your village, town, or city first.');
  }

  const geoRes = await fetch(`/api/geocode?q=${encodeURIComponent(cleaned)}`, {
    signal: AbortSignal.timeout(AQI_TIMEOUT_MS),
  });
  if (!geoRes.ok) {
    throw new Error('Could not look up this place right now.');
  }
  const geoData = await geoRes.json();
  const place = geoData?.results?.[0];

  if (!place || !Number.isFinite(place.lat) || !Number.isFinite(place.lon)) {
    throw new Error(`Could not find "${cleaned}". Try picking a match from the list.`);
  }

  return fetchLiveAqiByCoords({
    lat: place.lat,
    lon: place.lon,
    resolvedName: place.shortName || place.label,
  });
}
