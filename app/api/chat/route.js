import { NextResponse } from 'next/server';
import { buildMockChatReply } from '@/lib/fallback';
import { callGeminiWithFallback } from '@/lib/gemini';

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const message = (body?.message || '').trim();
  if (!message) {
    return NextResponse.json({ error: 'Message is required.' }, { status: 400 });
  }

  const context = body?.context || {};
  const history = Array.isArray(body?.history) ? body.history.slice(-6) : [];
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
- Place: ${context.city || 'Sonipat, Delhi NCR'}
- Who lives here: ${context.profile || 'Kids'}
- How they travel: ${context.commute || 'Petrol/Diesel Car'}
- Current AQI: ${context.aqi || 312} (${context.aqiLabel || 'Very Poor Air'})

Language & Location Rules:
- Use simple, everyday 5th-grade English ONLY. Keep answers to 2–4 short, plain sentences.
- NEVER use technical or scientific words (like "thermal inversion", "particulate dispersion", "exertion", "recirculation", "hydrocarbons", or "respiratory"). Say "car smoke", "harmful smoke", "dust", "inside-air button", etc.
- If the user mentions a specific village, town, or city (like "Jhajjar, Kulana, Haryana"), give practical advice for that exact place (local crop smoke, dusty roads, highway traffic, winter fog, or local buses) instead of a generic city answer.`;

  const contents = [
    ...history.map((item) => ({
      role: item.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(item.content || '') }],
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
  } catch (err) {
    return NextResponse.json({
      reply: buildMockChatReply({ message, context }),
      source: 'fallback',
      fallbackReason: err?.message || 'All Gemini models failed; using smart fallback.',
    });
  }
}
