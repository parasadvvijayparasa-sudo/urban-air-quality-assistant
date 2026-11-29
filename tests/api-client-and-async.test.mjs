import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchJson, postJson } from '../lib/apiClient.js';
import { createRequestTracker } from '../lib/requestTracker.js';
import { buildOsmEmbedUrl } from '../lib/locationAutocomplete.js';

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
    const okData = await postJson('/api/generate-plan', { city: 'Delhi' });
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
});

test('buildOsmEmbedUrl formats valid coordinates and rejects invalid inputs', () => {
  assert.equal(buildOsmEmbedUrl(null), null);
  assert.equal(buildOsmEmbedUrl({ lat: Number.NaN, lon: 77.2 }), null);
  const url = buildOsmEmbedUrl({ lat: 28.6139, lon: 77.209 });
  assert.match(url, /^https:\/\/www\.openstreetmap\.org\/export\/embed\.html\?bbox=/);
  assert.match(url, /marker=28\.6139%2C77\.209/);
});
