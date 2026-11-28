import { NextResponse } from 'next/server.js';
import { checkRateLimit, getClientIp, sanitizeText, TTLCache } from '../../../lib/security.js';

const NOMINATIM_HEADERS = {
  'User-Agent': 'UrbanAirQualityAssistant/1.0 (contact@urban-air-quality.local)',
  Accept: 'application/json',
};

const geocodeCache = new TTLCache(100);
const GEOCODE_CACHE_TTL_MS = 10 * 60 * 1000;
const OUTBOUND_TIMEOUT_MS = 6000;
const GEOCODE_CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=300, stale-while-revalidate=600',
};

function formatShortName(address = {}, fallbackDisplay = '') {
  const local =
    address.village ||
    address.town ||
    address.city ||
    address.suburb ||
    address.hamlet ||
    address.county;
  const state = address.state || address.state_district;
  const country = address.country;
  const parts = [local, state, country].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : fallbackDisplay;
}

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
    if (googleKey) {
      const gUrl = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${numLat},${numLon}&key=${encodeURIComponent(
        googleKey
      )}`;
      const gData = await (
        await fetch(gUrl, { signal: AbortSignal.timeout(OUTBOUND_TIMEOUT_MS) })
      ).json();
      const first = gData?.results?.[0];
      if (first) {
        const payload = {
          provider: 'google',
          result: {
            label: first.formatted_address,
            shortName: first.formatted_address,
            lat: numLat,
            lon: numLon,
          },
        };
        geocodeCache.set(revKey, payload, GEOCODE_CACHE_TTL_MS);
        return NextResponse.json(payload, { headers: GEOCODE_CACHE_HEADERS });
      }
    }

    const nomUrl = `https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&lat=${numLat}&lon=${numLon}`;
    const nomRes = await fetch(nomUrl, {
      headers: NOMINATIM_HEADERS,
      signal: AbortSignal.timeout(OUTBOUND_TIMEOUT_MS),
    });
    if (!nomRes.ok) throw new Error('Nominatim reverse lookup failed');

    const nomData = await nomRes.json();
    const shortName = formatShortName(
      nomData?.address,
      nomData?.display_name || `${numLat.toFixed(4)}, ${numLon.toFixed(4)}`
    );
    const payload = {
      provider: 'nominatim',
      result: {
        label: nomData?.display_name || shortName,
        shortName,
        lat: numLat,
        lon: numLon,
      },
    };
    geocodeCache.set(revKey, payload, GEOCODE_CACHE_TTL_MS);
    return NextResponse.json(payload, { headers: GEOCODE_CACHE_HEADERS });
  } catch (err) {
    console.warn('[GET /api/geocode] Reverse lookup failed:', err?.message || err);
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
    if (googleKey) {
      const gUrl = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
        q
      )}&key=${encodeURIComponent(googleKey)}`;
      const gData = await (
        await fetch(gUrl, { signal: AbortSignal.timeout(OUTBOUND_TIMEOUT_MS) })
      ).json();
      if (Array.isArray(gData?.results) && gData.results.length > 0) {
        const results = gData.results.slice(0, 5).map((item) => ({
          label: item.formatted_address,
          shortName: item.formatted_address,
          lat: item.geometry?.location?.lat,
          lon: item.geometry?.location?.lng,
        }));
        const payload = { results, provider: 'google' };
        geocodeCache.set(fwdKey, payload, GEOCODE_CACHE_TTL_MS);
        return NextResponse.json(payload, { headers: GEOCODE_CACHE_HEADERS });
      }
    }

    const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&q=${encodeURIComponent(
      q
    )}`;
    const nomRes = await fetch(nomUrl, {
      headers: NOMINATIM_HEADERS,
      signal: AbortSignal.timeout(OUTBOUND_TIMEOUT_MS),
    });
    if (!nomRes.ok) throw new Error('Nominatim search failed');

    const nomData = await nomRes.json();
    const results = (Array.isArray(nomData) ? nomData : []).map((item) => ({
      label: item.display_name,
      shortName: formatShortName(item.address, item.display_name),
      lat: Number(item.lat),
      lon: Number(item.lon),
    }));

    const payload = { results, provider: 'nominatim' };
    geocodeCache.set(fwdKey, payload, GEOCODE_CACHE_TTL_MS);
    return NextResponse.json(payload, { headers: GEOCODE_CACHE_HEADERS });
  } catch (err) {
    console.warn('[GET /api/geocode] Forward search failed:', err?.message || err);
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
