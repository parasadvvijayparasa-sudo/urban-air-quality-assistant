import { COORD_PRECISION_API, OUTBOUND_API_TIMEOUT_MS } from './constants.js';

/**
 * Format a compact location name from a geocoder address object.
 * @param {Record<string, string | undefined>} address Geocoder address fields.
 * @param {string} fallbackDisplay Fallback when address fields are unavailable.
 * @returns {string} Compact display name.
 */
export function formatShortName(address = {}, fallbackDisplay = '') {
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

const GEOCODE_TIMEOUT_MS = OUTBOUND_API_TIMEOUT_MS;
const NOMINATIM_HEADERS = {
  'User-Agent': 'UrbanAirQualityAssistant/1.0 (contact@urban-air-quality.local)',
  Accept: 'application/json',
};

/**
 * Perform a reverse geocoding lookup for coordinates.
 * @param {{lat: number, lon: number, googleKey?: string, fetchImpl?: typeof fetch}} options Lookup options.
 * @returns {Promise<{provider: string, result: {label: string, shortName: string, lat: number, lon: number}}>} Reverse result.
 */
export async function reverseGeocode({ lat, lon, googleKey, fetchImpl = fetch }) {
  if (googleKey) {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lon}&key=${encodeURIComponent(googleKey)}`;
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS) });
    if (response?.ok !== false) {
      const data = await response.json();
      const first = data?.results?.[0];
      if (first) {
        return {
          provider: 'google',
          result: { label: first.formatted_address, shortName: first.formatted_address, lat, lon },
        };
      }
    }
  }

  const url = `https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&lat=${lat}&lon=${lon}`;
  const response = await fetchImpl(url, {
    headers: NOMINATIM_HEADERS,
    signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error('Nominatim reverse lookup failed');
  const data = await response.json();
  const shortName = formatShortName(
    data?.address,
    data?.display_name || `${lat.toFixed(COORD_PRECISION_API)}, ${lon.toFixed(COORD_PRECISION_API)}`
  );
  return {
    provider: 'nominatim',
    result: { label: data?.display_name || shortName, shortName, lat, lon },
  };
}

/**
 * Search for forward-geocoding matches.
 * @param {{q: string, googleKey?: string, fetchImpl?: typeof fetch}} options Search options.
 * @returns {Promise<{provider: string, results: Array<{label: string, shortName: string, lat: number, lon: number}>}>} Search result.
 */
export async function forwardGeocode({ q, googleKey, fetchImpl = fetch }) {
  if (!q || q.length < 2) return { results: [], provider: googleKey ? 'google' : 'nominatim' };
  if (googleKey) {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(q)}&key=${encodeURIComponent(googleKey)}`;
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS) });
    if (response?.ok !== false) {
      const data = await response.json();
      if (Array.isArray(data?.results) && data.results.length > 0) {
        return {
          provider: 'google',
          results: data.results.slice(0, 5).map((item) => ({
            label: item.formatted_address,
            shortName: item.formatted_address,
            lat: item.geometry?.location?.lat,
            lon: item.geometry?.location?.lng,
          })),
        };
      }
    }
  }

  const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&q=${encodeURIComponent(q)}`;
  const response = await fetchImpl(url, {
    headers: NOMINATIM_HEADERS,
    signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error('Nominatim search failed');
  const data = await response.json();
  return {
    provider: 'nominatim',
    results: (Array.isArray(data) ? data : []).map((item) => ({
      label: item.display_name,
      shortName: formatShortName(item.address, item.display_name),
      lat: Number(item.lat),
      lon: Number(item.lon),
    })),
  };
}
