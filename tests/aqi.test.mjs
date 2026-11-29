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
  await assert.rejects(
    () => fetchLiveAqiByCoords({ lat: 95, lon: 77.01, resolvedName: 'Invalid' }),
    /Invalid location coordinates/i
  );
  await assert.rejects(
    () => fetchLiveAqiByCoords({ lat: Number.NaN, lon: 77.01, resolvedName: 'Invalid' }),
    /Invalid location coordinates/i
  );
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

    globalThis.fetch = async () => ({
      ok: true,
      json: async () => ({ current: { us_aqi: 245.6, pm2_5: null, pm10: null } }),
    });
    const coordFallback = await fetchLiveAqiByCoords({ lat: 28.6139, lon: 77.209 });
    assert.equal(coordFallback.aqi, 246);
    assert.equal(coordFallback.pm25, null);
    assert.equal(coordFallback.pm10, null);
    assert.equal(coordFallback.resolvedName, '28.614, 77.209');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchLiveAqi resolves geocode + Open-Meteo and handles geocode failures', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({ ok: false, status: 502 });
    await assert.rejects(() => fetchLiveAqi('Kulana'), /Could not look up this place/i);

    globalThis.fetch = async () => ({ ok: true, json: async () => ({ results: [] }) });
    await assert.rejects(() => fetchLiveAqi('NowhereVille'), /Could not find "NowhereVille"/i);

    globalThis.fetch = async (url) => {
      if (String(url).startsWith('/api/geocode')) {
        return {
          ok: true,
          json: async () => ({
            results: [{ lat: 28.65, lon: 76.68, shortName: 'Kulana, Haryana, India' }],
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({ current: { us_aqi: 312.4, pm2_5: 138.2, pm10: 210.7 } }),
      };
    };
    const live = await fetchLiveAqi('Kulana');
    assert.equal(live.aqi, 312);
    assert.equal(live.pm25, 138);
    assert.equal(live.pm10, 211);
    assert.equal(live.resolvedName, 'Kulana, Haryana, India');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
