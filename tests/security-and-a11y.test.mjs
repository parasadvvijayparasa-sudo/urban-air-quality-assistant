import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import nextConfig from '../next.config.mjs';

test('next.config.mjs configures CSP and required HTTP security headers', async () => {
  const headerRules = await nextConfig.headers();
  assert.ok(Array.isArray(headerRules) && headerRules.length > 0);
  const headers = Object.fromEntries(headerRules[0].headers.map((header) => [header.key, header.value]));
  assert.equal(headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(headers['X-Frame-Options'], 'DENY');
  assert.equal(headers['Referrer-Policy'], 'strict-origin-when-cross-origin');
  assert.match(headers['Permissions-Policy'], /geolocation=\(self\)/);
  assert.match(headers['Content-Security-Policy'], /default-src 'self'/);
  assert.doesNotMatch(headers['Content-Security-Policy'], /unsafe-eval/);
  assert.match(headers['Content-Security-Policy'], /openstreetmap/);
  assert.match(headers['Content-Security-Policy'], /open-meteo/);
});

test('UI includes semantic headings, landmarks, labels, keyboard focus, and live status', async () => {
  const root = process.cwd();
  const layout = await fs.readFile(path.join(root, 'app/layout.jsx'), 'utf8');
  const page = await fs.readFile(path.join(root, 'app/page.jsx'), 'utf8');
  const setup = await fs.readFile(path.join(root, 'components/SetupSection.jsx'), 'utf8');
  const plan = await fs.readFile(path.join(root, 'components/ActionPlanSection.jsx'), 'utf8');
  const chat = await fs.readFile(path.join(root, 'components/AirAssistantChat.jsx'), 'utf8');
  const impact = await fs.readFile(path.join(root, 'components/ImpactBanner.jsx'), 'utf8');
  assert.match(layout, /<html lang="en">/);
  assert.match(layout, /Skip to main content/);
  assert.match(page, /<main id="main-content"/);
  assert.match(impact, /aria-labelledby="impact-heading"/);
  assert.match(plan, /aria-live="polite"/);
  assert.match(plan, /<h4/);
  assert.match(plan, /aria-labelledby=\{categoryHeadingId\}/);
  assert.match(setup, /role="combobox"/);
  assert.match(setup, /aria-controls="location-suggestions-list"/);
  assert.match(setup, /aria-pressed=\{isSelected\}/);
  assert.match(setup, /aria-describedby=/);
  assert.match(setup, /focus-visible:ring-2/);
  assert.match(chat, /role="log"/);
  assert.match(chat, /tabIndex=\{0\}/);
  assert.match(chat, /aria-label="Chat message history"/);
  assert.match(chat, /aria-live="polite"/);
});
