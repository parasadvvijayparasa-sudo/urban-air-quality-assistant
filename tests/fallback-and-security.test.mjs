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
  validateJsonRequest,
  validateSameOrigin,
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

test('validateSameOrigin blocks cross-site and mismatched origins while allowing same-origin', async () => {
  assert.deepEqual(
    validateSameOrigin({ headers: new Headers({ 'sec-fetch-site': 'cross-site' }) }),
    { ok: false, status: 403, error: 'Cross-site requests are not allowed.' }
  );
  assert.deepEqual(
    validateSameOrigin({
      headers: new Headers({ origin: 'https://evil.example', host: 'urban-air.vercel.app' }),
    }),
    { ok: false, status: 403, error: 'Cross-origin requests are not allowed.' }
  );
  assert.deepEqual(
    validateSameOrigin({
      headers: new Headers({ origin: 'not-a-valid-url', host: 'urban-air.vercel.app' }),
    }),
    { ok: false, status: 403, error: 'Invalid request origin.' }
  );
  assert.deepEqual(
    validateSameOrigin({
      headers: new Headers({
        'sec-fetch-site': 'same-origin',
        origin: 'https://urban-air.vercel.app',
        host: 'urban-air.vercel.app',
      }),
    }),
    { ok: true }
  );

  const crossSitePost = await parseProtectedJsonPost(
    new Request('http://localhost/api/test', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'sec-fetch-site': 'cross-site',
        'x-real-ip': '10.0.0.104',
      },
      body: JSON.stringify({ city: 'Delhi' }),
    }),
    { ratePrefix: 'test-post' }
  );
  assert.equal(crossSitePost.ok, false);
  assert.equal(crossSitePost.status, 403);
});

test('buildMockPlan and buildMockChatReply cover all commute, AQI severity, and topic branches', () => {
  const busPlan = buildMockPlan({
    city: 'Delhi',
    profile: 'Older Parents / Grandparents',
    commute: 'Bus / Metro',
    aqi: 400,
    aqiLabel: 'Severe Air',
  });
  assert.equal(busPlan.summary.co2SavedKg, 1.6);
  assert.equal(busPlan.summary.pm25ReductionPercent, 48);

  const homePlan = buildMockPlan({
    city: 'Jhajjar',
    profile: 'Breathing Issues / Asthma',
    commute: 'Stay at Home',
    aqi: 180,
    aqiLabel: 'Moderate',
  });
  assert.equal(homePlan.summary.co2SavedKg, 1.4);
  assert.equal(homePlan.summary.pm25ReductionPercent, 34);

  const otherCommutePlan = buildMockPlan({
    city: 'Kulana',
    profile: 'Custom',
    commute: 'Walking',
    aqi: 260,
    aqiLabel: 'Poor Air',
  });
  assert.equal(otherCommutePlan.summary.co2SavedKg, 1.4);
  assert.match(otherCommutePlan.categories[0].cards[1].title, /Morning Rush/i);

  assert.match(
    buildMockChatReply({ message: 'Can kids play outside?', context: { city: 'Delhi', aqi: 380 } }),
    /stay indoors today/i
  );
  assert.match(
    buildMockChatReply({ message: 'Can we walk outside?', context: { city: 'Delhi', aqi: 210 } }),
    /1:30 PM to 4:00 PM/i
  );
  assert.match(
    buildMockChatReply({ message: 'How to make a diy box fan purifier?', context: { city: 'Delhi', aqi: 300 } }),
    /MERV-13/i
  );
  assert.match(
    buildMockChatReply({ message: 'Which mask for car commute?', context: { city: 'Delhi', aqi: 300 } }),
    /N95 or KN95/i
  );
  assert.match(
    buildMockChatReply({ message: 'Should we open window while cooking?', context: { city: 'Delhi', aqi: 300 } }),
    /wet mop/i
  );
});

test('validateJsonRequest, readJsonBody, and checkRateLimit enforce bounds and evict buckets', async () => {
  const negLen = validateJsonRequest({
    headers: new Headers({ 'content-type': 'application/json', 'content-length': '-5' }),
  });
  assert.equal(negLen.ok, false);
  assert.equal(negLen.status, 400);

  const hugeLen = validateJsonRequest({
    headers: new Headers({ 'content-type': 'application/json', 'content-length': '999999' }),
  });
  assert.equal(hugeLen.ok, false);
  assert.equal(hugeLen.status, 413);

  const hugeBody = await readJsonBody({ headers: new Headers({ 'content-length': '999999' }) });
  assert.equal(hugeBody.ok, false);
  assert.equal(hugeBody.status, 413);

  const missingBody = await readJsonBody({ headers: new Headers(), body: null });
  assert.equal(missingBody.ok, false);
  assert.equal(missingBody.status, 400);

  for (let i = 0; i < 5005; i += 1) {
    checkRateLimit(`evict:${i}`, { limit: 10, windowMs: 60_000, globalLimit: 100000 });
  }
  const afterEvict = checkRateLimit('evict:fresh', { limit: 10, windowMs: 60_000, globalLimit: 100000 });
  assert.equal(afterEvict.allowed, true);
});

test('readJsonBody strips prototype-pollution keys and TTLCache cleans up failed factories', async () => {
  const maliciousPayload = '{"city":"Delhi","__proto__":{"polluted":true},"constructor":{"bad":1},"prototype":{"x":1}}';
  const req = new Request('http://localhost/api/test', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: maliciousPayload,
  });
  const parsed = await readJsonBody(req);
  assert.equal(parsed.ok, true);
  assert.equal(Object.hasOwn(parsed.body, '__proto__'), false);
  assert.equal(Object.hasOwn(parsed.body, 'constructor'), false);
  assert.equal(Object.hasOwn(parsed.body, 'prototype'), false);
  assert.equal({}.polluted, undefined);

  assert.deepEqual(validateSameOrigin(null), { ok: true });
  assert.deepEqual(
    validateSameOrigin({
      headers: new Headers({
        origin: 'https://app.example.com',
        'x-forwarded-host': 'app.example.com',
      }),
    }),
    { ok: true }
  );

  const cache = new TTLCache(10);
  await assert.rejects(
    () =>
      cache.getOrCreate('fail-key', async () => {
        throw new Error('boom');
      }),
    /boom/
  );
  const recovered = await cache.getOrCreate('fail-key', async () => 'recovered');
  assert.equal(recovered.value, 'recovered');
  assert.equal(recovered.cached, false);
});
