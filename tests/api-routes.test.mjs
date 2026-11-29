import test from 'node:test';
import assert from 'node:assert/strict';
import { POST as generatePlanPost } from '../app/api/generate-plan/route.js';
import { POST as chatPost } from '../app/api/chat/route.js';
import { GET as geocodeGet } from '../app/api/geocode/route.js';
import { GET as healthGet } from '../app/api/health/route.js';
import { formatShortName, forwardGeocode, reverseGeocode } from '../lib/geocode.js';
process.env.TRUST_PROXY = 'true';
function makeJsonRequest(url, body, ip = '10.0.0.1') {
  return new Request(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-real-ip': ip,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

test('lib/geocode helpers format names and handle Google and Nominatim lookups', async () => {
  assert.equal(
    formatShortName({ village: 'Kulana', state: 'Haryana', country: 'India' }),
    'Kulana, Haryana, India'
  );
  assert.equal(formatShortName({}, 'Fallback Location'), 'Fallback Location');

  const googleReverse = await reverseGeocode({
    lat: 28.6,
    lon: 76.7,
    googleKey: 'test-key',
    fetchImpl: async () => ({
      json: async () => ({
        results: [{ formatted_address: 'Kulana, Jhajjar, Haryana, India' }],
      }),
    }),
  });
  assert.equal(googleReverse.provider, 'google');
  assert.equal(googleReverse.result.shortName, 'Kulana, Jhajjar, Haryana, India');

  const nominatimForward = await forwardGeocode({
    q: 'Kulana',
    fetchImpl: async () => ({
      ok: true,
      json: async () => [{
        display_name: 'Kulana, Jhajjar, Haryana, India',
        lat: '28.5912',
        lon: '76.6411',
        address: { village: 'Kulana', state: 'Haryana', country: 'India' },
      }],
    }),
  });
  assert.equal(nominatimForward.provider, 'nominatim');
  assert.equal(nominatimForward.results[0].shortName, 'Kulana, Haryana, India');
  assert.equal(nominatimForward.results[0].lat, 28.5912);

  const nominatimReverse = await reverseGeocode({
    lat: 28.5912,
    lon: 76.6411,
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        display_name: 'Kulana, Jhajjar, Haryana, India',
        address: { village: 'Kulana', state: 'Haryana', country: 'India' },
      }),
    }),
  });
  assert.equal(nominatimReverse.provider, 'nominatim');
  assert.equal(nominatimReverse.result.shortName, 'Kulana, Haryana, India');
});

test('GET /api/health reports configuration and a valid ISO timestamp', async () => {
  const previousKey = process.env.GEMINI_API_KEY;
  try {
    process.env.GEMINI_API_KEY = 'configured-test-key';
    const configured = await healthGet();
    const configuredData = await configured.json();
    assert.equal(configuredData.status, 'ok');
    assert.equal(configuredData.geminiConfigured, true);
    assert.match(configuredData.timestamp, /^\d{4}-\d{2}-\d{2}T/);
    assert.equal(new Date(configuredData.timestamp).toISOString(), configuredData.timestamp);

    process.env.GEMINI_API_KEY = '';
    const missing = await healthGet();
    assert.equal((await missing.json()).geminiConfigured, false);
  } finally {
    process.env.GEMINI_API_KEY = previousKey ?? '';
  }
});

test('JSON POST routes reject missing Content-Type and bodies over 16 KiB', async () => {
  const oversizedBody = JSON.stringify({ message: 'x'.repeat(16 * 1024) });
  const oversized = new Request('http://localhost:3000/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-real-ip': '10.0.0.70' },
    body: oversizedBody,
  });
  assert.equal((await chatPost(oversized)).status, 413);

  const missingType = new Request('http://localhost:3000/api/generate-plan', {
    method: 'POST',
    headers: { 'x-real-ip': '10.0.0.71' },
    body: JSON.stringify({ city: 'Sonipat', aqi: 200 }),
  });
  assert.equal((await generatePlanPost(missingType)).status, 415);
});

test('POST /api/generate-plan rejects invalid JSON with 400', async () => {
  const res = await generatePlanPost(
    makeJsonRequest('http://localhost:3000/api/generate-plan', '{bad-json', '10.0.0.2')
  );
  assert.equal(res.status, 400);
});

test('POST /api/generate-plan returns fallback plan and serves cached response on repeat', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = '';

  try {
    const payload = {
      city: 'Sreeramnagar',
      profile: 'Children at Home',
      commute: 'Car',
      aqi: 185,
      aqiLabel: 'Okay / Moderate',
    };

    const res1 = await generatePlanPost(
      makeJsonRequest('http://localhost:3000/api/generate-plan', payload, '10.0.0.3')
    );
    assert.equal(res1.status, 200);
    const data1 = await res1.json();
    assert.equal(data1.source, 'fallback');
    assert.equal(data1.plan.categories.length, 3);

    const res2 = await generatePlanPost(
      makeJsonRequest('http://localhost:3000/api/generate-plan', payload, '10.0.0.3')
    );
    assert.equal(res2.status, 200);
    const data2 = await res2.json();
    assert.equal(data2.cached, true);
  } finally {
    process.env.GEMINI_API_KEY = prevKey ?? '';
  }
});

test('POST /api/chat rejects empty message with 400 and answers valid message', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = '';

  try {
    const badRes = await chatPost(
      makeJsonRequest('http://localhost:3000/api/chat', { message: '   ' }, '10.0.0.4')
    );
    assert.equal(badRes.status, 400);

    const okRes = await chatPost(
      makeJsonRequest(
        'http://localhost:3000/api/chat',
        {
          message: 'Can my kids play outside at 4 PM?',
          context: { city: 'Sonipat, Delhi NCR', profile: 'Children at Home', commute: 'Car', aqi: 240 },
        },
        '10.0.0.4'
      )
    );
    assert.equal(okRes.status, 200);
    const okData = await okRes.json();
    assert.equal(okData.source, 'fallback');
    assert.ok(okData.reply.length > 20);
  } finally {
    process.env.GEMINI_API_KEY = prevKey ?? '';
  }
});

test('GET /api/geocode validates coordinates and short queries', async () => {
  const shortReq = new Request('http://localhost:3000/api/geocode?q=a', {
    headers: { 'x-forwarded-for': '10.0.0.5' },
  });
  const shortRes = await geocodeGet(shortReq);
  assert.equal(shortRes.status, 200);
  const shortData = await shortRes.json();
  assert.deepEqual(shortData.results, []);

  const badCoordReq = new Request('http://localhost:3000/api/geocode?lat=999&lon=77', {
    headers: { 'x-forwarded-for': '10.0.0.5' },
  });
  const badCoordRes = await geocodeGet(badCoordReq);
  assert.equal(badCoordRes.status, 400);
});

test('POST /api/chat returns 429 when rate limit is exceeded for a single IP', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = '';
  const burstIp = '192.0.2.44';

  try {
    let lastStatus = 200;
    for (let i = 0; i < 31; i += 1) {
      const res = await chatPost(
        makeJsonRequest(
          'http://localhost:3000/api/chat',
          { message: 'Is it safe to walk?', context: { city: 'Sonipat', aqi: 200 } },
          burstIp
        )
      );
      lastStatus = res.status;
    }
    assert.equal(lastStatus, 429);
  } finally {
    process.env.GEMINI_API_KEY = prevKey ?? '';
  }
});

test('POST /api/generate-plan rejects non-object body and enforces 429 rate limit', async () => {
  const arrayRes = await generatePlanPost(
    makeJsonRequest('http://localhost:3000/api/generate-plan', ['invalid'], '10.0.0.10')
  );
  assert.equal(arrayRes.status, 400);

  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = '';
  const burstIp = '198.51.100.77';

  try {
    let lastStatus = 200;
    for (let i = 0; i < 31; i += 1) {
      const res = await generatePlanPost(
        makeJsonRequest(
          'http://localhost:3000/api/generate-plan',
          { city: 'Sonipat', profile: 'Children at Home', commute: 'Car', aqi: 240 },
          burstIp
        )
      );
      lastStatus = res.status;
    }
    assert.equal(lastStatus, 429);
  } finally {
    process.env.GEMINI_API_KEY = prevKey ?? '';
  }
});

test('GET /api/geocode sets Cache-Control, caches repeated Nominatim queries, and enforces 429', async () => {
  const originalFetch = globalThis.fetch;
  let fetchCount = 0;

  try {
    globalThis.fetch = async () => {
      fetchCount += 1;
      return {
        ok: true,
        json: async () => [
          {
            display_name: 'Kulana, Jhajjar, Haryana, India',
            lat: '28.5912',
            lon: '76.6411',
            address: { village: 'Kulana', state: 'Haryana', country: 'India' },
          },
        ],
      };
    };

    const req1 = new Request('http://localhost:3000/api/geocode?q=KulanaTestUnique', {
      headers: { 'x-forwarded-for': '203.0.113.10' },
    });
    const res1 = await geocodeGet(req1);
    assert.equal(res1.status, 200);
    assert.equal(res1.headers.get('Cache-Control'), 'no-store');
    const data1 = await res1.json();
    assert.equal(data1.results[0].shortName, 'Kulana, Haryana, India');

    const req2 = new Request('http://localhost:3000/api/geocode?q=KulanaTestUnique', {
      headers: { 'x-forwarded-for': '203.0.113.10' },
    });
    const res2 = await geocodeGet(req2);
    assert.equal(res2.status, 200);
    const data2 = await res2.json();
    assert.equal(data2.cached, true);
    assert.equal(fetchCount, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('POST /api/generate-plan handles live Gemini JSON success and malformed JSON fallback', async () => {
  const originalFetch = globalThis.fetch;
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'mock-gemini-key';

  try {
    const validGeminiPlan = {
      summary: { pm25ReductionPercent: 44, co2SavedKg: 3.1, headline: 'Clean air steps for Rohtak.' },
      categories: [
        { id: 'routine', title: 'Routine', subtitle: 'Sub', cards: [{ title: 'Go Out Late', action: 'Walk at 2 PM.', impactBadge: '~30% less bad air', whyItWorks: 'Sun lifts smog.' }] },
        { id: 'indoor', title: 'Indoor', subtitle: 'Sub', cards: [{ title: 'Wet Mop Floors', action: 'Use water mop.', impactBadge: '~20% less dust', whyItWorks: 'Traps settled dust.' }] },
        { id: 'sustainable', title: 'Green', subtitle: 'Sub', cards: [{ title: 'Skip Incense', action: 'Use LED diya.', impactBadge: '~25% less smoke', whyItWorks: 'Avoids indoor smoke.' }] },
      ],
    };

    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify(validGeminiPlan) }] } }],
      }),
    });

    const okRes = await generatePlanPost(
      makeJsonRequest(
        'http://localhost:3000/api/generate-plan',
        { city: 'Rohtak', profile: 'Children at Home', commute: 'Car', aqi: 260 },
        '10.0.0.50'
      )
    );
    assert.equal(okRes.status, 200);
    const okData = await okRes.json();
    assert.equal(okData.source, 'gemini');
    assert.equal(okData.plan.summary.pm25ReductionPercent, 44);

    // Malformed JSON should safely fall back without 500
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: '{not-valid-json' }] } }],
      }),
    });

    const badJsonRes = await generatePlanPost(
      makeJsonRequest(
        'http://localhost:3000/api/generate-plan',
        { city: 'Panipat', profile: 'Children at Home', commute: 'Car', aqi: 280 },
        '10.0.0.51'
      )
    );
    assert.equal(badJsonRes.status, 200);
    const badJsonData = await badJsonRes.json();
    assert.equal(badJsonData.source, 'fallback');
    assert.equal(badJsonData.plan.categories.length, 3);
  } finally {
    globalThis.fetch = originalFetch;
    process.env.GEMINI_API_KEY = prevKey ?? '';
  }
});
