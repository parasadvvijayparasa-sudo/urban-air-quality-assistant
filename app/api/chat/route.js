import { NextResponse } from 'next/server.js';
import { buildMockChatReply } from '../../../lib/fallback.js';
import { callGeminiWithFallback } from '../../../lib/gemini.js';
import { buildChatSystemInstruction } from '../../../lib/prompts.js';
import { checkRateLimit, getClientIp, sanitizeText } from '../../../lib/security.js';

function parseChatInput(body) {
  const message = sanitizeText(body.message, 500);
  const rawContext = body.context && typeof body.context === 'object' ? body.context : {};
  const rawAqi = Number(rawContext.aqi);

  const context = {
    city: sanitizeText(rawContext.city, 120) || 'Sonipat, Delhi NCR',
    profile: sanitizeText(rawContext.profile, 60) || 'Children at Home',
    commute: sanitizeText(rawContext.commute, 60) || 'Car',
    aqi: Number.isFinite(rawAqi) ? Math.min(999, Math.max(0, Math.round(rawAqi))) : 312,
    aqiLabel: sanitizeText(rawContext.aqiLabel, 40) || 'Very Poor Air',
  };

  const history = Array.isArray(body.history)
    ? body.history
        .slice(-6)
        .filter((item) => item && typeof item === 'object')
        .map((item) => ({
          role: item.role === 'assistant' ? 'assistant' : 'user',
          content: sanitizeText(item.content, 600),
        }))
        .filter((item) => item.content.length > 0)
    : [];

  return { message, context, history };
}

/**
 * POST /api/chat
 * Answers follow-up air-quality questions using household & location context.
 */
export async function POST(request) {
  const { allowed } = checkRateLimit(`chat:${getClientIp(request)}`, { limit: 30, windowMs: 60_000 });
  if (!allowed) {
    return NextResponse.json(
      { error: 'Too many chat requests. Please wait a moment and try again.' },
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

  const { message, context, history } = parseChatInput(body);
  if (!message) {
    return NextResponse.json({ error: 'Message is required.' }, { status: 400 });
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return NextResponse.json({
      reply: buildMockChatReply({ message, context }),
      source: 'fallback',
      fallbackReason: 'GEMINI_API_KEY is not set in .env.local',
    });
  }

  const contents = [
    ...history.map((item) => ({
      role: item.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: item.content }],
    })),
    { role: 'user', parts: [{ text: message }] },
  ];

  try {
    const { text, model } = await callGeminiWithFallback({
      apiKey,
      body: {
        systemInstruction: { parts: [{ text: buildChatSystemInstruction(context) }] },
        contents,
        generationConfig: { temperature: 0.5, maxOutputTokens: 1024 },
      },
    });

    return NextResponse.json({ reply: text, source: 'gemini', model, fallbackReason: null });
  } catch {
    return NextResponse.json({
      reply: buildMockChatReply({ message, context }),
      source: 'fallback',
      fallbackReason: 'Live AI chat unavailable; using smart backup reply.',
    });
  }
}
