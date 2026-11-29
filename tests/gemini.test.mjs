import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GEMINI_MODELS,
  callGeminiWithFallback,
  validatePlanStructure,
} from '../lib/gemini.js';

test('GEMINI_MODELS uses supported models in priority order', () => {
  assert.deepEqual(GEMINI_MODELS, [
    'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite',
  ]);
});

test('callGeminiWithFallback sends API key in header and retries on 503', async () => {
  const originalFetch = globalThis.fetch;
  const calledModels = [];
  try {
    globalThis.fetch = async (url, options) => {
      const urlStr = String(url);
      assert.equal(urlStr.includes('key='), false);
      assert.equal(options.headers['x-goog-api-key'], 'test-key');
      assert.ok(options.signal);
      const model = urlStr.match(/models\/([^:]+):generateContent/)?.[1] || 'unknown';
      calledModels.push(model);
      if (model === 'gemini-3.8-flash') {
        return { ok: false, status: 503, json: async () => ({ error: { message: 'High demand' } }) };
      }
      return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Stay indoors today.' }] } }] }) };
    };
    const result = await callGeminiWithFallback({ apiKey: 'test-key', body: { contents: [] } });
    assert.equal(result.model, 'gemini-3.6-flash');
    assert.equal(result.text, 'Stay indoors today.');
    assert.deepEqual(calledModels, ['gemini-3.8-flash', 'gemini-3.6-flash']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('callGeminiWithFallback throws when all models fail', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => ({ error: { message: 'Unavailable' } }) });
    await assert.rejects(() => callGeminiWithFallback({ apiKey: 'test-key', body: {} }), /Unavailable/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('validatePlanStructure accepts valid plans and rejects invalid or unbounded model output', () => {
  const validPlan = {
    summary: { pm25ReductionPercent: 40, co2SavedKg: 2.5, headline: 'Great job today!' },
    categories: [
      { id: 'routine', title: 'Routine', subtitle: 'Daily steps', cards: [{ title: 'T1', action: 'A1', impactBadge: 'I1', whyItWorks: 'W1' }] },
      { id: 'indoor', title: 'Indoor', subtitle: 'At home', cards: [{ title: 'T2', action: 'A2', impactBadge: 'I2', whyItWorks: 'W2' }] },
      { id: 'sustainable', title: 'Green', subtitle: 'For all', cards: [{ title: 'T3', action: 'A3', impactBadge: 'I3', whyItWorks: 'W3' }] },
    ],
  };
  const normalized = validatePlanStructure(validPlan);
  assert.equal(normalized.summary.pm25ReductionPercent, 40);
  const invalidMetric = structuredClone(validPlan);
  invalidMetric.summary.pm25ReductionPercent = 140;
  assert.throws(() => validatePlanStructure(invalidMetric), /bounds/i);
  const oversizedCard = structuredClone(validPlan);
  oversizedCard.categories[0].cards[0].action = 'x'.repeat(801);
  assert.throws(() => validatePlanStructure(oversizedCard), /bounds/i);
  const duplicateCategory = structuredClone(validPlan);
  duplicateCategory.categories[1].id = 'routine';
  assert.throws(() => validatePlanStructure(duplicateCategory), /category/i);
  assert.throws(() => validatePlanStructure(null), /not an object/i);
  assert.throws(() => validatePlanStructure([]), /not an object/i);
  assert.throws(
    () => validatePlanStructure({ summary: validPlan.summary, categories: [] }),
    /exactly 3 categories/i
  );
});

test('callGeminiWithFallback handles empty candidate text and non-JSON error responses', async () => {
  const originalFetch = globalThis.fetch;
  try {
    let calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      if (calls === 1) {
        return { ok: false, status: 500, json: async () => { throw new Error('not json'); } };
      }
      return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '   ' }] } }] }) };
    };
    await assert.rejects(
      () => callGeminiWithFallback({ apiKey: 'test-key', body: {} }),
      /Empty response from/i
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
