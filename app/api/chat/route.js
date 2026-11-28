import { NextResponse } from 'next/server.js';
import { buildMockChatReply } from '../../../lib/fallback.js';
import { callGeminiWithFallback } from '../../../lib/gemini.js';
import { checkRateLimit, getClientIp, sanitizeText } from '../../../lib/security.js';

export async function POST(request) {
  const ip = getClientIp(request);
  const { allowed } = checkRateLimit(`chat:${ip}`, { limit: 30, windowMs: 60_000 });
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

  const message = sanitizeText(body.message, 500);
  if (!message) {
    return NextResponse.json({ error: 'Message is required.' }, { status: 400 });
  }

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

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();

  if (!apiKey) {
    return NextResponse.json({
      reply: buildMockChatReply({ message, context }),
      source: 'fallback',
      fallbackReason: 'GEMINI_API_KEY is not set in .env.local',
    });
  }

  const systemInstruction = `You are "Ask the Air Assistant", a friendly air-quality helper writing in simple 5th-grade everyday English for families and school kids.
Current Household Context:
- Place: ${context.city}
- Who lives here: ${context.profile}
- How they travel: ${context.commute}
- Current AQI: ${context.aqi} (${context.aqiLabel})

Language & Location Rules:
- Use simple, everyday 5th-grade English ONLY. Keep answers to 2–4 short, plain sentences.
- NEVER use technical or scientific words (like "thermal inversion", "particulate dispersion", "exertion", "recirculation", "hydrocarbons", or "respiratory"). Say "car smoke", "harmful smoke", "dust", "inside-air button", etc.
- If the user mentions a specific village, town, or city (like "Jhajjar, Kulana, Haryana"), give practical advice for that exact place (local crop smoke, dusty roads, highway traffic, winter fog, or local buses) instead of a generic city answer.`;

  const contents = [
    ...history.map((item) => ({
      role: item.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: item.content }],
    })),
    {
      role: 'user',
      parts: [{ text: message }],
    },
  ];

  try {
    const { text, model } = await callGeminiWithFallback({
      apiKey,
      body: {
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents,
        generationConfig: {
          temperature: 0.5,
          maxOutputTokens: 1024,
        },
      },
    });

    return NextResponse.json({
      reply: text,
      source: 'gemini',
      model,
      fallbackReason: null,
    });
  } catch {
    return NextResponse.json({
      reply: buildMockChatReply({ message, context }),
      source: 'fallback',
      fallbackReason: 'Live AI chat unavailable; using smart backup reply.',
    });
  }
}
