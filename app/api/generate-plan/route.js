import { NextResponse } from 'next/server.js';
import { buildMockPlan } from '../../../lib/fallback.js';
import { callGeminiWithFallback, validatePlanStructure } from '../../../lib/gemini.js';
import { logWarn } from '../../../lib/logger.js';
import { buildPlanPrompt } from '../../../lib/prompts.js';
import {
  parseHouseholdContext,
  parseProtectedJsonPost,
  TTLCache,
} from '../../../lib/security.js';

const planCache = new TTLCache(100);
const PLAN_CACHE_TTL_MS = 5 * 60 * 1000;

/** POST /api/generate-plan: return a personalized plan or a safe offline fallback. */
export async function POST(request) {
  const guard = await parseProtectedJsonPost(request, { ratePrefix: 'plan' });
  if (!guard.ok) {
    const headers = guard.retryAfterSeconds
      ? { 'Retry-After': String(guard.retryAfterSeconds) }
      : undefined;
    return NextResponse.json({ error: guard.error }, { status: guard.status, headers });
  }

  const input = parseHouseholdContext(guard.body);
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
        logWarn('POST /api/generate-plan', 'Falling back to offline plan', err);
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
