import { OUTBOUND_API_TIMEOUT_MS } from './constants.js';

export const GEMINI_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
];

const MAX_PLAN_CATEGORIES = 3;
const MAX_CARDS_PER_CATEGORY = 6;
const ALLOWED_CATEGORY_IDS = new Set(['routine', 'indoor', 'sustainable']);
const CARD_STRING_RULES = [
  ['title', 120],
  ['action', 800],
  ['impactBadge', 120],
  ['whyItWorks', 400],
];

function isBoundedString(value, maxLength, { allowEmpty = false } = {}) {
  if (typeof value !== 'string' || value.length > maxLength) return false;
  return allowEmpty || value.trim().length > 0;
}

function isFiniteInRange(value, min, max) {
  return Number.isFinite(value) && value >= min && value <= max;
}

function validatePlanSummary(summary) {
  const reduction = Number(summary?.pm25ReductionPercent);
  const co2Saved = Number(summary?.co2SavedKg);
  const valid =
    Boolean(summary) &&
    isFiniteInRange(reduction, 0, 100) &&
    isFiniteInRange(co2Saved, 0, 1000) &&
    isBoundedString(summary.headline, 300);

  if (!valid) {
    throw new Error('Plan summary is incomplete or outside allowed bounds.');
  }
  return { ...summary, pm25ReductionPercent: reduction, co2SavedKg: co2Saved };
}

function validatePlanCard(card) {
  for (const [field, maxLength] of CARD_STRING_RULES) {
    if (!isBoundedString(card?.[field], maxLength)) {
      throw new Error('Plan card is missing required fields or exceeds allowed bounds.');
    }
  }
}

function validatePlanCategory(category, seenIds) {
  const validHeader =
    Boolean(category) &&
    typeof category.id === 'string' &&
    ALLOWED_CATEGORY_IDS.has(category.id) &&
    !seenIds.has(category.id) &&
    isBoundedString(category.title, 100) &&
    isBoundedString(category.subtitle, 200, { allowEmpty: true });

  const validCards =
    Array.isArray(category?.cards) &&
    category.cards.length > 0 &&
    category.cards.length <= MAX_CARDS_PER_CATEGORY;

  if (!validHeader || !validCards) {
    throw new Error('Plan category is invalid or outside allowed bounds.');
  }

  seenIds.add(category.id);
  category.cards.forEach(validatePlanCard);
}

/** Validate model output shape and bound every user-visible field and metric. */
export function validatePlanStructure(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Plan response is not an object.');
  }

  const normalizedSummary = validatePlanSummary(parsed.summary);
  if (!Array.isArray(parsed.categories) || parsed.categories.length !== MAX_PLAN_CATEGORIES) {
    throw new Error('Plan must include exactly 3 categories.');
  }

  const seenIds = new Set();
  for (const category of parsed.categories) {
    validatePlanCategory(category, seenIds);
  }

  return { ...parsed, summary: normalizedSummary };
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
        signal: AbortSignal.timeout(OUTBOUND_API_TIMEOUT_MS),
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
