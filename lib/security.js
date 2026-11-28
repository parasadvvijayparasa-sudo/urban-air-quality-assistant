import { DEFAULT_LOCATION } from './constants.js';

/**
 * Lightweight security, input sanitization, in-memory rate limiting,
 * and short-lived TTL caching utilities.
 */

const rateBuckets = new Map();

/**
 * Extracts a client IP, preferring platform-verified headers over client-spoofable ones.
 */
export function getClientIp(request) {
  const headers = request?.headers;
  if (!headers?.get) return 'local';

  const vercelIp = headers.get('x-vercel-forwarded-for');
  if (vercelIp) return vercelIp.split(',')[0].trim();

  const realIp = headers.get('x-real-ip');
  if (realIp) return realIp.trim();

  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();

  return 'local';
}

function incrementBucket(bucketKey, limit, windowMs, now) {
  const entry = rateBuckets.get(bucketKey);
  if (!entry || now >= entry.resetAt) {
    rateBuckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1 };
  }

  if (entry.count >= limit) {
    return { allowed: false, remaining: 0 };
  }

  entry.count += 1;
  return { allowed: true, remaining: limit - entry.count };
}

/**
 * In-memory fixed-window rate limiter with a global fallback bucket
 * so spoofed IP headers cannot bypass server limits.
 */
export function checkRateLimit(
  key,
  { limit = 30, windowMs = 60_000, globalLimit = 300 } = {}
) {
  const now = Date.now();

  if (rateBuckets.size > 1000) {
    for (const [k, v] of rateBuckets.entries()) {
      if (now >= v.resetAt) rateBuckets.delete(k);
    }
  }

  const routePrefix = String(key).split(':')[0] || 'api';
  const globalCheck = incrementBucket(`global:${routePrefix}`, globalLimit, windowMs, now);
  if (!globalCheck.allowed) {
    return { allowed: false, remaining: 0 };
  }

  return incrementBucket(key, limit, windowMs, now);
}

/**
 * Trims, strips control characters, and bounds string length.
 */
export function sanitizeText(value, maxLength = 200) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLength);
}

/**
 * Shared input parser and sanitizer for /api/generate-plan and /api/chat.
 */
export function parseHouseholdContext(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const rawAqi = Number(src.aqi);

  return {
    city: sanitizeText(src.city, 120) || DEFAULT_LOCATION.city,
    profile: sanitizeText(src.profile, 60) || DEFAULT_LOCATION.profile,
    commute: sanitizeText(src.commute, 60) || DEFAULT_LOCATION.commute,
    aqi: Number.isFinite(rawAqi)
      ? Math.min(999, Math.max(0, Math.round(rawAqi)))
      : DEFAULT_LOCATION.aqi,
    aqiLabel: sanitizeText(src.aqiLabel, 40) || DEFAULT_LOCATION.aqiLabel,
  };
}

/**
 * Bounded in-memory TTL cache for API responses (evicts oldest entry at maxEntries).
 */
export class TTLCache {
  constructor(maxEntries = 100) {
    this.maxEntries = maxEntries;
    this.store = new Map();
  }

  get(key) {
    const item = this.store.get(key);
    if (!item) return null;
    if (Date.now() > item.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return item.value;
  }

  set(key, value, ttlMs = 300_000) {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) this.store.delete(oldestKey);
    }
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }
}
