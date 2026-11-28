import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMockPlan, buildMockChatReply } from '../lib/fallback.js';
import { checkRateLimit, sanitizeText, TTLCache } from '../lib/security.js';

test('buildMockPlan returns 3 categories with 3 cards each and quantified impact badges', () => {
  const plan = buildMockPlan({
    city: 'Kulana, Jhajjar',
    profile: 'Breathing Issues / Asthma',
    commute: 'Bike / Scooter',
    aqi: 312,
    aqiLabel: 'Very Poor Air',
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
    context: {
      city: 'Sonipat, Delhi NCR',
      profile: 'Children at Home',
      commute: 'Car',
      aqi: 240,
      aqiLabel: 'Poor Air',
    },
  });

  assert.match(reply, /Sonipat/i);
  assert.match(reply, /MERV-13|box fan/i);
});

test('sanitizeText strips control characters and enforces max length', () => {
  const dirty = '  Hello\u0000\u0007World  ';
  assert.equal(sanitizeText(dirty, 5), 'Hello');
  assert.equal(sanitizeText(null, 50), '');
});

test('checkRateLimit blocks requests over the configured limit', () => {
  const key = `test-ip-${Date.now()}`;
  assert.equal(checkRateLimit(key, { limit: 2, windowMs: 10_000 }).allowed, true);
  assert.equal(checkRateLimit(key, { limit: 2, windowMs: 10_000 }).allowed, true);
  assert.equal(checkRateLimit(key, { limit: 2, windowMs: 10_000 }).allowed, false);
});

test('TTLCache stores, expires, and evicts oldest entry when maxEntries is reached', async () => {
  const cache = new TTLCache(2);
  cache.set('k1', { n: 1 }, 5_000);
  cache.set('k2', { n: 2 }, 5_000);
  cache.set('k3', { n: 3 }, 5_000);

  assert.equal(cache.get('k1'), null);
  assert.deepEqual(cache.get('k2'), { n: 2 });
  assert.deepEqual(cache.get('k3'), { n: 3 });

  const shortCache = new TTLCache(10);
  shortCache.set('exp', { ok: true }, 40);
  assert.deepEqual(shortCache.get('exp'), { ok: true });
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(shortCache.get('exp'), null);
});
