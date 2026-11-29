import { NextResponse } from 'next/server.js';
import { buildMockChatReply } from '../../../lib/fallback.js';
import { callGeminiWithFallback } from '../../../lib/gemini.js';
import { buildChatSystemInstruction } from '../../../lib/prompts.js';
import {
  checkRateLimit,
  getClientIp,
  parseHouseholdContext,
  readJsonBody,
  sanitizeText,
  validateJsonRequest,
} from '../../../lib/security.js';
import { logWarn } from '../../../lib/logger.js';

function parseChatInput(body) {
  const message = sanitizeText(body.message, 500);
  const context = parseHouseholdContext(body.context);
  const history = Array.isArray(body.history)
    ? body.history
        .slice(-6)
        .filter((item) => item && typeof item === 'object' && !Array.isArray(item))
        .map((item) => ({
          role: item.role === 'assistant' ? 'assistant' : 'user',
          content: sanitizeText(item.content, 600),
        }))
        .filter((item) => item.content.length > 0)
    : [];
  return { message, context, history };
}

/** POST /api/chat: answer follow-up air-quality questions using bounded context. */
export async function POST(request) {
  const validation = validateJsonRequest(request);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: validation.status });
  }
  const { allowed } = checkRateLimit(`chat:${getClientIp(request)}`, { limit: 30, windowMs: 60_000 });
  if (!allowed) {
    return NextResponse.json(
      { error: 'Too many chat requests. Please wait a moment and try again.' },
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

  const { message, context, history } = parseChatInput(body);
  if (!message) return NextResponse.json({ error: 'Message is required.' }, { status: 400 });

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
  } catch (err) {
    logWarn('POST /api/chat', 'Falling back to offline reply', err?.message || err);
    return NextResponse.json({
      reply: buildMockChatReply({ message, context }),
      source: 'fallback',
      fallbackReason: 'Live AI chat unavailable; using smart backup reply.',
    });
  }
}
