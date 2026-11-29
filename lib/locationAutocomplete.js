import { MAP_BBOX_DELTA } from './constants.js';

/**
 * Decide whether a city change should skip its one autocomplete fetch.
 * A stale selection is cleared when the city no longer matches the selected value.
 * @param {string|null} skippedCity City queued by a place selection.
 * @param {string} query Current city input.
 * @returns {{shouldSkip: boolean, nextSkippedCity: string|null}} Skip decision.
 */
export function consumeAutocompleteSkip(skippedCity, query) {
  if (!skippedCity) return { shouldSkip: false, nextSkippedCity: null };
  if (skippedCity === query) return { shouldSkip: true, nextSkippedCity: null };
  return { shouldSkip: false, nextSkippedCity: null };
}

/**
 * Calculate the next active autocomplete option index.
 * @param {number} currentIndex Current active option index.
 * @param {number} optionCount Number of available options.
 * @param {'ArrowDown'|'ArrowUp'} key Navigation key.
 * @returns {number} Next active option index.
 */
export function getNextAutocompleteIndex(currentIndex, optionCount, key) {
  if (optionCount <= 0) return -1;
  if (key === 'ArrowDown') return (currentIndex + 1) % optionCount;
  if (key === 'ArrowUp') return currentIndex <= 0 ? optionCount - 1 : currentIndex - 1;
  return currentIndex;
}

/**
 * Build an OpenStreetMap embed URL centered on the given coordinates.
 * @param {{lat:number, lon:number}|null|undefined} coords Coordinate pair.
 * @returns {string|null} Embed URL or null when coordinates are invalid.
 */
export function buildOsmEmbedUrl(coords) {
  if (!coords || !Number.isFinite(coords.lat) || !Number.isFinite(coords.lon)) return null;
  const delta = MAP_BBOX_DELTA;
  const bbox = [
    (coords.lon - delta).toFixed(5),
    (coords.lat - delta).toFixed(5),
    (coords.lon + delta).toFixed(5),
    (coords.lat + delta).toFixed(5),
  ].join('%2C');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${coords.lat}%2C${coords.lon}`;
}

/**
 * Format the helper subtitle shown above the location input.
 * @param {{resolvedName?: string, pm25?: number|null}|null|undefined} liveAqiInfo Live AQI metadata.
 * @returns {string} Helper label.
 */
export function formatLiveAqiHelper(liveAqiInfo) {
  if (!liveAqiInfo) return 'Type any village, town, or city to check live air';
  const dust = liveAqiInfo.pm25 != null ? ` · Fine Dust: ${liveAqiInfo.pm25}` : '';
  return `Live: ${liveAqiInfo.resolvedName}${dust}`;
}
