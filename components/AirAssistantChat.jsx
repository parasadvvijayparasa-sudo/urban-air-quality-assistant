'use client';

import { useRef, useState } from 'react';
import { MessageCircle, Send, Loader2, Bot, User } from 'lucide-react';
import { getAqiMeta } from '@/lib/aqi';
import { logWarn } from '@/lib/logger';

const STARTER_PROMPTS = [
  'Can my kids play outside at 4 PM?',
  'How do I make a DIY air filter?',
  'Which mask is best for my commute?',
];

export default function AirAssistantChat({ city, profile, commute, aqi }) {
  const [messages, setMessages] = useState([
    {
      id: 'assistant-initial',
      role: 'assistant',
      content: `Hi! I'm your Air Assistant. Ask me anything about navigating AQI ${aqi} in ${city} for your ${profile} household.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [chatSource, setChatSource] = useState(null);
  const messageIdRef = useRef(0);
  const loadingRef = useRef(false);
  const makeMessageId = (role) => {
    messageIdRef.current += 1;
    return `${role}-${messageIdRef.current}`;
  };

  const sendMessage = async (text) => {
    const trimmed = (text || '').trim();
    if (!trimmed || loadingRef.current) return;
    loadingRef.current = true;

    const nextHistory = [...messages, { id: makeMessageId('user'), role: 'user', content: trimmed }];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    const aqiMeta = getAqiMeta(aqi);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: messages,
          context: {
            city,
            profile,
            commute,
            aqi,
            aqiLabel: aqiMeta.label,
          },
        }),
      });

      const data = await res.json();
      setChatSource(data?.source || 'fallback');
      if (data?.source === 'fallback' && data?.fallbackReason) {
        logWarn('AirAssistantChat', 'Fallback Mode triggered', data.fallbackReason);
      }

      setMessages([
        ...nextHistory,
        {
          id: makeMessageId('assistant'),
          role: 'assistant',
          content: data?.reply || 'Sorry, I could not generate an answer right now.',
        },
      ]);
    } catch (err) {
      setChatSource('fallback');
      logWarn('AirAssistantChat', 'Fallback Mode triggered', err?.message || err);
      setMessages([
        ...nextHistory,
        {
          id: makeMessageId('assistant'),
          role: 'assistant',
          content: 'Network error reaching the Air Assistant. Please try again.',
        },
      ]);
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <section
      className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm"
      aria-labelledby="chat-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-violet-700 mb-1">
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Step 4 · Ask the Air Helper</span>
          </div>
          <h2 id="chat-heading" className="font-display text-xl font-bold text-violet-950">
            Ask any question about your air
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {chatSource && (
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full border ${
                chatSource === 'gemini'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  chatSource === 'gemini' ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              {chatSource === 'gemini' ? 'Live Gemini AI' : 'Fallback Mode'}
            </span>
          )}
          <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200/80 px-3 py-1.5 rounded-full">
            Context: {city} · AQI {aqi} · {profile}
          </span>
        </div>
      </div>

      {/* Quick Starter Prompts */}
      <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="Quick question suggestions">
        {STARTER_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => sendMessage(q)}
            className="text-xs font-semibold px-3 py-1.5 rounded-full border border-slate-200/80 bg-slate-50 text-emerald-800 hover:bg-emerald-50 hover:border-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 transition"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Messages Window */}
      <div
        role="log"
        tabIndex={0}
        aria-live="polite"
        aria-label="Chat message history"
        className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 max-h-80 overflow-y-auto flex flex-col gap-3 mb-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
      >
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex items-start gap-2.5 ${isUser ? 'flex-row-reverse' : ''}`}
            >
              <div
                aria-hidden="true"
                className={`w-8 h-8 rounded-xl grid place-items-center shrink-0 ${
                  isUser
                    ? 'bg-emerald-800 text-white'
                    : 'bg-white border border-slate-200/80 text-emerald-800'
                }`}
              >
                {isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
              </div>
              <div
                className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed max-w-[82%] ${
                  isUser
                    ? 'bg-emerald-800 text-white'
                    : 'bg-white border border-slate-200/80 text-slate-900'
                }`}
              >
                {msg.content}
              </div>
            </div>
          );
        })}

        {loading && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-2 text-xs font-medium text-slate-600 pl-1"
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            Air Assistant is thinking…
          </div>
        )}
      </div>

      {/* Chat Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="flex gap-2.5"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          aria-label="Ask a question about your local air quality"
          placeholder="Ask a question (e.g., Can my kids play outside at 4 PM?)"
          className="w-full rounded-xl border-[1.5px] border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-700 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 transition"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send question to Air Helper"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-50 transition shrink-0"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline">Ask</span>
        </button>
      </form>
    </section>
  );
}
