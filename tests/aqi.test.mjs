import test from 'node:test';
import assert from 'node:assert/strict';
import { getAqiMeta, fetchLiveAqi, fetchLiveAqiByCoords } from '../lib/aqi.js';

test('getAqiMeta returns correct Yellow, Orange, Red, and Maroon tiers', () => {
  assert.equal(getAqiMeta(150).tier, 'yellow');
  assert.equal(getAqiMeta(250).tier, 'orange');
  assert.equal(getAqiMeta(350).tier, 'red');
  assert.equal(getAqiMeta(450).tier, 'maroon');
});

test('fetchLiveAqi rejects empty city input', async () => {
  await assert.rejects(() => fetchLiveAqi('   '), /type your village, town, or city/i);
});

test('fetchLiveAqiByCoords handles Open-Meteo non-OK and missing data errors', async () => {
  const originalFetch = globalThis.fetch;

  try {
    globalThis.fetch = async () => ({ ok: false, status: 503 });
    await assert.rejects(
      () => fetchLiveAqiByCoords({ lat: 28.99, lon: 77.01, resolvedName: 'Sonipat' }),
      /Could not get live air numbers/i
    );

    globalThis.fetch = async () => ({
      ok: true,
      json: async () => ({ current: {} }),
    });
    await assert.rejects(
      () => fetchLiveAqiByCoords({ lat: 28.99, lon: 77.01, resolvedName: 'Sonipat' }),
      /not ready for this place/i
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
