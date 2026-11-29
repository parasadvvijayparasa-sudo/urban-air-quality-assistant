'use client';

import { MessageCircle, Send } from 'lucide-react';
import { useAirChat } from '@/lib/useAirChat';
import ChatMessageList from './ChatMessageList';

const STARTER_PROMPTS = [
  'Can my kids play outside at 4 PM?',
  'How do I make a DIY air filter?',
  'Which mask is best for my commute?',
];

function ChatStarterPrompts({ loading, onSelect }) {
  return (
    <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="Quick question suggestions">
      {STARTER_PROMPTS.map((q) => (
        <button
          key={q}
          type="button"
          disabled={loading}
          onClick={() => onSelect(q)}
          className="text-xs font-semibold px-3 py-1.5 rounded-full border border-slate-200/80 bg-slate-50 text-emerald-800 hover:bg-emerald-50 hover:border-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 transition"
        >
          {q}
        </button>
      ))}
    </div>
  );
}

/** Follow-up Q&A panel backed by /api/chat with live household & AQI context. */
export default function AirAssistantChat({ city, profile, commute, aqi }) {
  const { messages, input, setInput, loading, chatSource, sendMessage } = useAirChat({
    city,
    profile,
    commute,
    aqi,
  });

  return (
    <section
      className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm"
      aria-labelledby="chat-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-violet-700 mb-1">
            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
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
                aria-hidden="true"
                className={`w-2 h-2 rounded-full ${
                  chatSource === 'gemini' ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              {chatSource === 'gemini' ? 'Live Gemini AI' : 'Fallback Mode'}
            </span>
          )}
          <span
            id="chat-context-badge"
            className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200/80 px-3 py-1.5 rounded-full"
          >
            Context: {city} · AQI {aqi} · {profile}
          </span>
        </div>
      </div>

      <ChatStarterPrompts loading={loading} onSelect={sendMessage} />

      <ChatMessageList messages={messages} loading={loading} />

      {/* Chat Input */}
      <form
        aria-label="Ask the Air Assistant"
        aria-busy={loading}
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="flex gap-2.5"
      >
        <label htmlFor="chat-question-input" className="sr-only">
          Ask a question about your local air quality
        </label>
        <input
          id="chat-question-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          aria-describedby="chat-context-badge"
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
