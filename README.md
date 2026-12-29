# Reel to Itinerary

Paste an Instagram reel / YouTube / photo link (or upload a photo) of a place →
AI identifies the location → generates a day-wise itinerary with budget,
how-to-reach, best time, nearby spots and Google Maps links. Identification is
matched against a knowledge base built from 517 saved Instagram Trip reels
(259 distinct places, 517 reel records, 283 location-tagged eval records in `data/` — see `data/DATASET-README.md`). No Instagram access needed at build or run time.

Built with Next.js 14 (App Router) + Tailwind + Gemini vision. No database
needed to start — trips save in browser localStorage.

## Run locally (Antigravity / VS Code / terminal)

```bash
npm install
cp .env.example .env.local   # then paste your GEMINI_API_KEY inside
npm run dev                  # http://localhost:3000
```

Get a free Gemini key at https://ai.google.dev (Google AI Studio → Get API key).
Optional: a free Tavily key (https://tavily.com) enables web-search grounding
for how-to-reach/season facts; without it, plans are still generated.

## Deploy on Vercel

1. Push to GitHub:
   ```bash
   git init && git add . && git commit -m "Reel to Itinerary"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/reel-to-itinerary.git
   git push -u origin main
   ```
2. Go to https://vercel.com → **Add New → Project** → import the repo.
   Framework preset **Next.js** is auto-detected; leave build settings default.
3. Before deploying, open **Environment Variables** and add:
   - `GEMINI_API_KEY` (required)
   - `TAVILY_API_KEY` (optional)
4. Click **Deploy**. Every future `git push` redeploys automatically.

## Project structure

```
app/page.tsx                  UI: Make / Map / Saved / My trips tabs
components/PlacesMap.tsx      Leaflet map of saved places (client-side)
app/api/identify/route.ts     link/photo -> identified place (vision)
app/api/itinerary/route.ts    place -> grounded day-wise itinerary
components/ItineraryView.tsx  itinerary rendering
lib/link-clues.ts             og:image / oEmbed cover-frame extraction
lib/gemini.ts                 Gemini REST client (model name lives here)
lib/prompts.ts                all AI prompts — tweak tone/structure here
lib/places.ts                 saved-reels knowledge base + matching
data/places.json              259 places (knowledge base)
data/reels_dataset.json       517 reel records (retrieval corpus)
data/eval_set.json            283 location-tagged reels (accuracy eval)
data/DATASET-README.md        dataset schema, counts, honest limits
```

## Editing in Antigravity

- Restyle freely in `app/page.tsx` / `components/` — API routes stay untouched.
- Change AI behaviour in `lib/prompts.ts` (budget style, day structure, tone).
- Append newly saved reels to `data/places.json` / `data/reels_dataset.json`
  in the same schema — retrieval candidates + "from your saved reels" update
  automatically. Accuracy improves with coverage, not retraining.
- Never commit `.env.local`. Keys belong in Vercel's dashboard + local file.

## About "training on my saved reels" (honest version)

This app does **retrieval + vision** over a prepared knowledge base — not a
neural network trained from scratch, and that's the right engineering call:
517 reels is far too little to train one, and retrieval over your real saves
is more accurate. The dataset was prepared for you from your Trip collection
(259 places / 517 reels / 283 location-tagged) and ships in `data/`, so
Antigravity/Vercel never need Instagram access.

Measure it honestly: run identification on `data/eval_set.json` (input clues
have the answer scrubbed out) and report Top-1 / Top-3 place accuracy.
Interview story: "I turned 517 saved reels into a retrieval knowledge base
with a 283-record eval set and measured identification accuracy."

Later, if you want real training: label cover frames by region, fine-tune a
small image classifier (MobileNet/ResNet via PyTorch), and compare against
the retrieval baseline on the same eval set.

## Phase 1 features

- Budget planner: preset (₹2k/5k/10k/20k) or custom total budget; itinerary
  adjusts stay/food/transport level and shows a cost breakup with an
  under/over-budget indicator.
- Weather + best season: live weather and 4-day forecast from the free
  Open-Meteo API (no key) via `app/api/weather/route.ts`; failures degrade
  gracefully and never block the itinerary.
- Share: copyable share link (trip encoded in the URL, no database),
  WhatsApp share, and Print / PDF view.

## Phase 2: Map

- Map tab: Leaflet + OpenStreetMap tiles (free, no key), pins for saved
  places from `data/places.json`, sized by saved-reel count and coloured by
  place type. Filter by region/type, search, tap a pin for details, a saved
  reel link, and Make itinerary.
- Coordinates are in `data/places-coords.json`, geocoded once with the free
  Open-Meteo geocoding API and region-checked. Region-level places (Ladakh,
  Kerala…) pin at their main city and are labelled approximate. Places with
  no reliable coordinate are listed under the map as "not on the map yet"
  instead of getting an invented pin — new daily saves land there until
  coordinates are added for them.

## Roadmap ideas

- Neon/Supabase Postgres (`DATABASE_URL`) + auth for per-user saved trips
- Shareable itinerary links (`/trip/[id]`)
- Weather for the chosen dates, train/flight links from start city
- Multi-reel trips: paste 5 reels from one region → one combined route
