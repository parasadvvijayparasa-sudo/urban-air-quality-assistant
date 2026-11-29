import test from 'node:test';
import assert from 'node:assert/strict';
import { logWarn } from '../lib/logger.js';

test('logWarn prints a consistent [scope] message: detail line', () => {
  const original = console.warn;
  const calls = [];
  console.warn = (...args) => calls.push(args);
  try {
    const detail = new Error('boom');
    logWarn('POST /api/chat', 'Falling back to offline reply', detail);
    assert.deepEqual(calls, [['[POST /api/chat] Falling back to offline reply:', detail]]);
  } finally {
    console.warn = original;
  }
});
