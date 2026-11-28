import test from 'node:test';
import assert from 'node:assert/strict';
import { GEMINI_MODELS, callGeminiWithFallback } from '../lib/gemini.js';

test('GEMINI_MODELS uses current free-tier models in exact priority order (no 2.0/2.5)', () => {
  assert.deepEqual(GEMINI_MODELS, [
    'gemini-3.8-flash',
    'gemini-3.6-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
  ]);
});

test('callGeminiWithFallback retries next model on 503 and returns first succeeding model', async () => {
  const originalFetch = globalThis.fetch;
  const calledModels = [];

  try {
    globalThis.fetch = async (url) => {
      const match = String(url).match(/models\/([^:]+):generateContent/);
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
