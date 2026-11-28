import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GEMINI_MODELS,
  callGeminiWithFallback,
  validatePlanStructure,
} from '../lib/gemini.js';

test('GEMINI_MODELS uses current free-tier models in exact priority order (no 2.0/2.5)', () => {
  assert.deepEqual(GEMINI_MODELS, [
    'gemini-3.8-flash',
    'gemini-3.6-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
  ]);
});

test('callGeminiWithFallback sends x-goog-api-key header (not query string) and retries on 503', async () => {
  const originalFetch = globalThis.fetch;
  const calledModels = [];

  try {
    globalThis.fetch = async (url, options) => {
      const urlStr = String(url);
      assert.equal(urlStr.includes('key='), false, 'API key must not be in URL query string');
      assert.equal(options.headers['x-goog-api-key'], 'test-key');
      assert.ok(options.signal, 'Fetch must include an AbortSignal timeout');

      const match = urlStr.match(/models\/([^:]+):generateContent/);
      const model = match ? match[1] : 'unknown';
      calledModels.push(model);

      if (model === 'gemini-3.8-flash') {
        return {
          ok: false,
          status: 503,
          json: async () => ({ error: { message: 'High demand' } }),
        };
      }

      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: 'Stay indoors today.' }] } }],
        }),
      };
    };

    const result = await callGeminiWithFallback({
      apiKey: 'test-key',
      body: { contents: [{ parts: [{ text: 'hi' }] }] },
    });

    assert.equal(result.model, 'gemini-3.6-flash');
    assert.equal(result.text, 'Stay indoors today.');
    assert.deepEqual(calledModels, ['gemini-3.8-flash', 'gemini-3.6-flash']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('callGeminiWithFallback throws when all 4 models fail', async () => {
  const originalFetch = globalThis.fetch;

  try {
    globalThis.fetch = async () => ({
      ok: false,
      status: 503,
      json: async () => ({ error: { message: 'Unavailable' } }),
    });

    await assert.rejects(
      () => callGeminiWithFallback({ apiKey: 'test-key', body: {} }),
      /Unavailable/
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('validatePlanStructure accepts valid plans and rejects missing card fields', () => {
  const validPlan = {
    summary: { pm25ReductionPercent: 40, co2SavedKg: 2.5, headline: 'Great job today!' },
    categories: [
      { id: 'routine', cards: [{ title: 'T1', action: 'A1', impactBadge: 'I1', whyItWorks: 'W1' }] },
      { id: 'indoor', cards: [{ title: 'T2', action: 'A2', impactBadge: 'I2', whyItWorks: 'W2' }] },
      { id: 'sustainable', cards: [{ title: 'T3', action: 'A3', impactBadge: 'I3', whyItWorks: 'W3' }] },
    ],
  };
  assert.equal(validatePlanStructure(validPlan), validPlan);

  const missingWhy = structuredClone(validPlan);
  delete missingWhy.categories[1].cards[0].whyItWorks;
  assert.throws(() => validatePlanStructure(missingWhy), /missing required fields/i);
});
