import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import nextConfig from '../next.config.mjs';
import { consumeAutocompleteSkip, getNextAutocompleteIndex } from '../lib/locationAutocomplete.js';

test('autocomplete selection and keyboard state handle stale and boundary cases', () => {
  assert.deepEqual(
    consumeAutocompleteSkip('Sonipat, Haryana, India', 'Sonipat, Haryana, India'),
    { shouldSkip: true, nextSkippedCity: null }
  );
  assert.deepEqual(
    consumeAutocompleteSkip('Kulana, Haryana, India', 'Kulana, Haryana, India'),
    { shouldSkip: true, nextSkippedCity: null }
  );
  assert.deepEqual(
    consumeAutocompleteSkip('Old City', 'New City'),
    { shouldSkip: false, nextSkippedCity: null }
  );
  assert.equal(getNextAutocompleteIndex(-1, 3, 'ArrowDown'), 0);
  assert.equal(getNextAutocompleteIndex(2, 3, 'ArrowDown'), 0);
  assert.equal(getNextAutocompleteIndex(-1, 3, 'ArrowUp'), 2);
  assert.equal(getNextAutocompleteIndex(0, 3, 'ArrowUp'), 2);
  assert.equal(getNextAutocompleteIndex(-1, 0, 'ArrowDown'), -1);
});

test('next.config.mjs configures CSP and required HTTP security headers', async () => {
  assert.equal(nextConfig.poweredByHeader, false);
  const headerRules = await nextConfig.headers();
  assert.ok(Array.isArray(headerRules) && headerRules.length > 0);
  const headers = Object.fromEntries(headerRules[0].headers.map((header) => [header.key, header.value]));
  assert.equal(headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(headers['X-Frame-Options'], 'DENY');
  assert.equal(headers['Referrer-Policy'], 'strict-origin-when-cross-origin');
  assert.match(headers['Permissions-Policy'], /geolocation=\(self\)/);
  assert.match(headers['Permissions-Policy'], /payment=\(\)/);
  assert.match(headers['Content-Security-Policy'], /default-src 'self'/);
  assert.match(headers['Content-Security-Policy'], /worker-src 'self'/);
  assert.match(headers['Content-Security-Policy'], /manifest-src 'self'/);
  assert.doesNotMatch(headers['Content-Security-Policy'], /unsafe-eval/);
  assert.match(headers['Content-Security-Policy'], /openstreetmap/);
  assert.match(headers['Content-Security-Policy'], /open-meteo/);
  assert.equal(headers['Cross-Origin-Opener-Policy'], 'same-origin');
  assert.equal(headers['Cross-Origin-Resource-Policy'], 'same-origin');
  assert.equal(headers['X-DNS-Prefetch-Control'], 'off');
  assert.equal(headers['X-Permitted-Cross-Domain-Policies'], 'none');
  assert.equal(headers['Origin-Agent-Cluster'], '?1');
  const apiRule = headerRules.find((rule) => rule.source === '/api/:path*');
  assert.ok(apiRule);
  const apiHeaders = Object.fromEntries(apiRule.headers.map((header) => [header.key, header.value]));
  assert.equal(apiHeaders['Cache-Control'], 'no-store');
  assert.equal(apiHeaders['Pragma'], 'no-cache');

  const originalEnv = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = 'production';
    const prodModule = await import(`../next.config.mjs?env=prod-${Date.now()}`);
    const prodRules = await prodModule.default.headers();
    const prodHeaders = Object.fromEntries(prodRules[0].headers.map((header) => [header.key, header.value]));
    assert.equal(
      prodHeaders['Strict-Transport-Security'],
      'max-age=31536000; includeSubDomains'
    );
    assert.doesNotMatch(prodHeaders['Content-Security-Policy'], /unsafe-eval/);
  } finally {
    process.env.NODE_ENV = originalEnv;
  }
});

test('UI includes semantic headings, landmarks, labels, keyboard focus, and live status', async () => {
  const root = process.cwd();
  const layout = await fs.readFile(path.join(root, 'app/layout.jsx'), 'utf8');
  const page = await fs.readFile(path.join(root, 'app/page.jsx'), 'utf8');
  const app = await fs.readFile(path.join(root, 'components/AirQualityAssistantApp.jsx'), 'utf8');
  const setup = await fs.readFile(path.join(root, 'components/SetupSection.jsx'), 'utf8');
  const locationAutocomplete = await fs.readFile(path.join(root, 'components/LocationAutocomplete.jsx'), 'utf8');
  const locationDropdown = await fs.readFile(path.join(root, 'components/LocationSuggestionDropdown.jsx'), 'utf8');
  const plan = await fs.readFile(path.join(root, 'components/ActionPlanSection.jsx'), 'utf8');
  const planCard = await fs.readFile(path.join(root, 'components/PlanCard.jsx'), 'utf8');
  const chatList = await fs.readFile(path.join(root, 'components/ChatMessageList.jsx'), 'utf8');
  const chat = await fs.readFile(path.join(root, 'components/AirAssistantChat.jsx'), 'utf8');
  const impact = await fs.readFile(path.join(root, 'components/ImpactBanner.jsx'), 'utf8');
  const globals = await fs.readFile(path.join(root, 'app/globals.css'), 'utf8');
  assert.match(globals, /:focus-visible\s*\{/);
  assert.match(globals, /outline:\s*2px solid #047857/);
  assert.match(globals, /@media\s*\(forced-colors:\s*active\)/);
  assert.match(globals, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(layout, /<html lang="en">/);
  assert.match(layout, /Skip to main content/);
  assert.doesNotMatch(page, /['"]use client['"]/);
  assert.match(app, /<main id="main-content"/);
  assert.match(impact, /aria-labelledby="impact-heading"/);
  assert.match(plan, /aria-live="polite"/);
  assert.match(planCard, /<h4/);
  assert.match(plan, /aria-labelledby=\{categoryHeadingId\}/);
  assert.match(locationAutocomplete, /role="combobox"/);
  assert.match(locationAutocomplete, /aria-controls="location-suggestions-list"/);
  assert.match(setup, /aria-pressed=\{isSelected\}/);
  assert.match(setup, /aria-labelledby="household-profile-label"/);
  assert.match(setup, /aria-labelledby="commute-label"/);
  assert.doesNotMatch(setup, /text-slate-500/);
  assert.match(locationAutocomplete, /aria-describedby=/);
  assert.match(locationAutocomplete, /aria-activedescendant/);
  assert.match(locationDropdown, /aria-selected/);
  assert.match(locationDropdown, /role="none"/);
  assert.match(locationDropdown, /role="option"/);
  assert.doesNotMatch(locationDropdown, /<li[^>]+role="option"[^>]*>\s*<button/);
  assert.match(locationAutocomplete, /ArrowDown/);
  assert.match(locationAutocomplete, /ArrowUp/);
  assert.match(setup, /focus-visible:ring-2/);
  assert.match(chat, /htmlFor="chat-question-input"/);
  assert.match(chat, /aria-describedby="chat-context-badge"/);
  assert.match(chatList, /role="log"/);
  assert.match(chatList, /tabIndex=\{0\}/);
  assert.match(chatList, /aria-label="Chat message history"/);
  assert.match(chatList, /aria-relevant="additions text"/);
  assert.match(chatList, /aria-live="polite"/);
});
