import { NextResponse } from 'next/server.js';
import { buildMockPlan } from '../../../lib/fallback.js';
import { callGeminiWithFallback } from '../../../lib/gemini.js';
import { buildPlanPrompt } from '../../../lib/prompts.js';
import { checkRateLimit, getClientIp, sanitizeText, TTLCache } from '../../../lib/security.js';

const planCache = new TTLCache(100);
const PLAN_CACHE_TTL_MS = 5 * 60 * 1000;

function parsePlanInput(body) {
  const city = sanitizeText(body.city, 120) || 'Sonipat, Delhi NCR';
  const profile = sanitizeText(body.profile, 60) || 'Children at Home';
  const commute = sanitizeText(body.commute, 60) || 'Car';
  const rawAqi = Number(body.aqi);
  const aqi = Number.isFinite(rawAqi) ? Math.min(999, Math.max(0, Math.round(rawAqi))) : 312;
  const aqiLabel = sanitizeText(body.aqiLabel, 40) || 'Very Poor Air';
  return { city, profile, commute, aqi, aqiLabel };
}

/**
 * POST /api/generate-plan
 * Returns a personalized 3-part daily air action plan using Gemini or offline fallback.
 */
export async function POST(request) {
  const { allowed } = checkRateLimit(`plan:${getClientIp(request)}`, { limit: 30, windowMs: 60_000 });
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

  const input = parsePlanInput(body);
  const cacheKey = `${input.city.toLowerCase()}|${input.profile.toLowerCase()}|${input.commute.toLowerCase()}|${input.aqi}`;
  const cached = planCache.get(cacheKey);
  if (cached) {
    return NextResponse.json({ ...cached, cached: true });
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    const result = {
      plan: buildMockPlan(input),
      source: 'fallback',
      fallbackReason: 'GEMINI_API_KEY is not set in .env.local',
    };
    planCache.set(cacheKey, result, PLAN_CACHE_TTL_MS);
    return NextResponse.json(result);
  }

  try {
    const { text, model } = await callGeminiWithFallback({
      apiKey,
      body: {
        contents: [{ parts: [{ text: buildPlanPrompt(input) }] }],
        generationConfig: { temperature: 0.4, responseMimeType: 'application/json' },
      },
    });

    const parsed = JSON.parse(text);
    if (!parsed?.summary || !Array.isArray(parsed?.categories) || parsed.categories.length !== 3) {
      throw new Error('Unexpected Gemini JSON structure.');
    }

    const result = { plan: parsed, source: 'gemini', model, fallbackReason: null };
    planCache.set(cacheKey, result, PLAN_CACHE_TTL_MS);
    return NextResponse.json(result);
  } catch {
    const fallbackResult = {
      plan: buildMockPlan(input),
      source: 'fallback',
      fallbackReason: 'Live AI service unavailable; using smart backup plan.',
    };
    planCache.set(cacheKey, fallbackResult, 60_000);
    return NextResponse.json(fallbackResult);
  }
}
