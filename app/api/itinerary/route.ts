import { NextResponse } from "next/server";
import { geminiJson } from "@/lib/gemini";
import { itineraryPrompt } from "@/lib/prompts";
import { getPlaceKnowledgeContext } from "@/lib/places";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const maxDuration = 60;

// Optional web-search grounding via Tavily (free tier). Without a key the
// itinerary is still generated, just with more general specifics.
async function searchSources(query: string) {
  const key = process.env.TAVILY_API_KEY;
  if (!key) return { sources: [] as { title: string; url: string }[], sourceText: "" };
  try {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ api_key: key, query, max_results: 6 }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { sources: [], sourceText: "" };
    const data = await res.json();
    const results: { title: string; url: string; content?: string }[] = data.results ?? [];
    return {
      sources: results.map((r) => ({ title: r.title, url: r.url })),
      sourceText: results
        .map((r, i) => `[${i + 1}] ${r.title}: ${(r.content ?? "").slice(0, 600)}`)
        .join("\n\n"),
    };
  } catch {
    return { sources: [], sourceText: "" };
  }
}

// POST { place, region, country, days, startCity } -> { itinerary, sources, matchedReels }
export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit({
      key: `itinerary:${ip}`,
      limit: 15,
      windowMs: 60 * 60 * 1000, // 15 itineraries / hour per IP
    });
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: `You've hit the hourly limit for itinerary generation. Please wait ${rl.retryAfterSeconds}s and try again.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSeconds) },
        },
      );
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    const place = typeof body.place === "string" ? body.place.trim().slice(0, 140) : "";
    const region = typeof body.region === "string" ? body.region.trim().slice(0, 100) : "";
    const country = typeof body.country === "string" ? body.country.trim().slice(0, 80) : "";
    const startCity =
      typeof body.startCity === "string" && body.startCity.trim()
        ? body.startCity.trim().slice(0, 80)
        : "Cuttack";
    const rawDays = Number(body.days);
    const days = Number.isFinite(rawDays)
      ? Math.min(7, Math.max(1, Math.round(rawDays)))
      : 2;

    const rawBudget = Number(body.budgetInr);
    const budgetInr =
      Number.isFinite(rawBudget) && rawBudget > 0
        ? Math.min(500000, Math.max(500, Math.round(rawBudget)))
        : null;

    if (!place) {
      return NextResponse.json({ error: "place is required" }, { status: 400 });
    }

    const { profileSummary, nearbyCandidates } = getPlaceKnowledgeContext(place, region);
    const { sources, sourceText } = await searchSources(
      `${place} ${region} how to reach best time to visit nearby places itinerary`,
    );

    const itinerary = await geminiJson({
      prompt: itineraryPrompt({
        place,
        region,
        country,
        days,
        startCity,
        budgetInr,
        placeProfile: profileSummary,
        matchedReels: nearbyCandidates,
        sourceText,
      }),
    });

    return NextResponse.json({ itinerary, sources });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Itinerary generation failed." },
      { status: 500 },
    );
  }
}
