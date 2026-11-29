import test from 'node:test';
import assert from 'node:assert/strict';
import { POST as chatPost } from '../app/api/chat/route.js';
import { GET as geocodeGet } from '../app/api/geocode/route.js';

process.env.TRUST_PROXY = 'true';

const originalFetch = globalThis.fetch;
const originalGeminiKey = process.env.GEMINI_API_KEY;
const originalGoogleKey = process.env.GOOGLE_MAPS_API_KEY;

function chatRequest(body, { ip, contentType = 'application/json' } = {}) {
  return new Request('http://localhost/api/chat', {
    method: 'POST',
    headers: { 'content-type': contentType, 'x-real-ip': ip },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function geocodeRequest(query, ip) {
  return new Request(`http://localhost/api/geocode${query}`, {
    headers: { 'x-real-ip': ip },
  });
}

test.afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = originalGeminiKey;
  if (originalGoogleKey === undefined) delete process.env.GOOGLE_MAPS_API_KEY;
  else process.env.GOOGLE_MAPS_API_KEY = originalGoogleKey;
});

test('POST /api/chat rejects non-JSON content types with 415', async () => {
  const res = await chatPost(chatRequest('hello', { ip: '10.9.0.1', contentType: 'text/plain' }));
  assert.equal(res.status, 415);
  assert.match((await res.json()).error, /application\/json/);
});

test('POST /api/chat rejects bodies that are not JSON objects', async () => {
  const arrayRes = await chatPost(chatRequest([1, 2, 3], { ip: '10.9.0.2' }));
  assert.equal(arrayRes.status, 400);
  assert.equal((await arrayRes.json()).error, 'Request body must be a JSON object.');

  const nullRes = await chatPost(chatRequest('null', { ip: '10.9.0.2' }));
  assert.equal(nullRes.status, 400);
});

test('POST /api/chat requires a non-empty message', async () => {
  const res = await chatPost(chatRequest({ message: '   ' }, { ip: '10.9.0.3' }));
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error, 'Message is required.');
});

test('POST /api/chat uses the offline reply when no Gemini key is configured', async () => {
  delete process.env.GEMINI_API_KEY;
  const res = await chatPost(
    chatRequest({ message: 'Is it safe to walk?', context: { city: 'Jhajjar', aqi: 200 } }, { ip: '10.9.0.4' })
  );
  const data = await res.json();
  assert.equal(res.status, 200);
  assert.equal(data.source, 'fallback');
  assert.equal(data.fallbackReason, 'GEMINI_API_KEY is not set in .env.local');
  assert.equal(typeof data.reply, 'string');
});

test('POST /api/chat maps history roles, keeps the last six turns, and returns Gemini replies', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  let sentBody = null;
  globalThis.fetch = async (url, init) => {
    sentBody = JSON.parse(init.body);
    return new Response(
      JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Keep windows shut today.' }] } }] }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  };

  const history = Array.from({ length: 8 }, (_, i) => ({
    role: i % 2 === 0 ? 'user' : 'assistant',
    content: `turn ${i}`,
  }));
  history.push({ role: 'user', content: '' }, 'not-an-object');

  const res = await chatPost(chatRequest({ message: 'What now?', history }, { ip: '10.9.0.5' }));
  const data = await res.json();

  assert.equal(res.status, 200);
  assert.equal(data.source, 'gemini');
  assert.equal(data.reply, 'Keep windows shut today.');
  assert.equal(data.model, 'gemini-3.8-flash');

  // The last six history entries are kept; the empty and non-object ones are dropped, leaving four valid turns plus the new message.
  assert.equal(sentBody.contents.length, 5);
  assert.equal(sentBody.contents[0].parts[0].text, 'turn 4');
  assert.equal(sentBody.contents[1].role, 'model');
  assert.equal(sentBody.contents.at(-1).parts[0].text, 'What now?');
  assert.ok(sentBody.systemInstruction);
});

test('POST /api/chat falls back to the offline reply when every Gemini model fails', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  globalThis.fetch = async () => {
    throw new Error('network down');
  };
  const res = await chatPost(chatRequest({ message: 'Help?' }, { ip: '10.9.0.6' }));
  const data = await res.json();
  assert.equal(res.status, 200);
  assert.equal(data.source, 'fallback');
  assert.equal(data.fallbackReason, 'Live AI chat unavailable; using smart backup reply.');
});

test('POST /api/chat enforces its rate limit after 30 requests per minute', async () => {
  delete process.env.GEMINI_API_KEY;
  const ip = '10.9.0.7';
  for (let i = 0; i < 30; i += 1) {
    const ok = await chatPost(chatRequest({ message: `hi ${i}` }, { ip }));
    assert.equal(ok.status, 200);
  }
  const limited = await chatPost(chatRequest({ message: 'one more' }, { ip }));
  assert.equal(limited.status, 429);
  assert.match((await limited.json()).error, /Too many chat requests/);
});

test('GET /api/geocode rejects out-of-range coordinates', async () => {
  const res = await geocodeGet(geocodeRequest('?lat=95&lon=10', '10.8.0.1'));
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error, 'Invalid lat/lon coordinates.');

  const nonNumeric = await geocodeGet(geocodeRequest('?lat=abc&lon=10', '10.8.0.1'));
  assert.equal(nonNumeric.status, 400);
});

test('GET /api/geocode returns cached reverse results with the cached flag', async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response(
      JSON.stringify({ display_name: 'Test Road, Haryana, India', address: { village: 'Test', state: 'Haryana', country: 'India' } }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  };

  const first = await geocodeGet(geocodeRequest('?lat=28.123&lon=76.456', '10.8.0.2'));
  const firstData = await first.json();
  assert.equal(firstData.cached, undefined);

  const second = await geocodeGet(geocodeRequest('?lat=28.123&lon=76.456', '10.8.0.2'));
  const secondData = await second.json();
  assert.equal(secondData.cached, true);
  assert.equal(calls, 1, 'second lookup is served from cache');
  assert.equal(second.headers.get('Cache-Control'), 'no-store');
});

test('GET /api/geocode returns 502 when the reverse lookup fails', async () => {
  globalThis.fetch = async () => new Response('', { status: 500 });
  const res = await geocodeGet(geocodeRequest('?lat=10.5&lon=20.5', '10.8.0.3'));
  assert.equal(res.status, 502);
  assert.equal((await res.json()).error, 'Location lookup failed.');
});

test('GET /api/geocode returns empty results for short queries without calling upstream', async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response('[]', { status: 200 });
  };
  const res = await geocodeGet(geocodeRequest('?q=a', '10.8.0.4'));
  const data = await res.json();
  assert.deepEqual(data.results, []);
  assert.equal(data.provider, 'nominatim');
  assert.equal(calls, 0);
});

test('GET /api/geocode caches forward searches and returns 502 when they fail', async () => {
  globalThis.fetch = async () =>
    new Response(JSON.stringify([{ display_name: 'Kulana, Haryana', lat: '28.5', lon: '76.5', address: {} }]), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  const first = await (await geocodeGet(geocodeRequest('?q=Kulana%20Village', '10.8.0.5'))).json();
  assert.equal(first.results[0].label, 'Kulana, Haryana');

  const cached = await (await geocodeGet(geocodeRequest('?q=kulana%20village', '10.8.0.5'))).json();
  assert.equal(cached.cached, true);

  globalThis.fetch = async () => {
    throw new Error('upstream down');
  };
  const failed = await geocodeGet(geocodeRequest('?q=Unknown%20Place', '10.8.0.5'));
  assert.equal(failed.status, 502);
  assert.deepEqual((await failed.json()).results, []);
});

test('GET /api/geocode enforces its rate limit after 60 requests per minute', async () => {
  globalThis.fetch = async () => new Response('[]', { status: 200 });
  const ip = '10.8.0.6';
  for (let i = 0; i < 60; i += 1) {
    const ok = await geocodeGet(geocodeRequest(`?q=x${i}`, ip));
    assert.equal(ok.status, 200);
  }
  const limited = await geocodeGet(geocodeRequest('?q=blocked', ip));
  assert.equal(limited.status, 429);
});
