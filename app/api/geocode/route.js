import { NextResponse } from 'next/server.js';
import { checkRateLimit, getClientIp, sanitizeText, TTLCache } from '../../../lib/security.js';
import { forwardGeocode, reverseGeocode } from '../../../lib/geocode.js';
import { logWarn } from '../../../lib/logger.js';

const geocodeCache = new TTLCache(100);
const GEOCODE_CACHE_TTL_MS = 10 * 60 * 1000;
const GEOCODE_CACHE_HEADERS = {
  'Cache-Control': 'no-store',
};

async function handleReverseGeocode({ lat, lon, googleKey }) {
  const numLat = Number(lat);
  const numLon = Number(lon);
  if (
    !Number.isFinite(numLat) ||
    !Number.isFinite(numLon) ||
    numLat < -90 ||
    numLat > 90 ||
    numLon < -180 ||
    numLon > 180
  ) {
    return NextResponse.json({ error: 'Invalid lat/lon coordinates.' }, { status: 400 });
  }

  const revKey = `rev:${numLat.toFixed(3)},${numLon.toFixed(3)}`;
  const cachedRev = geocodeCache.get(revKey);
  if (cachedRev) {
    return NextResponse.json({ ...cachedRev, cached: true }, { headers: GEOCODE_CACHE_HEADERS });
  }

  try {
    const payload = await reverseGeocode({ lat: numLat, lon: numLon, googleKey });
    geocodeCache.set(revKey, payload, GEOCODE_CACHE_TTL_MS);
    return NextResponse.json(payload, { headers: GEOCODE_CACHE_HEADERS });
  } catch (err) {
    logWarn('GET /api/geocode', 'Reverse lookup failed', err?.message || err);
    return NextResponse.json({ error: 'Location lookup failed.' }, { status: 502 });
  }
}

async function handleForwardGeocode({ q, googleKey }) {
  if (!q || q.length < 2) {
    return NextResponse.json({ results: [], provider: googleKey ? 'google' : 'nominatim' });
  }

  const fwdKey = `fwd:${q.toLowerCase()}`;
  const cachedFwd = geocodeCache.get(fwdKey);
  if (cachedFwd) {
    return NextResponse.json({ ...cachedFwd, cached: true }, { headers: GEOCODE_CACHE_HEADERS });
  }

  try {
    const payload = await forwardGeocode({ q, googleKey });
    geocodeCache.set(fwdKey, payload, GEOCODE_CACHE_TTL_MS);
    return NextResponse.json(payload, { headers: GEOCODE_CACHE_HEADERS });
  } catch (err) {
    logWarn('GET /api/geocode', 'Forward search failed', err?.message || err);
    return NextResponse.json(
      { error: 'Location search unavailable right now.', results: [] },
      { status: 502 }
    );
  }
}

/**
 * GET /api/geocode
 * Resolves villages, towns, and cities via Google Maps or OpenStreetMap Nominatim.
 */
export async function GET(request) {
  const { allowed } = checkRateLimit(`geocode:${getClientIp(request)}`, { limit: 60, windowMs: 60_000 });
  if (!allowed) {
    return NextResponse.json(
      { error: 'Too many location requests. Please wait a moment.', results: [] },
      { status: 429 }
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
