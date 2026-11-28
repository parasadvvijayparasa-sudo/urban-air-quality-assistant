import { NextResponse } from 'next/server.js';
import { buildMockPlan } from '../../../lib/fallback.js';
import { callGeminiWithFallback } from '../../../lib/gemini.js';
import { checkRateLimit, getClientIp, sanitizeText, TTLCache } from '../../../lib/security.js';

const planCache = new TTLCache(100);
const PLAN_CACHE_TTL_MS = 5 * 60 * 1000;

export async function POST(request) {
  const ip = getClientIp(request);
  const { allowed } = checkRateLimit(`plan:${ip}`, { limit: 30, windowMs: 60_000 });
  if (!allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait a moment and try again.' },
      { status: 429 }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Request body must be a JSON object.' }, { status: 400 });
  }

  const city = sanitizeText(body.city, 120) || 'Sonipat, Delhi NCR';
  const profile = sanitizeText(body.profile, 60) || 'Children at Home';
  const commute = sanitizeText(body.commute, 60) || 'Car';
  const rawAqi = Number(body.aqi);
  const aqi = Number.isFinite(rawAqi) ? Math.min(999, Math.max(0, Math.round(rawAqi))) : 312;
  const aqiLabel = sanitizeText(body.aqiLabel, 40) || 'Very Poor Air';

  const cacheKey = `${city.toLowerCase()}|${profile.toLowerCase()}|${commute.toLowerCase()}|${aqi}`;
  const cached = planCache.get(cacheKey);
  if (cached) {
    return NextResponse.json({ ...cached, cached: true });
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();

  if (!apiKey) {
    const result = {
      plan: buildMockPlan({ city, profile, commute, aqi, aqiLabel }),
      source: 'fallback',
      fallbackReason: 'GEMINI_API_KEY is not set in .env.local',
    };
    planCache.set(cacheKey, result, PLAN_CACHE_TTL_MS);
    return NextResponse.json(result);
  }

  const prompt = `You are a friendly, helpful air-quality assistant writing for everyday families and school kids.

User Context:
- City/Village/Area: ${city}
- Who lives here: ${profile}
- How they travel: ${commute}
- Current AQI: ${aqi} (${aqiLabel})

Write a practical daily air-protection plan in strict JSON matching this exact schema:
{
  "summary": {
    "pm25ReductionPercent": <number between 25 and 65>,
    "co2SavedKg": <number between 0.8 and 6.5 with 1 decimal>,
    "headline": "<1 short, encouraging sentence in plain 5th-grade English>"
  },
  "categories": [
    {
      "id": "routine",
      "title": "Low-Emission Daily Routine",
      "subtitle": "Best times to go outside and travel",
      "cards": [
        {
          "title": "<3 to 5 simple everyday words, e.g. 'Go Out 1 PM–4 PM' or 'Finish Car Trips Together'>",
          "action": "<1–2 short, plain sentences tailored to ${city}, ${profile}, ${commute}, and AQI ${aqi}>",
          "impactBadge": "<simple quantified badge like '~35% less bad air' or '~2.4 kg CO2 saved'>",
          "whyItWorks": "<1 short, plain sentence explaining why it helps, as if talking to a 10-year-old>",
          "icon": "<one of: clock, train, mask, wind, droplets, fan, leaf, zap, sun>"
        }
      ]
    },
    {
      "id": "indoor",
      "title": "Indoor Air Quality Hacks",
      "subtitle": "Easy ways to keep home air clean",
      "cards": [ /* 3 cards with same shape */ ]
    },
    {
      "id": "sustainable",
      "title": "Sustainable Alternatives",
      "subtitle": "Simple green swaps for ${city}",
      "cards": [ /* 3 cards with same shape */ ]
    }
  ]
}

STRICT LANGUAGE RULES:
- Use simple, everyday 5th-grade English everywhere.
- Every card title MUST be 3–5 simple words (e.g., "Walk to Nearby Shops", "Don't Burn Dry Leaves", "Finish Car Trips Together").
- NEVER use tricky, technical, or scientific words such as: "hydrocarbons", "catalytic converters", "aerobic decomposition", "disproportionately", "particulate dispersion", "thermal inversion", "exertion", "recirculation", "alveoli", "electrostatic", "ultrafine", "mitigate", "ambient", or "respiratory".
- Instead, use plain everyday words like: "car smoke", "harmful smoke", "tiny dust", "bad air", "warm sun", "inside-air button", and "rotting leaves into soil".
- Exactly 3 categories (routine, indoor, sustainable) and exactly 3 cards per category.`;

  try {
    const { text, model } = await callGeminiWithFallback({
      apiKey,
      body: {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.4,
          responseMimeType: 'application/json',
        },
      },
    });

    const parsed = JSON.parse(text);
    if (!parsed?.summary || !Array.isArray(parsed?.categories) || parsed.categories.length !== 3) {
      throw new Error('Unexpected Gemini JSON structure.');
    }

    const result = {
      plan: parsed,
      source: 'gemini',
      model,
      fallbackReason: null,
    };
    planCache.set(cacheKey, result, PLAN_CACHE_TTL_MS);
    return NextResponse.json(result);
  } catch {
    const fallbackResult = {
      plan: buildMockPlan({ city, profile, commute, aqi, aqiLabel }),
      source: 'fallback',
      fallbackReason: 'Live AI service unavailable; using smart backup plan.',
    };
    planCache.set(cacheKey, fallbackResult, 60_000);
    return NextResponse.json(fallbackResult);
  }
}
