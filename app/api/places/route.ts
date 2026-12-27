import { NextResponse } from "next/server";
import { DATASET_PLACES } from "@/lib/places";

export const maxDuration = 30;

// GET /api/places?q=odisha -> browse/search the saved-reels knowledge base.
// Fallback when identification is unsure: pick a known place directly.
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "")
    .trim()
    .toLowerCase()
    .slice(0, 120);
  const tokens = q.split(/[^a-z0-9]+/).filter((t) => t.length >= 2);

  const scored = DATASET_PLACES.map((p) => {
    if (!tokens.length) return { p, score: p.reel_count };
    const hay = `${p.name} ${p.region ?? ""} ${p.place_type ?? ""} ${p.location_tag ?? ""} ${p.keywords_hashtags.join(" ")}`.toLowerCase();
    let score = 0;
    for (const t of tokens) {
      if (p.name.toLowerCase().includes(t)) score += 10;
      else if ((p.region ?? "").toLowerCase().includes(t)) score += 6;
      else if (hay.includes(t)) score += 3;
    }
    return { p, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.p.reel_count - a.p.reel_count)
    .slice(0, 60)
    .map(({ p }) => ({
      name: p.name,
      region: p.region,
      place_type: p.place_type,
      reel_count: p.reel_count,
    }));

  return NextResponse.json({ places: scored, total: DATASET_PLACES.length });
}
