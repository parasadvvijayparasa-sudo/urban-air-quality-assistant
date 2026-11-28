# Urban Air Quality Assistant

**H2S × Google for Developers PromptWars — Challenge 06**

A calm, family-friendly web app that turns live air-quality readings into simple, everyday actions to help households protect their health and cut local emissions during winter smog and urban air pollution.

---

## 1. Project Overview & Problem Statement

Every winter, families—especially households with **children, older parents, and people with asthma or breathing sensitivities**—face severe smog and unhealthy air quality. Most air-quality apps only show a raw AQI number or technical pollutant charts without explaining **what a family should actually do today** or **how much each habit helps**.

**Urban Air Quality Assistant** bridges that gap by combining live hyper-local air readings with Google Gemini AI to generate plain-English, actionable daily plans and answer follow-up questions in real time—with zero login required.

---

## 2. Key Features

- **Step 1 · Your Home & Location**
  - **Village, Town & City Autocomplete + GPS + Map Preview:** Search any village, town, or city (powered by `/api/geocode` with OpenStreetMap Nominatim or optional Google Maps Geocoding), detect your current location via browser GPS (**Use My Location**), and preview the selected coordinates on an interactive map.
  - **Automatic Live AQI:** Fetches real-time US AQI and fine dust (`PM2.5`) readings via the **Open-Meteo Air Quality API**, with a color-coded status badge (**Yellow / Orange / Red / Maroon**).
  - **Everyday Household & Travel Options:** Clear, plain-English selectors for who lives with you (*Children at Home*, *Older Parents / Grandparents*, *Breathing Issues / Asthma*, *Healthy Adults Only*) and how you travel (*Car*, *Bike / Scooter*, *Bus / Metro*, *Stay at Home*).

- **Step 2 · Your Daily Air Plan (`/api/generate-plan`)**
  - Generates 3 practical categories in simple, everyday 5th-grade English:
    1. **Low-Emission Daily Routine** (best outdoor windows and travel swaps)
    2. **Indoor Air Quality Hacks** (window timing, wet mopping, kitchen exhaust, DIY box-fan filters)
    3. **Sustainable Alternatives** (smoke-free home swaps, cleaner cooking, zero leaf-burning)
  - Every card includes a **quantified impact badge** (e.g., `~35% less bad air`, `~2.8 kg CO2 saved`) and a 1-sentence **"Why this works"** explanation.

- **Step 3 · Impact of Your Choice**
  - A high-contrast summary banner showing the total estimated daily **bad-air reduction (%)** and **CO2 / car smoke saved (kg)** if the household follows the plan.

- **Step 4 · Ask the Air Helper (`/api/chat`)**
  - An in-app AI chatbot with starter prompt chips that answers follow-up questions using your current **location, live AQI, household profile, and travel mode** as context.

---

## 3. Tech Stack & GenAI Usage

- **Framework & Styling:** Next.js 14 (App Router), React 18, Tailwind CSS, Lucide Icons
- **GenAI (Server-Side Only):** Google Gemini API called exclusively from backend routes ([`app/api/generate-plan/route.js`](app/api/generate-plan/route.js) and [`app/api/chat/route.js`](app/api/chat/route.js)) with ordered free-tier model fallback (`gemini-3.8-flash` → `gemini-3.6-flash` → `gemini-3.5-flash-lite` → `gemini-3.1-flash-lite`) and smart offline fallback responses ([`lib/fallback.js`](lib/fallback.js)) if `GEMINI_API_KEY` is unset or rate-limited.
- **Air Quality Data:** [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api) (no API key required)
- **Geocoding & Maps:** [OpenStreetMap Nominatim](https://nominatim.openstreetmap.org/) + OpenStreetMap embed via [`app/api/geocode/route.js`](app/api/geocode/route.js) (with optional `GOOGLE_MAPS_API_KEY` support)

---

## 4. How to Run Locally

1. **Clone the repository and install dependencies:**
   ```bash
   git clone https://github.com/parasadvvijayparasa-sudo/urban-air-quality-assistant.git
   cd urban-air-quality-assistant
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.local.example` to `.env.local` and add your server-side Gemini API key:
   ```bash
   cp .env.local.example .env.local
   ```
   ```env
   GEMINI_API_KEY=your_google_ai_studio_key_here
   ```
   *(Optional: leave `GEMINI_API_KEY` blank to test with built-in smart fallback responses.)*

3. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

4. **Run the test suite:**
   ```bash
   npm test
   ```

---

## 5. Testing, Accessibility, Security & Performance

- **Automated Tests (`node --test`):** Unit and API route tests in [`tests/fallback-and-security.test.mjs`](tests/fallback-and-security.test.mjs) and [`tests/api-routes.test.mjs`](tests/api-routes.test.mjs) verify `/api/generate-plan`, `/api/chat`, `/api/geocode`, caching, rate limiting, and fallback logic with zero extra dependencies.
- **Accessibility:** Semantic HTML landmarks, `aria-pressed` toggle chips, `aria-live="polite"` status and chat regions, and visible `focus-visible` keyboard rings across all controls.
- **Security:** Server-side input sanitization, length limits, in-memory rate limiting ([`lib/security.js`](lib/security.js)), and HTTP security headers in [`next.config.mjs`](next.config.mjs).
- **Efficiency:** Short-lived in-memory `TTLCache` on `/api/generate-plan` (5 min) and `/api/geocode` (10 min) so repeated queries respond instantly.
