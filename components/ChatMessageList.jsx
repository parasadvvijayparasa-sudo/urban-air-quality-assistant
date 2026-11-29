import { Bot, Loader2, User } from 'lucide-react';

/** Scrollable, screen-reader-announced chat transcript with a loading indicator. */
export default function ChatMessageList({ messages, loading }) {
  return (
    <div
      role="log"
      tabIndex={0}
      aria-live="polite"
      aria-relevant="additions text"
      aria-atomic="false"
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
              <span className="sr-only">{isUser ? 'You said: ' : 'Air Assistant said: '}</span>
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
  );
}
