import { NextResponse } from 'next/server.js';
import { buildMockPlan } from '../../../lib/fallback.js';
import { callGeminiWithFallback, validatePlanStructure } from '../../../lib/gemini.js';
import { buildPlanPrompt } from '../../../lib/prompts.js';
import {
  checkRateLimit,
  getClientIp,
  parseHouseholdContext,
  readJsonBody,
  TTLCache,
  validateJsonRequest,
} from '../../../lib/security.js';
import { logWarn } from '../../../lib/logger.js';

const planCache = new TTLCache(100);
const PLAN_CACHE_TTL_MS = 5 * 60 * 1000;
/** POST /api/generate-plan: return a personalized plan or a safe offline fallback. */
export async function POST(request) {
  const validation = validateJsonRequest(request);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: validation.status });
  }
  const { allowed } = checkRateLimit(`plan:${getClientIp(request)}`, { limit: 30, windowMs: 60_000 });
  if (!allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait a moment and try again.' },
      { status: 429 }
    );
  }

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) {
    return NextResponse.json({ error: parsedBody.error }, { status: parsedBody.status });
  }
  const body = parsedBody.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Request body must be a JSON object.' }, { status: 400 });
  }

  const input = parseHouseholdContext(body);
  const cacheKey = `${input.city.toLowerCase()}|${input.profile}|${input.commute}|${input.aqi}`;
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const { value: result, cached } = await planCache.getOrCreate(
    cacheKey,
    async () => {
      if (!apiKey) {
        return {
          plan: buildMockPlan(input),
          source: 'fallback',
          fallbackReason: 'GEMINI_API_KEY is not set in .env.local',
        };
      }

      try {
        const { text, model } = await callGeminiWithFallback({
          apiKey,
          body: {
            contents: [{ parts: [{ text: buildPlanPrompt(input) }] }],
            generationConfig: { temperature: 0.4, responseMimeType: 'application/json' },
          },
        });
        const plan = validatePlanStructure(JSON.parse(text));
        return { plan, source: 'gemini', model, fallbackReason: null };
      } catch (err) {
        logWarn('POST /api/generate-plan', 'Falling back to offline plan', err?.message || err);
        return {
          plan: buildMockPlan(input),
          source: 'fallback',
          fallbackReason: 'Live AI service unavailable; using smart backup plan.',
        };
      }
    },
    PLAN_CACHE_TTL_MS
  );

  return NextResponse.json(cached ? { ...result, cached: true } : result);
}
