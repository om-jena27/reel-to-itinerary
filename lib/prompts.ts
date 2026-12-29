// All AI prompts live here — tweak tone/structure without touching routes.

export function identifyPrompt(args: {
  textClues: string[];
  hint?: string;
  candidates: string;
  exactNote?: string;
}): string {
  return [
    "Identify the travel place shown/described. Be specific: name the actual waterfall, temple, café, viewpoint, beach, valley or town, not just the state.",
    "CONFIDENCE HONESTY: confidence must reflect real evidence. If there is no location tag, no place name in the caption/hashtags/hint, and the image shows generic scenery (river gorge, hills, balcony, building, sky) without a readable signboard or famous landmark, confidence MUST be 0.45 or lower — never present a guess as a strong match. Do not default to a famous hill town (e.g. Gangtok, Manali) just because the scene is hilly. Always give up to 3 plausible alternatives with honest reasons, and list in clues only evidence actually visible/stated (say 'no location tag in caption' when that is the case).",
    args.textClues.length ? `Text clues from the link: ${args.textClues.join(" | ")}` : "",
    args.hint ? `User hint: ${args.hint}` : "",
    args.exactNote ?? "",
    args.candidates
      ? `Top candidate places retrieved from our internal travel knowledge base (259 places indexed from 517 curated reels). Prefer a candidate ONLY when the evidence genuinely matches; otherwise identify freely:\n${args.candidates}`
      : "Identify the destination accurately from visual/text clues.",
    'Reply with JSON only: {"place": string, "region": string, "country": string, "confidence": number 0-1 (honest; below 0.45 if unsure), "clues": string[] (visual/text evidence, short phrases), "alternatives": [{"place": string, "region": string, "why": string}] up to 3}. If you cannot identify anything, place="" and confidence=0.',
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function itineraryPrompt(args: {
  place: string;
  region: string;
  country: string;
  days: number;
  startCity: string;
  budgetInr?: number | null;
  placeProfile?: string;
  matchedReels?: string;
  sourceText: string;
}): string {
  return [
    `Build a geographically REALISTIC ${args.days}-day travel itinerary for ${args.place}${args.region ? `, ${args.region}` : ""}${args.country ? `, ${args.country}` : ""}.`,
    `The traveller starts from ${args.startCity} on a student-friendly budget.`,
    args.budgetInr
      ? `TOTAL BUDGET CAP: The traveller set a total budget of INR ${args.budgetInr} for one person for the whole ${args.days}-day trip. Adjust stay (hostel/homestay vs hotel), food (local eateries vs cafes), transport (bus/train/shared vs cab) and paid activities to fit this cap as closely as honestly possible. If the cap is unrealistic for this destination, say so in budget.notes and give the closest honest plan. budget.low/high must reflect the plan you actually describe.`
      : "No total budget cap was set; keep it student-friendly.",
    args.placeProfile
      ? `Background knowledge base profile for this destination: ${args.placeProfile}`
      : "",
    args.matchedReels
      ? `Strictly local reference places from our knowledge base: ${args.matchedReels}. ONLY include one if it is genuinely within practical driving distance (under 2 hours) of ${args.place}; IGNORE any place that is far away or in a different valley.`
      : "",
    args.sourceText
      ? `Ground facts (distances, timings, seasons, entry rules) in these web sources; do not invent specific prices/timings/distances not supported here or by well-known general knowledge:\n\n${args.sourceText}`
      : "No web sources available. Keep specifics general, avoid invented prices/timings/distances, and say in tips what to verify.",
    "STRICT GEOGRAPHY RULES: Every day's stops must be physically reachable in realistic mountain/road travel time (never combine destinations that are 6–12 hours apart into one afternoon/evening). Keep the `days` focused on the actual destination and truly nearby spots (e.g., for Spiti Valley use Kaza, Key Monastery, Kibber, Chicham Bridge, Langza, Hikkim, Komic, Chandratal — NOT distant valleys like Parvati/Pulga).",
    "NEARBY RULES: Do NOT list the main destination itself inside `nearby`, and only list spots genuinely close enough for a short excursion or side trip.",
    "PERMITS & BUDGET RULES: Be accurate about permits (e.g. distinguish Indian vs foreign nationals if relevant). Budget should be a realistic student-friendly total range in INR for one person (budget train/bus/shared transport, hostels/homestays, local food). Note uncertainty.",
    `Days: exactly ${args.days}, each 3-5 stops with rough time of day, what to do, why it's worth it.`,
    'Reply with JSON only: {"summary": string, "bestTime": string, "howToReach": string[], "days": [{"title": string, "stops": [{"time": string, "what": string, "why": string}]}], "nearby": [{"name": string, "note": string}], "budget": {"low": number, "high": number, "currency": "INR", "notes": string, "breakdown": {"stay": number, "food": number, "transport": number, "activities": number}} (breakdown = estimated INR per person for the whole trip; stay+food+transport+activities should be close to the midpoint of low/high), "tips": string[], "mapsQuery": string (precise Google Maps search string)}.',
  ]
    .filter(Boolean)
    .join("\n\n");
}
