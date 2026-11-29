import { NextResponse } from 'next/server.js';
import { enforceRateLimit, sanitizeText, TTLCache } from '../../../lib/security.js';
import { forwardGeocode, reverseGeocode } from '../../../lib/geocode.js';
import { logWarn } from '../../../lib/logger.js';

const geocodeCache = new TTLCache(100);
const GEOCODE_CACHE_TTL_MS = 10 * 60 * 1000;
const GEOCODE_CACHE_HEADERS = {
  'Cache-Control': 'no-store',
};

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

async function respondWithCachedGeocode({ cacheKey, lookup, errorLogLabel, errorBody }) {
  const cached = geocodeCache.get(cacheKey);
  if (cached) {
    return NextResponse.json({ ...cached, cached: true }, { headers: GEOCODE_CACHE_HEADERS });
  }

  try {
    const payload = await lookup();
    geocodeCache.set(cacheKey, payload, GEOCODE_CACHE_TTL_MS);
    return NextResponse.json(payload, { headers: GEOCODE_CACHE_HEADERS });
  } catch (err) {
    logWarn('GET /api/geocode', errorLogLabel, err?.message || err);
    return NextResponse.json(errorBody, { status: 502 });
  }
}

async function handleReverseGeocode({ lat, lon, googleKey }) {
  const numLat = Number(lat);
  const numLon = Number(lon);
  if (!isValidCoordinates(numLat, numLon)) {
    return NextResponse.json({ error: 'Invalid lat/lon coordinates.' }, { status: 400 });
  }

  return respondWithCachedGeocode({
    cacheKey: `rev:${numLat.toFixed(3)},${numLon.toFixed(3)}`,
    lookup: () => reverseGeocode({ lat: numLat, lon: numLon, googleKey }),
    errorLogLabel: 'Reverse lookup failed',
    errorBody: { error: 'Location lookup failed.' },
  });
}

async function handleForwardGeocode({ q, googleKey }) {
  if (!q || q.length < 2) {
    return NextResponse.json({ results: [], provider: googleKey ? 'google' : 'nominatim' });
  }

  return respondWithCachedGeocode({
    cacheKey: `fwd:${q.toLowerCase()}`,
    lookup: () => forwardGeocode({ q, googleKey }),
    errorLogLabel: 'Forward search failed',
    errorBody: { error: 'Location search unavailable right now.', results: [] },
  });
}

/**
 * GET /api/geocode
 * Resolves villages, towns, and cities via Google Maps or OpenStreetMap Nominatim.
 */
export async function GET(request) {
  const rate = enforceRateLimit(request, {
    prefix: 'geocode',
    limit: 60,
    message: 'Too many location requests. Please wait a moment.',
  });
  if (!rate.ok) {
    return NextResponse.json(
      { error: rate.error, results: [] },
      { status: rate.status, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  const { searchParams } = new URL(request.url);
  const q = sanitizeText(searchParams.get('q') || '', 120);
  const lat = searchParams.get('lat');
  const lon = searchParams.get('lon');
  const googleKey = (process.env.GOOGLE_MAPS_API_KEY || '').trim();

  if (lat != null && lon != null) {
    return handleReverseGeocode({ lat, lon, googleKey });
  }
  return handleForwardGeocode({ q, googleKey });
}
