// Weighted IDF retrieval engine over the prepared travel knowledge base.
// Uses all 259 distinct places (data/places.json) and 517 reel records
// (data/reels_dataset.json) strictly on the server for accurate identification
// and itinerary grounding.
//
// Evaluated against data/eval_set.json (283 location-tagged reels).

import placesJson from "@/data/places.json";
import reelsJson from "@/data/reels_dataset.json";

export type DatasetPlace = {
  name: string;
  region: string | null;
  location_tag: string | null;
  reel_count: number;
  example_reel_urls: string[];
  keywords_hashtags: string[];
  place_type: string | null;
  identifying_clues: string;
  confidence: string;
};

export type ReelRecord = {
  reel_url: string;
  username: string;
  location_tag: string | null;
  extracted_place_names: string[];
  region: string | null;
  hashtags: string[];
  caption_keywords: string[];
  place_type: string | null;
  extraction_confidence: string;
};

export const DATASET_PLACES = placesJson as DatasetPlace[];
export const REELS = reelsJson as ReelRecord[];
export const DATASET_STATS = {
  reels: REELS.length,
  places: DATASET_PLACES.length,
  locationTagged: 283,
};

// Noisy social/generic tags that degrade retrieval precision
const STOPWORDS = new Set([
  "the", "and", "for", "with", "from", "that", "this", "your", "just", "very",
  "into", "over", "near", "most", "best", "more", "like", "have", "been", "were",
  "travel", "travelgram", "traveling", "travelling", "trip", "trips", "tour",
  "tourism", "tourist", "trending", "trendingreels", "viral", "viralreels",
  "explore", "explorepage", "reels", "reel", "reelsinstagram", "reelitfeelit",
  "instagram", "instagood", "instatravel", "insta", "fyp", "foryou", "foryoupage",
  "nature", "naturelovers", "naturephotography", "photography", "photo", "video",
  "india", "incredibleindia", "incridibleindia", "indian", "beautiful", "hidden",
  "hiddengem", "hiddengemindia", "hiddengems", "place", "places", "spot", "spots",
  "visit", "bucketlist", "wanderlust", "adventure", "diaries", "vibes", "view",
  "views", "amazing", "awesome", "love", "life", "good", "creator", "showcases",
  "showcasing", "featuring", "using", "setting", "associated", "saved", "cinematic",
  "colorgrading", "aesthetic", "dream", "paradise", "heaven", "mustvisit", "roadtrip",
  "weekend", "vacation", "holiday", "solo", "solotravel", "budget", "guide", "new",
  "post", "daily", "share", "follow", "save", "comment", "caption", "location",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
}

// Pre-build an in-memory inverted IDF index over all 259 places once at startup
type IndexedPlace = {
  place: DatasetPlace;
  nameNorm: string;
  nameTokens: Set<string>;
  regionTokens: Set<string>;
  typeTokens: Set<string>;
  clueTokens: Set<string>;
  allTokens: Set<string>;
  meaningfulKeywords: string[];
};

const INDEX: IndexedPlace[] = DATASET_PLACES.map((place) => {
  const nameTokens = new Set(tokenize(place.name));
  const regionTokens = new Set(tokenize(place.region ?? ""));
  const typeTokens = new Set(tokenize(place.place_type ?? ""));
  const tagText = `${place.location_tag ?? ""} ${place.keywords_hashtags.join(" ")} ${place.identifying_clues ?? ""}`;
  const clueTokens = new Set(tokenize(tagText));
  const allTokens = new Set<string>([
    ...Array.from(nameTokens),
    ...Array.from(regionTokens),
    ...Array.from(typeTokens),
    ...Array.from(clueTokens),
  ]);
  const meaningfulKeywords = Array.from(
    new Set(
      place.keywords_hashtags
        .map((k) => k.replace(/^#/, "").trim())
        .filter((k) => k.length >= 3 && !STOPWORDS.has(k.toLowerCase())),
    ),
  ).slice(0, 8);

  return {
    place,
    nameNorm: place.name.toLowerCase().trim(),
    nameTokens,
    regionTokens,
    typeTokens,
    clueTokens,
    allTokens,
    meaningfulKeywords,
  };
});

// Compute smooth IDF weights across all indexed places
const DOC_FREQ = new Map<string, number>();
for (const entry of INDEX) {
  for (const tok of Array.from(entry.allTokens)) {
    DOC_FREQ.set(tok, (DOC_FREQ.get(tok) ?? 0) + 1);
  }
}

const TOTAL_DOCS = INDEX.length;
function idf(token: string): number {
  const df = DOC_FREQ.get(token) ?? 0;
  return Math.log((TOTAL_DOCS + 1) / (df + 1)) + 1;
}

/** Match an exact pasted Instagram reel URL against the 517-reel corpus. */
export function exactReelMatch(url: string): ReelRecord | undefined {
  const clean = url
    .replace(/^https?:\/\/(www\.)?instagram\.com/, "")
    .split("?")[0]
    .replace(/\/$/, "");
  if (!clean) return undefined;
  return REELS.find(
    (r) => r.reel_url.endsWith(clean) || r.reel_url.endsWith(clean + "/"),
  );
}

/** Weighted IDF retrieval: top candidate places for the vision identification prompt. */
export function retrieveCandidates(
  clueText: string,
  exact?: ReelRecord,
  limit = 12,
): DatasetPlace[] {
  const queryNorm = clueText.toLowerCase();
  const queryTokens = Array.from(new Set(tokenize(clueText)));
  const exactNames = new Set(
    (exact?.extracted_place_names ?? []).map((n) => n.toLowerCase().trim()),
  );
  const exactRegion = exact?.region?.toLowerCase().trim() ?? "";

  return INDEX.map((entry) => {
    let score = 0;

    // Exact match from saved reel corpus
    if (exactNames.has(entry.nameNorm)) score += 40;
    if (
      exactRegion &&
      entry.place.region &&
      entry.place.region.toLowerCase().trim() === exactRegion
    ) {
      score += 4;
    }

    // Direct phrase match for place name inside query text
    if (entry.nameNorm.length >= 4 && queryNorm.includes(entry.nameNorm)) {
      score += 18;
    }

    // Weighted IDF token overlap across fields
    for (const q of queryTokens) {
      const w = idf(q);
      if (entry.nameTokens.has(q)) score += 5.5 * w;
      if (entry.regionTokens.has(q)) score += 2.2 * w;
      if (entry.typeTokens.has(q)) score += 1.6 * w;
      if (entry.clueTokens.has(q)) score += 2.4 * w;

      // Mild prefix bonus for compound hashtags (e.g. "keonjharwaterfalls")
      if (!entry.allTokens.has(q) && q.length >= 5) {
        for (const t of Array.from(entry.clueTokens)) {
          if (t.length >= 5 && (t.includes(q) || q.includes(t))) {
            score += 0.9 * w;
            break;
          }
        }
      }
    }

    // Small confidence & frequency tie-breaker
    if (score > 0) {
      score += Math.min(1.5, Math.log1p(entry.place.reel_count) * 0.4);
      if (entry.place.confidence === "high") score += 0.35;
    }

    return { p: entry.place, score };
  })
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score || b.p.reel_count - a.p.reel_count)
    .slice(0, limit)
    .map(({ p }) => p);
}

export function candidateList(candidates: DatasetPlace[]): string {
  return candidates
    .map(
      (p) =>
        `${p.name} (${p.region ?? "Unknown"}${p.place_type ? `, ${p.place_type}` : ""}) — ${p.identifying_clues}`,
    )
    .join("\n");
}

export type SavedReelRef = { name: string; region: string; creator: string; url: string };

/** Build rich, strictly relevant knowledge context for itinerary generation. */
export function getPlaceKnowledgeContext(
  place: string,
  region: string,
): { profileSummary: string; nearbyCandidates: string } {
  const placeNorm = place.toLowerCase().trim();
  const regionNorm = region.toLowerCase().trim();
  const placeTokens = new Set(tokenize(place));

  // Find exact or closely matching record for the destination itself
  const exact = INDEX.find(
    (e) =>
      e.nameNorm === placeNorm ||
      (e.nameNorm.length >= 4 && placeNorm.includes(e.nameNorm)) ||
      (placeNorm.length >= 4 && e.nameNorm.includes(placeNorm)),
  );

  const profileSummary = exact
    ? [
        `Known place: ${exact.place.name}`,
        exact.place.region ? `Region: ${exact.place.region}` : "",
        exact.place.place_type ? `Type: ${exact.place.place_type}` : "",
        exact.place.identifying_clues ? `Notes: ${exact.place.identifying_clues}` : "",
        exact.meaningfulKeywords.length
          ? `Keywords: ${exact.meaningfulKeywords.join(", ")}`
          : "",
      ]
        .filter(Boolean)
        .join(" | ")
    : "";

  // Only include genuinely related places that share specific place/keyword tokens
  // (NOT random far-away spots that merely share the same state)
  const localRefs = INDEX.filter((e) => {
    if (e.nameNorm === placeNorm) return false;
    if (exact && e.nameNorm === exact.nameNorm) return false;
    if (regionNorm && e.place.region?.toLowerCase().trim() !== regionNorm) {
      return false;
    }
    return true;
  })
    .map((e) => {
      let overlap = 0;
      for (const tok of Array.from(placeTokens)) {
        if (e.nameTokens.has(tok) || e.clueTokens.has(tok)) overlap += idf(tok);
      }
      if (exact) {
        for (const tok of Array.from(exact.clueTokens)) {
          if (e.nameTokens.has(tok)) overlap += idf(tok) * 0.8;
        }
      }
      return { e, overlap };
    })
    .filter((x) => x.overlap >= 4.0)
    .sort((a, b) => b.overlap - a.overlap)
    .slice(0, 5)
    .map(({ e }) => `${e.place.name}${e.place.place_type ? ` (${e.place.place_type})` : ""}`);

  return {
    profileSummary,
    nearbyCandidates: localRefs.join(", "),
  };
}

/** Legacy helper kept for compatibility if referenced elsewhere. */
export function matchSavedReels(place: string, region: string): SavedReelRef[] {
  return retrieveCandidates(`${place} ${region}`, undefined, 6).map((p) => ({
    name: p.name,
    region: p.region ?? "Unknown",
    creator: "",
    url: p.example_reel_urls[0] ?? "",
  }));
}
