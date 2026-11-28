import { DEFAULT_LOCATION } from './constants.js';

/**
 * Request safety, in-process rate limiting, and bounded TTL caching helpers.
 * In-memory state is best-effort only; use a shared store for multi-instance deployments.
 */
const rateBuckets = new Map();
const MAX_RATE_BUCKETS = 5000;

/**
 * Use platform-provided client-IP headers only. Do not trust the leftmost
 * x-forwarded-for value: clients can supply that header themselves.
 */
export function getClientIp(request) {
  const headers = request?.headers;
  if (!headers?.get) return 'unknown';

  const candidate = headers.get('x-vercel-forwarded-for') || headers.get('x-real-ip');
  if (!candidate) return 'unknown';
  return candidate.split(',')[0].trim().slice(0, 64) || 'unknown';
}

function incrementBucket(bucketKey, limit, windowMs, now) {
  const entry = rateBuckets.get(bucketKey);
  if (!entry || now >= entry.resetAt) {
    rateBuckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1 };
  }

  if (entry.count >= limit) return { allowed: false, remaining: 0 };
  entry.count += 1;
  return { allowed: true, remaining: limit - entry.count };
}

export function checkRateLimit(
  key,
  { limit = 30, windowMs = 60_000, globalLimit = 300 } = {}
) {
  const now = Date.now();
  if (rateBuckets.size >= MAX_RATE_BUCKETS) {
    for (const [bucketKey, entry] of rateBuckets) {
      if (now >= entry.resetAt) rateBuckets.delete(bucketKey);
    }
    while (rateBuckets.size >= MAX_RATE_BUCKETS) {
      const oldestKey = rateBuckets.keys().next().value;
      if (oldestKey === undefined) break;
      rateBuckets.delete(oldestKey);
    }
  }

  const routePrefix = String(key).split(':')[0] || 'api';
  const globalCheck = incrementBucket(`global:${routePrefix}`, globalLimit, windowMs, now);
  if (!globalCheck.allowed) return { allowed: false, remaining: 0 };
  return incrementBucket(key, limit, windowMs, now);
}

/** Read JSON without buffering an unbounded request body in memory. */
export async function readJsonBody(request, { maxBytes = 16 * 1024 } = {}) {
  const declaredLength = Number(request.headers?.get?.('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    return { ok: false, status: 413, error: 'Request body is too large.' };
  }

  const reader = request.body?.getReader?.();
  if (!reader) return { ok: false, status: 400, error: 'Invalid JSON request body.' };

  const chunks = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return { ok: false, status: 413, error: 'Request body is too large.' };
      }
      chunks.push(value);
    }

    const bytes = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { ok: true, body: JSON.parse(new TextDecoder().decode(bytes)) };
  } catch {
    return { ok: false, status: 400, error: 'Invalid JSON request body.' };
  } finally {
    reader.releaseLock();
  }
}

/** Trims, strips control characters, and bounds string length. */
export function sanitizeText(value, maxLength = 200) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLength);
}

const ALLOWED_PROFILES = new Set([
  'Children at Home',
  'Older Parents / Grandparents',
  'Breathing Issues / Asthma',
  'Healthy Adults Only',
]);
const ALLOWED_COMMUTES = new Set(['Car', 'Bike / Scooter', 'Bus / Metro', 'Stay at Home']);

/** Normalize user-provided household values before they enter prompts or cache keys. */
export function parseHouseholdContext(raw = {}) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const rawAqi = Number(src.aqi);
  const profile = sanitizeText(src.profile, 60);
  const commute = sanitizeText(src.commute, 60);

  return {
    city: sanitizeText(src.city, 120) || DEFAULT_LOCATION.city,
    profile: ALLOWED_PROFILES.has(profile) ? profile : DEFAULT_LOCATION.profile,
    commute: ALLOWED_COMMUTES.has(commute) ? commute : DEFAULT_LOCATION.commute,
    aqi: Number.isFinite(rawAqi)
      ? Math.min(999, Math.max(0, Math.round(rawAqi)))
      : DEFAULT_LOCATION.aqi,
    aqiLabel: sanitizeText(src.aqiLabel, 40) || DEFAULT_LOCATION.aqiLabel,
  };
}

/** Bounded LRU TTL cache with request coalescing for identical in-flight work. */
export class TTLCache {
  constructor(maxEntries = 100) {
    this.maxEntries = Math.max(1, maxEntries);
    this.store = new Map();
    this.inFlight = new Map();
  }

  get(key) {
    const item = this.store.get(key);
    if (!item) return null;
    if (Date.now() >= item.expiresAt) {
      this.store.delete(key);
      return null;
    }
    this.store.delete(key);
    this.store.set(key, item);
    return item.value;
  }

  set(key, value, ttlMs = 300_000) {
    this.store.delete(key);
    while (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) break;
      this.store.delete(oldestKey);
    }
    this.store.set(key, { value, expiresAt: Date.now() + Math.max(0, ttlMs) });
  }

  async getOrCreate(key, factory, ttlMs = 300_000) {
    const cached = this.get(key);
    if (cached !== null) return { value: cached, cached: true };

    const pending = this.inFlight.get(key);
    if (pending) return { value: await pending, cached: true };

    const work = Promise.resolve().then(factory);
    this.inFlight.set(key, work);
    try {
      const value = await work;
      this.set(key, value, ttlMs);
      return { value, cached: false };
    } finally {
      if (this.inFlight.get(key) === work) this.inFlight.delete(key);
    }
  }
}
