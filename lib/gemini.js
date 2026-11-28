export const GEMINI_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
];

const OUTBOUND_TIMEOUT_MS = 6000;

/**
 * Validates that a parsed Gemini action plan contains summary metrics,
 * 3 categories, and complete card fields (title, action, impactBadge, whyItWorks).
 */
export function validatePlanStructure(parsed) {
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Plan response is not an object.');
  }

  const { summary, categories } = parsed;
  if (
    !summary ||
    typeof summary !== 'object' ||
    !Number.isFinite(Number(summary.pm25ReductionPercent)) ||
    !Number.isFinite(Number(summary.co2SavedKg)) ||
    typeof summary.headline !== 'string' ||
    !summary.headline.trim()
  ) {
    throw new Error('Plan summary is incomplete.');
  }

  if (!Array.isArray(categories) || categories.length !== 3) {
    throw new Error('Plan must include exactly 3 categories.');
  }

  for (const category of categories) {
    if (!category || !Array.isArray(category.cards) || category.cards.length === 0) {
      throw new Error('Each plan category must include cards.');
    }
    for (const card of category.cards) {
      const hasTitle = typeof card?.title === 'string' && card.title.trim().length > 0;
      const hasAction = typeof card?.action === 'string' && card.action.trim().length > 0;
      const hasImpact =
        typeof card?.impactBadge === 'string' && card.impactBadge.trim().length > 0;
      const hasWhy = typeof card?.whyItWorks === 'string' && card.whyItWorks.trim().length > 0;
      if (!hasTitle || !hasAction || !hasImpact || !hasWhy) {
        throw new Error('Plan card is missing required fields.');
      }
    }
  }

  return parsed;
}

/**
 * Calls Google Gemini generateContent across the ordered free-tier model list
 * using the x-goog-api-key header and a 6-second timeout.
 */
export async function callGeminiWithFallback({ apiKey, body }) {
  let lastError = null;

  for (const model of GEMINI_MODELS) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(OUTBOUND_TIMEOUT_MS),
      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody?.error?.message || `${model} returned ${response.status}`);
      }

      const data = await response.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (!text) {
        throw new Error(`Empty response from ${model}`);
      }

      return { text, model };
    } catch (err) {
      console.warn(`[Gemini] Model ${model} failed:`, err?.message || 'Unknown error');
      lastError = err;
    }
  }

  throw lastError || new Error('All Gemini models failed.');
}
