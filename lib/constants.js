/**
 * Centralized default location, household, and AQI fallback values.
 */
export const DEFAULT_LOCATION = {
  city: 'Sonipat, Delhi NCR',
  label: 'Sonipat, Haryana, India',
  lat: 28.9931,
  lon: 77.0151,
  profile: 'Children at Home',
  commute: 'Car',
  aqi: 312,
  aqiLabel: 'Very Poor Air',
};

/** Timeout for browser geolocation requests, in milliseconds. */
export const GEOLOCATION_TIMEOUT_MS = 10000;
/** Timeout for outbound server and client API fetches, in milliseconds. */
export const OUTBOUND_API_TIMEOUT_MS = 6000;
/** Maximum accepted JSON API request body size, in bytes. */
export const MAX_REQUEST_BODY_BYTES = 16 * 1024;
/** Delay before autocomplete requests begin, in milliseconds. */
export const SEARCH_DEBOUNCE_MS = 300;
/** Map preview bounding-box coordinate delta. */
export const MAP_BBOX_DELTA = 0.04;
/** Precision used when displaying coordinates in the UI. */
export const COORD_PRECISION_DISPLAY = 3;
/** Precision used for API geocoding coordinates. */
export const COORD_PRECISION_API = 4;
