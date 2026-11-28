import test from 'node:test';
import assert from 'node:assert/strict';
import { POST as generatePlanPost } from '../app/api/generate-plan/route.js';
import { POST as chatPost } from '../app/api/chat/route.js';
import { GET as geocodeGet } from '../app/api/geocode/route.js';

function makeJsonRequest(url, body, ip = '10.0.0.1') {
  return new Request(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': ip,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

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
  const burstIp = `192.0.2.${Math.floor(Math.random() * 200) + 1}`;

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
