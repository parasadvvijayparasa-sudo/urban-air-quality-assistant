'use client';

import { useRef, useState } from 'react';
import { postJson } from './apiClient.js';
import { getAqiMeta } from './aqi.js';
import { logWarn } from './logger.js';

/** Manages chat transcript state, synchronous concurrency guard, and /api/chat calls. */
export function useAirChat({ city, profile, commute, aqi }) {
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
      const data = await postJson(
        '/api/chat',
        {
          message: trimmed,
          history: messages,
          context: { city, profile, commute, aqi, aqiLabel: aqiMeta.label },
        },
        { fallbackError: 'Network error reaching the Air Assistant. Please try again.' }
      );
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
      logWarn('AirAssistantChat', 'Fallback Mode triggered', err);
      setMessages([
        ...nextHistory,
        {
          id: makeMessageId('assistant'),
          role: 'assistant',
          content: err?.message || 'Network error reaching the Air Assistant. Please try again.',
        },
      ]);
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  };

  return { messages, input, setInput, loading, chatSource, sendMessage };
}
