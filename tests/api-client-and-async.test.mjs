import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchJson, postJson } from '../lib/apiClient.js';
import { createRequestTracker } from '../lib/requestTracker.js';
import {
  buildOsmEmbedUrl,
  formatLiveAqiHelper,
  getNextAutocompleteIndex,
} from '../lib/locationAutocomplete.js';
import { forwardGeocode, reverseGeocode } from '../lib/geocode.js';

test('fetchJson and postJson standardize success, HTTP errors, malformed JSON, network failures, and aborts', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url, init) => {
      assert.equal(url, '/api/generate-plan');
      assert.equal(init.method, 'POST');
      assert.equal(init.headers['Content-Type'], 'application/json');
      return new Response(JSON.stringify({ source: 'fallback', summary: 'ok' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };
    const okData = await postJson('/api/generate-plan', { city: 'Delhi' }, { signal: new AbortController().signal });
    assert.deepEqual(okData, { source: 'fallback', summary: 'ok' });

    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: 'Rate limit exceeded' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      });
    await assert.rejects(
      () => fetchJson('/api/chat', {}, 'Fallback error'),
      /Rate limit exceeded/
    );

    globalThis.fetch = async () => new Response('<html>502</html>', { status: 502 });
    await assert.rejects(
      () => fetchJson('/api/chat', {}, 'Service unavailable'),
      /Service unavailable/
    );

    globalThis.fetch = async () => new Response('not-json', { status: 200 });
    await assert.rejects(
      () => fetchJson('/api/chat', {}, 'Service unavailable'),
      /invalid JSON response/
    );

    globalThis.fetch = async () => {
      throw new TypeError('Failed to fetch');
    };
    await assert.rejects(
      () => fetchJson('/api/chat', {}, 'Network error reaching server.'),
      /Network error reaching server\./
    );

    globalThis.fetch = async () => {
      const abortErr = new Error('Aborted');
      abortErr.name = 'AbortError';
      throw abortErr;
    };
    await assert.rejects(
      () => fetchJson('/api/chat', {}, 'Should not mask abort'),
      (err) => err?.name === 'AbortError'
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('createRequestTracker prevents stale out-of-order responses and aborts superseded requests', async () => {
  const tracker = createRequestTracker();
  const committed = [];
  let loading = false;

  async function simulateAsyncWork(label, delayMs) {
    const req = tracker.begin();
    loading = true;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    if (!req.isCurrent()) return;
    committed.push(label);
    loading = false;
  }

  const first = simulateAsyncWork('City A (slow)', 40);
  const req1Id = tracker.currentId();
  const second = simulateAsyncWork('City B (fast)', 5);
  const req2Id = tracker.currentId();

  assert.equal(tracker.isCurrent(req1Id), false);
  assert.equal(tracker.isCurrent(req2Id), true);

  await Promise.all([first, second]);

  assert.deepEqual(committed, ['City B (fast)']);
  assert.equal(loading, false);

  const req3 = tracker.begin();
  assert.equal(req3.signal.aborted, false);
  tracker.reset();
  assert.equal(req3.signal.aborted, true);
  tracker.reset();
});

test('buildOsmEmbedUrl and formatLiveAqiHelper format valid inputs and handle empty states', () => {
  assert.equal(buildOsmEmbedUrl(null), null);
  assert.equal(buildOsmEmbedUrl({ lat: Number.NaN, lon: 77.2 }), null);
  const url = buildOsmEmbedUrl({ lat: 28.6139, lon: 77.209 });
  assert.match(url, /^https:\/\/www\.openstreetmap\.org\/export\/embed\.html\?bbox=/);
  assert.match(url, /marker=28\.6139%2C77\.209/);

  assert.match(formatLiveAqiHelper(null), /Type any village/);
  assert.equal(
    formatLiveAqiHelper({ resolvedName: 'Delhi', pm25: 142 }),
    'Live: Delhi · Fine Dust: 142'
  );
  assert.equal(
    formatLiveAqiHelper({ resolvedName: 'Kulana', pm25: null }),
    'Live: Kulana'
  );
  assert.equal(getNextAutocompleteIndex(1, 3, 'Tab'), 1);
});

test('forwardGeocode uses Google results when available and falls back to Nominatim otherwise', async () => {
  const googleRes = await forwardGeocode({
    q: 'Sonipat',
    googleKey: 'test-key',
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        results: [{ formatted_address: 'Sonipat, Haryana, India', geometry: { location: { lat: 28.99, lng: 77.01 } } }],
      }),
    }),
  });
  assert.equal(googleRes.provider, 'google');
  assert.equal(googleRes.results[0].shortName, 'Sonipat, Haryana, India');

  let calls = 0;
  const fallbackRes = await forwardGeocode({
    q: 'Kulana',
    googleKey: 'test-key',
    fetchImpl: async () => {
      calls += 1;
      if (calls === 1) return { ok: false, status: 500 };
      return {
        ok: true,
        json: async () => [{ display_name: 'Kulana, Haryana, India', address: { village: 'Kulana' }, lat: '28.65', lon: '76.68' }],
      };
    },
  });
  assert.equal(fallbackRes.provider, 'nominatim');
  assert.equal(fallbackRes.results[0].lat, 28.65);

  const shortRes = await forwardGeocode({ q: 'a', googleKey: 'test-key' });
  assert.deepEqual(shortRes, { results: [], provider: 'google' });

  let revCalls = 0;
  const revFallback = await reverseGeocode({
    lat: 28.65,
    lon: 76.68,
    googleKey: 'test-key',
    fetchImpl: async () => {
      revCalls += 1;
      if (revCalls === 1) return { ok: false, status: 500 };
      return {
        ok: true,
        json: async () => ({
          display_name: 'Kulana, Jhajjar, Haryana, India',
          address: { village: 'Kulana', state: 'Haryana', country: 'India' },
        }),
      };
    },
  });
  assert.equal(revFallback.provider, 'nominatim');
  assert.equal(revFallback.result.shortName, 'Kulana, Haryana, India');
});
