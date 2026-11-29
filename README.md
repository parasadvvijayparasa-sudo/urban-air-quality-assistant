# Urban Air Quality Assistant
![CI Status](https://github.com/parasadvvijayparasa-sudo/urban-air-quality-assistant/actions/workflows/ci.yml/badge.svg)

**H2S × Google for Developers PromptWars — Challenge 06**  
**Live Deployment:** [https://urban-air-quality-assistant-alpha.vercel.app](https://urban-air-quality-assistant-alpha.vercel.app)
**Demo Walkthrough:** [https://youtu.be/P_dV1Uf6N1Y](https://youtu.be/P_dV1Uf6N1Y)
A calm, family- and community-friendly GenAI web app that turns live air-quality readings into simple, everyday actions to help households and neighborhoods navigate severe winter smog and urban air pollution.

---

## 1. Project Overview & Problem Statement

> *Create a GenAI-powered assistant that helps families and communities navigate severe winter smog and urban air pollution. The application should suggest low-emission daily routines, indoor air quality hacks, and sustainable alternatives tailored to their location and lifestyle, while clearly explaining the direct impact of their choices.*

Every winter, families and communities—especially households with **children, older parents, and people with asthma or breathing sensitivities**—face severe smog and unhealthy air quality. Most air-quality apps only show a raw AQI number or technical pollutant charts without explaining **what a family or community should actually do today** or **how much each habit helps**.

**Urban Air Quality Assistant** bridges that gap by combining live hyper-local air readings with Google Gemini AI to generate tailored, plain-English daily plans and answer follow-up questions in real time—with zero login required.

---

## 2. Key Features

- **Step 1 · Your Home, Location & Lifestyle**
  - **Village, Town & City Autocomplete + GPS + Map Preview:** Search any village, town, or city (powered by `/api/geocode` with OpenStreetMap Nominatim or optional Google Maps Geocoding), detect your current location via browser GPS (**Use My Location**), and preview the selected coordinates on an interactive map.
  - **Automatic Live AQI:** Fetches real-time US AQI and fine dust (`PM2.5`) readings via the **Open-Meteo Air Quality API**, with a color-coded status badge (**Yellow / Orange / Red / Maroon**).
  - **Tailored Household & Lifestyle Options:** Clear, plain-English selectors for who lives with you (*Children at Home*, *Older Parents / Grandparents*, *Breathing Issues / Asthma*, *Healthy Adults Only*) and how you travel (*Car*, *Bike / Scooter*, *Bus / Metro*, *Stay at Home*).

- **Step 2 · Tailored Daily Air Plan (`/api/generate-plan`)**
  - Generates 3 practical categories tailored to your location and lifestyle in simple, everyday 5th-grade English:
    1. **Low-Emission Daily Routines** (best outdoor windows and low-emission travel swaps)
    2. **Indoor Air Quality Hacks** (window timing, wet mopping, kitchen exhaust, DIY box-fan filters)
    3. **Sustainable Alternatives** (smoke-free home and community swaps, cleaner cooking, zero leaf-burning)
  - Every card includes a **quantified direct impact badge** (e.g., `~35% less bad air`, `~2.8 kg CO2 saved`) and a 1-sentence **"Why this works"** explanation.

- **Step 3 · Direct Impact of Your Choices**
  - A high-contrast summary banner showing the total estimated daily **bad-air reduction (%)** and **CO2 / car smoke saved (kg)** if the household follows the plan.

- **Step 4 · Ask the Air Helper (`/api/chat`)**
  - An in-app GenAI chatbot with starter prompt chips that answers follow-up questions using your current **location, live AQI, household profile, and lifestyle** as context.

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
   git clone [https://github.com/parasadvvijayparasa-sudo/urban-air-quality-assistant.git](https://github.com/parasadvvijayparasa-sudo/urban-air-quality-assistant.git)
   cd urban-air-quality-assistant
   npm install
   cp .env.local.example .env.local
# Add GEMINI_API_KEY=your_google_ai_studio_key inside .env.local

