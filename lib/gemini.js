export const GEMINI_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
];

const OUTBOUND_TIMEOUT_MS = 6000;
const MAX_PLAN_CATEGORIES = 3;
const MAX_CARDS_PER_CATEGORY = 6;

/** Validate model output shape and bound every user-visible field and metric. */
export function validatePlanStructure(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Plan response is not an object.');
  }

  const { summary, categories } = parsed;
  const reduction = Number(summary?.pm25ReductionPercent);
  const co2Saved = Number(summary?.co2SavedKg);
  if (
    !summary ||
    !Number.isFinite(reduction) || reduction < 0 || reduction > 100 ||
    !Number.isFinite(co2Saved) || co2Saved < 0 || co2Saved > 1000 ||
    typeof summary.headline !== 'string' || !summary.headline.trim() || summary.headline.length > 300
  ) {
    throw new Error('Plan summary is incomplete or outside allowed bounds.');
  }
  if (!Array.isArray(categories) || categories.length !== MAX_PLAN_CATEGORIES) {
    throw new Error('Plan must include exactly 3 categories.');
  }

  const ids = new Set();
  for (const category of categories) {
    if (
      !category ||
      typeof category.id !== 'string' ||
      !['routine', 'indoor', 'sustainable'].includes(category.id) ||
      ids.has(category.id) ||
      typeof category.title !== 'string' || !category.title.trim() || category.title.length > 100 ||
      typeof category.subtitle !== 'string' || category.subtitle.length > 200 ||
      !Array.isArray(category.cards) ||
      category.cards.length === 0 || category.cards.length > MAX_CARDS_PER_CATEGORY
    ) {
      throw new Error('Plan category is invalid or outside allowed bounds.');
    }
    ids.add(category.id);

    for (const card of category.cards) {
      const fields = [
        ['title', 120],
        ['action', 800],
        ['impactBadge', 120],
        ['whyItWorks', 400],
      ];
      for (const [field, maxLength] of fields) {
        if (typeof card?.[field] !== 'string' || !card[field].trim() || card[field].length > maxLength) {
          throw new Error('Plan card is missing required fields or exceeds allowed bounds.');
        }
      }
    }
  }

  return {
    ...parsed,
    summary: { ...summary, pm25ReductionPercent: reduction, co2SavedKg: co2Saved },
  };
}

/** Call Gemini with an API key in a header and a bounded outbound timeout. */
export async function callGeminiWithFallback({ apiKey, body }) {
  let lastError = null;
  for (const model of GEMINI_MODELS) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(OUTBOUND_TIMEOUT_MS),
      });
      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody?.error?.message || `${model} returned ${response.status}`);
      }
      const data = await response.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (!text) throw new Error(`Empty response from ${model}`);
      return { text, model };
    } catch (err) {
      console.warn(`[Gemini] Model ${model} failed:`, err?.message || 'Unknown error');
      lastError = err;
    }
  }
  throw lastError || new Error('All Gemini models failed.');
}
