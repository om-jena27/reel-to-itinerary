import { NextResponse } from "next/server";
import { DATASET_PLACES, type DatasetPlace } from "@/lib/places";
import coordsJson from "@/data/places-coords.json";

export const maxDuration = 30;

// Response shape for the Saved places tab and Map tab. The dataset schema is:
// name, region, location_tag, reel_count, example_reel_urls,
// keywords_hashtags, place_type, identifying_clues, confidence.
// Coordinates live separately in data/places-coords.json (geocoded with
// Open-Meteo, region-checked; approx=true means pin is at the region's main
// city). Places without a verified coordinate return null lat/lng and are
// listed as "not on the map" rather than given an invented pin.
export type SavedPlace = {
  name: string;
  area: string | null;
  region: string | null;
  place_type: string | null;
  category: string | null;
  reel_count: number;
  latitude: number | null;
  longitude: number | null;
  rating: number | null;
  resolved_name: string | null;
  approx: boolean;
  example_reel_url: string | null;
};

type Coord = { lat: number; lng: number; resolved: string; approx?: boolean };
const COORDS = coordsJson as Record<string, Coord>;

function toSavedPlace(place: DatasetPlace): SavedPlace {
  const coord = COORDS[place.name];
  return {
    name: place.name,
    area: place.region,
    region: place.region,
    place_type: place.place_type,
    category: place.place_type,
    reel_count: place.reel_count,
    latitude: coord?.lat ?? null,
    longitude: coord?.lng ?? null,
    rating: null,
    resolved_name: coord?.resolved ?? null,
    approx: coord?.approx ?? false,
    example_reel_url: place.example_reel_urls[0] ?? null,
  };
}

// GET /api/places?q=odisha -> browse/search the saved-reels knowledge base.
// Fallback when identification is unsure: pick a known place directly.
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const all = params.get("all") === "1";
  const q = (params.get("q") ?? "")
    .trim()
    .toLowerCase()
    .slice(0, 120);
  const tokens = q.split(/[^a-z0-9]+/).filter((t) => t.length >= 2);

  // Region search: when the query is exactly a region name (e.g. "odisha",
  // "himachal pradesh"), only return places in that region — a place whose
  // hashtags merely mention the region (e.g. Kolkata tagged #odisha) must
  // not leak into region results.
  const matchedRegion = DATASET_PLACES.map((p) => p.region).find(
    (r) => r && r.toLowerCase() === q,
  );
  const pool = matchedRegion
    ? DATASET_PLACES.filter(
        (p) => p.region?.toLowerCase() === matchedRegion.toLowerCase(),
      )
    : DATASET_PLACES;

  const places: SavedPlace[] = pool.map((p) => {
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
    .slice(0, all ? DATASET_PLACES.length : 60)
    .map(({ p }) => toSavedPlace(p));

  return NextResponse.json({ places, total: DATASET_PLACES.length });
}
