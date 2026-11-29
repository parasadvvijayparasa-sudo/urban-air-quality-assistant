import { NextResponse } from 'next/server.js';

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    service: 'urban-air-quality-assistant',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    timestamp: new Date().toISOString(),
  });
}
