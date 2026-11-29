import { DEFAULT_LOCATION, MAX_REQUEST_BODY_BYTES } from './constants.js';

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

/**
 * Reject cross-site state-changing requests via Fetch Metadata and Origin/Host checks.
 * @param {Request} request Incoming request.
 * @returns {{ok: true} | {ok: false, status: 403, error: string}} Origin validation result.
 */
export function validateSameOrigin(request) {
  const headers = request?.headers;
  if (!headers?.get) return { ok: true };

  const fetchSite = (headers.get('sec-fetch-site') || '').trim().toLowerCase();
  if (fetchSite === 'cross-site') {
    return { ok: false, status: 403, error: 'Cross-site requests are not allowed.' };
  }

  const origin = (headers.get('origin') || '').trim();
  if (!origin) return { ok: true };

  const expectedHost = (headers.get('x-forwarded-host') || headers.get('host') || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (!expectedHost) return { ok: true };

  try {
    const originHost = new URL(origin).host.toLowerCase();
    if (originHost !== expectedHost) {
      return { ok: false, status: 403, error: 'Cross-origin requests are not allowed.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, status: 403, error: 'Invalid request origin.' };
  }
}

/**
 * Validate that a request declares a JSON media type and a bounded Content-Length.
 * @param {Request} request Request to validate.
 * @returns {{ok: boolean, status?: number, error?: string}}
 */
export function validateJsonRequest(request) {
  const contentType = request?.headers?.get?.('content-type') || '';
  if (!/^application\/json(?:\s*;|$)/i.test(contentType.trim())) {
    return { ok: false, status: 415, error: 'Content-Type must be application/json.' };
  }
  const declaredLength = Number(request.headers?.get?.('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength < 0) {
    return { ok: false, status: 400, error: 'Invalid Content-Length header.' };
  }
  if (Number.isFinite(declaredLength) && declaredLength > MAX_REQUEST_BODY_BYTES) {
    return { ok: false, status: 413, error: 'Request body is too large.' };
  }
  return { ok: true };
}

/**
 * Enforce route and global rate limits for a request and return a uniform guard result.
 * @param {Request} request Incoming request.
 * @param {{prefix: string, limit?: number, windowMs?: number, message?: string}} options Rate-limit config.
 * @returns {{ok: true} | {ok: false, status: 429, error: string, retryAfterSeconds: number}} Guard decision.
 */
export function enforceRateLimit(
  request,
  {
    prefix,
    limit = 30,
    windowMs = 60_000,
    message = 'Too many requests. Please wait a moment and try again.',
  }
) {
  const { allowed } = checkRateLimit(`${prefix}:${getClientIp(request)}`, { limit, windowMs });
  return allowed
    ? { ok: true }
    : { ok: false, status: 429, error: message, retryAfterSeconds: Math.max(1, Math.ceil(windowMs / 1000)) };
}

/**
 * Build standard HTTP ResponseInit options (status + optional Retry-After) for a failed guard.
 * @param {{status: number, retryAfterSeconds?: number}} guard Failed guard result.
 * @returns {{status: number, headers?: Record<string, string>}} Response init options.
 */
export function getGuardErrorInit(guard) {
  return guard.retryAfterSeconds
    ? { status: guard.status, headers: { 'Retry-After': String(guard.retryAfterSeconds) } }
    : { status: guard.status };
}

/**
 * Validate headers, origin, per-route/global rate limits, and parse a JSON object body.
 * @param {Request} request Incoming POST request.
 * @param {{ratePrefix: string, limit?: number, windowMs?: number, rateLimitMessage?: string}} options Guard config.
 * @returns {Promise<{ok: true, body: Record<string, unknown>} | {ok: false, status: number, error: string, retryAfterSeconds?: number}>}
 */
export async function parseProtectedJsonPost(
  request,
  {
    ratePrefix,
    limit = 30,
    windowMs = 60_000,
    rateLimitMessage = 'Too many requests. Please wait a moment and try again.',
  }
) {
  const originCheck = validateSameOrigin(request);
  if (!originCheck.ok) return originCheck;

  const validation = validateJsonRequest(request);
  if (!validation.ok) return validation;

  const rate = enforceRateLimit(request, {
    prefix: ratePrefix,
    limit,
    windowMs,
    message: rateLimitMessage,
  });
  if (!rate.ok) return rate;

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody;

  const { body } = parsedBody;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, status: 400, error: 'Request body must be a JSON object.' };
  }
  return { ok: true, body };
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

/**
 * Check route and global in-process rate limits.
 * These counters and buckets are process-local/in-memory. They reset when a
 * serverless instance or process restarts and are not shared across instances;
 * use a shared store such as Redis for consistent limits in a multi-instance deployment.
 * @param {string} key Unique client or route key.
 * @param {{limit?: number, windowMs?: number, globalLimit?: number}} options Limits.
 * @returns {{allowed: boolean, remaining: number}} Rate-limit result.
 */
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
export async function readJsonBody(request, { maxBytes = MAX_REQUEST_BODY_BYTES } = {}) {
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
    const parsed = JSON.parse(new TextDecoder().decode(bytes), (key, value) => {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        return undefined;
      }
      return value;
    });
    return { ok: true, body: parsed };
  } catch {
    return { ok: false, status: 400, error: 'Invalid JSON request body.' };
  } finally {
    reader.releaseLock();
  }
}

/**
 * Trim text, strip control characters, and enforce a maximum length.
 * @param {unknown} value Input value.
 * @param {number} maxLength Maximum output length.
 * @returns {string} Sanitized text.
 */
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

/**
 * Normalize household and location values before prompts or cache keys.
 * @param {Record<string, unknown>} raw Raw household context.
 * @returns {{city: string, profile: string, commute: string, aqi: number, aqiLabel: string}} Normalized context.
 */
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
