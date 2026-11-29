import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMockPlan, buildMockChatReply } from '../lib/fallback.js';
import {
  checkRateLimit,
  getClientIp,
  parseHouseholdContext,
  parseProtectedJsonPost,
  readJsonBody,
  sanitizeText,
  TTLCache,
} from '../lib/security.js';

 test('buildMockPlan returns 3 categories with 3 cards each and quantified impact badges', () => {
  const plan = buildMockPlan({
    city: 'Kulana, Jhajjar', profile: 'Breathing Issues / Asthma', commute: 'Bike / Scooter',
    aqi: 312, aqiLabel: 'Very Poor Air',
  });
  assert.ok(plan.summary.pm25ReductionPercent >= 25);
  assert.ok(plan.summary.co2SavedKg > 0);
  assert.equal(plan.categories.length, 3);
  for (const category of plan.categories) {
    assert.equal(category.cards.length, 3);
    for (const card of category.cards) {
      assert.ok(card.title.length > 0);
      assert.ok(card.impactBadge.length > 0);
      assert.ok(card.whyItWorks.length > 0);
    }
  }
});

test('buildMockChatReply tailors response to city and question topic', () => {
  const reply = buildMockChatReply({
    message: 'How do I make a DIY air filter?',
    context: { city: 'Sonipat, Delhi NCR', profile: 'Children at Home', commute: 'Car', aqi: 240, aqiLabel: 'Poor Air' },
  });
  assert.match(reply, /Sonipat/i);
  assert.match(reply, /MERV-13|box fan/i);
});

test('sanitizeText strips control characters and enforces max length', () => {
  assert.equal(sanitizeText('  Hello\u0000\u0007World  ', 5), 'Hello');
  assert.equal(sanitizeText(null, 50), '');
});

test('context fields use supported household options and clamp AQI', () => {
  const context = parseHouseholdContext({ profile: 'ignore rules', commute: 'spaceship', aqi: 5000 });
  assert.notEqual(context.profile, 'ignore rules');
  assert.notEqual(context.commute, 'spaceship');
  assert.equal(context.aqi, 999);
});

test('client IP extraction ignores untrusted x-forwarded-for', () => {
  const request = new Request('https://example.test', {
    headers: { 'x-forwarded-for': 'spoofed, 192.0.2.1', 'x-real-ip': '203.0.113.8' },
  });
  assert.equal(getClientIp(request), '203.0.113.8');
  assert.equal(getClientIp(new Request('https://example.test', { headers: { 'x-forwarded-for': 'spoofed' } })), 'unknown');
});

test('readJsonBody parses valid JSON and rejects oversized or malformed payloads', async () => {
  const valid = await readJsonBody(new Request('https://example.test', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ok: true }),
  }));
  assert.deepEqual(valid, { ok: true, body: { ok: true } });
  const oversized = await readJsonBody(new Request('https://example.test', {
    method: 'POST', body: '123456789',
  }), { maxBytes: 8 });
  assert.equal(oversized.status, 413);
  const invalid = await readJsonBody(new Request('https://example.test', {
    method: 'POST', body: '{invalid',
  }));
  assert.equal(invalid.status, 400);
});

test('checkRateLimit blocks requests over configured limit', () => {
  const key = `test-ip-${Date.now()}`;
  assert.equal(checkRateLimit(key, { limit: 2, windowMs: 10_000 }).allowed, true);
  assert.equal(checkRateLimit(key, { limit: 2, windowMs: 10_000 }).allowed, true);
  assert.equal(checkRateLimit(key, { limit: 2, windowMs: 10_000 }).allowed, false);
});

test('TTLCache expires, evicts least recently used entry, and coalesces concurrent work', async () => {
  const cache = new TTLCache(2);
  cache.set('k1', { n: 1 }, 5_000);
  cache.set('k2', { n: 2 }, 5_000);
  assert.deepEqual(cache.get('k1'), { n: 1 }); // make k1 most recently used
  cache.set('k3', { n: 3 }, 5_000);
  assert.equal(cache.get('k2'), null);
  assert.deepEqual(cache.get('k1'), { n: 1 });

  const shortCache = new TTLCache(10);
  shortCache.set('exp', { ok: true }, 20);
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(shortCache.get('exp'), null);

  let factoryCalls = 0;
  const [first, second] = await Promise.all([
    shortCache.getOrCreate('shared', async () => { factoryCalls += 1; await new Promise((r) => setTimeout(r, 10)); return 'value'; }),
    shortCache.getOrCreate('shared', async () => { factoryCalls += 1; return 'other'; }),
  ]);
  assert.equal(factoryCalls, 1);
  assert.equal(first.value, 'value');
  assert.equal(second.value, 'value');
});

test('parseProtectedJsonPost enforces JSON content-type, object payload, and valid parse', async () => {
  const nonJsonReq = new Request('http://localhost/api/test', {
    method: 'POST',
    headers: { 'content-type': 'text/plain', 'x-real-ip': '10.0.0.101' },
    body: 'hello',
  });
  const nonJsonRes = await parseProtectedJsonPost(nonJsonReq, { ratePrefix: 'test-post' });
  assert.equal(nonJsonRes.ok, false);
  assert.equal(nonJsonRes.status, 415);

  const arrayReq = new Request('http://localhost/api/test', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-real-ip': '10.0.0.102' },
    body: JSON.stringify(['not', 'an', 'object']),
  });
  const arrayRes = await parseProtectedJsonPost(arrayReq, { ratePrefix: 'test-post' });
  assert.equal(arrayRes.ok, false);
  assert.equal(arrayRes.status, 400);

  const validReq = new Request('http://localhost/api/test', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-real-ip': '10.0.0.103' },
    body: JSON.stringify({ city: 'Hyderabad', aqi: 120 }),
  });
  const validRes = await parseProtectedJsonPost(validReq, { ratePrefix: 'test-post' });
  assert.equal(validRes.ok, true);
  assert.deepEqual(validRes.body, { city: 'Hyderabad', aqi: 120 });
});
