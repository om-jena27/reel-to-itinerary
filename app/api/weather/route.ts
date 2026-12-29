import { NextResponse } from "next/server";

// Free weather via Open-Meteo (no API key). Always returns 200 with either
// weather data or { error } so the itinerary UI never breaks on failure.
const LABELS: Record<number, string> = {
  0: "Clear sky", 1: "Mostly clear", 2: "Partly cloudy", 3: "Overcast",
  45: "Fog", 48: "Fog", 51: "Light drizzle", 53: "Drizzle", 55: "Drizzle",
  61: "Light rain", 63: "Rain", 65: "Heavy rain", 71: "Light snow",
  73: "Snow", 75: "Heavy snow", 80: "Rain showers", 81: "Rain showers",
  82: "Heavy showers", 95: "Thunderstorm", 96: "Thunderstorm", 99: "Thunderstorm",
};
const label = (code: unknown) =>
  LABELS[Number(code)] ?? "Weather unavailable";

// Open-Meteo geocoding is picky: "Puri" and "Puri, Odisha" match, but
// "Puri, Orissa", "Puri Odisha" and "Gulmarg, Kashmir" return nothing.
// So normalise old/alias region names, strip region suffixes from the
// place, and try progressively simpler candidates until one matches.
const REGION_ALIASES: Record<string, string> = {
  orissa: "Odisha",
  kashmir: "Jammu and Kashmir",
  "j&k": "Jammu and Kashmir",
  uttaranchal: "Uttarakhand",
  pondicherry: "Puducherry",
  "andaman and nicobar": "Andaman and Nicobar Islands",
  "national capital territory of delhi": "Delhi",
};
// Region-level places ("Ladakh", "Kerala") don't geocode as towns, so fall
// back to the region's main city. The UI labels weather with the resolved
// placeName, so e.g. Ladakh shows as "Leh, Ladakh, India".
const REGION_MAIN_CITY: Record<string, string> = {
  ladakh: "Leh",
  kashmir: "Srinagar",
  "jammu and kashmir": "Srinagar",
  kerala: "Thiruvananthapuram",
  odisha: "Bhubaneswar",
  maharashtra: "Mumbai",
  "himachal pradesh": "Shimla",
  uttarakhand: "Dehradun",
  rajasthan: "Jaipur",
  goa: "Panjim",
  sikkim: "Gangtok",
  meghalaya: "Shillong",
  "west bengal": "Kolkata",
  "tamil nadu": "Chennai",
  karnataka: "Bengaluru",
  gujarat: "Ahmedabad",
  punjab: "Amritsar",
  haryana: "Gurugram",
  bihar: "Patna",
  assam: "Guwahati",
  "arunachal pradesh": "Itanagar",
  "andhra pradesh": "Visakhapatnam",
  telangana: "Hyderabad",
  "madhya pradesh": "Bhopal",
  "uttar pradesh": "Lucknow",
  chhattisgarh: "Raipur",
  jharkhand: "Ranchi",
  delhi: "New Delhi",
  "andaman and nicobar islands": "Port Blair",
  nagaland: "Kohima",
  tripura: "Agartala",
  puducherry: "Puducherry",
};
const KNOWN_REGIONS = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh",
  "Assam", "Bihar", "Chhattisgarh", "Delhi", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka",
  "Kashmir", "Kerala", "Ladakh", "Madhya Pradesh", "Maharashtra",
  "Meghalaya", "Nagaland", "Odisha", "Orissa", "Puducherry", "Punjab",
  "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
  "Uttar Pradesh", "Uttarakhand", "West Bengal",
];
const GENERIC_SUFFIX =
  /\s+(caves?|waterfalls?|falls|beach|temple|fort|palace|viewpoint|view point|peak|pass|monastery|church|mosque|garden|park|islands?|bugyal)$/i;

type GeoHit = {
  name?: string;
  admin1?: string;
  country?: string;
  country_code?: string;
  latitude: number;
  longitude: number;
  population?: number;
};
type Candidate = { query: string; base: string; strict: boolean };

const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const normalizeRegion = (region: string) =>
  REGION_ALIASES[normalize(region)] ?? region.trim();

const isKnownRegion = (s: string) =>
  KNOWN_REGIONS.some((r) => normalize(r) === normalize(s));

// "Puri Odisha" -> { base: "Puri", region: "Odisha" }
function stripTrailingRegion(place: string): { base: string; region: string } {
  const words = place.trim().split(/\s+/);
  const byLength = [...KNOWN_REGIONS].sort(
    (a, b) => b.split(" ").length - a.split(" ").length,
  );
  for (const region of byLength) {
    const count = region.split(" ").length;
    if (words.length <= count) continue;
    if (normalize(words.slice(-count).join(" ")) === normalize(region)) {
      return { base: words.slice(0, -count).join(" "), region };
    }
  }
  return { base: place.trim(), region: "" };
}

// Region from the param, a ", Region" suffix, a trailing region word, or
// the place itself when it is region-level ("Ladakh", "Kerala").
function effectiveRegion(place: string, region: string): string {
  const parts = place.split(",").map((p) => p.trim()).filter(Boolean);
  const first = stripTrailingRegion(parts[0] ?? place);
  const regionPart = parts.slice(1).find(isKnownRegion) ?? "";
  const placeRegion = isKnownRegion(first.base) ? first.base : "";
  return normalizeRegion(region || first.region || regionPart || placeRegion);
}

function candidates(place: string, region: string): Candidate[] {
  const parts = place.split(",").map((p) => p.trim()).filter(Boolean);
  const first = stripTrailingRegion(parts[0] ?? place);
  const normRegion = effectiveRegion(place, region);
  const placeIsRegion = isKnownRegion(first.base);
  const mainCity = REGION_MAIN_CITY[normalize(normRegion)];
  const others = parts
    .slice(1)
    .filter((p) => !isKnownRegion(p))
    .map((p) => stripTrailingRegion(p).base);

  const out: Candidate[] = [];
  const seen = new Set<string>();
  const push = (base: string, strict: boolean) => {
    const clean = base.trim();
    if (!clean || normalize(clean) === normalize(normRegion)) return;
    const queries = normRegion ? [`${clean}, ${normRegion}`, clean] : [clean];
    for (const query of queries) {
      const key = normalize(query);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ query, base: clean, strict });
    }
  };

  // Region-level place: go straight to its main city (Ladakh -> Leh).
  if (placeIsRegion && mainCity) push(mainCity, true);
  push(first.base, false);
  // "Havana Café, Sissu": the city after the comma geocodes, the café doesn't.
  others.forEach((other) => push(other, false));
  const stripped = first.base.replace(GENERIC_SUFFIX, "").trim();
  if (stripped && stripped !== first.base) push(stripped, true);
  const firstWord = first.base.split(/\s+/)[0] ?? "";
  if (firstWord && firstWord !== first.base) push(firstWord, true);
  // Last resort: region's main city, labelled as such by placeName.
  if (!placeIsRegion && mainCity) push(mainCity, true);
  return out.slice(0, 10);
}

function scoreHit(hit: GeoHit, base: string, normRegion: string) {
  const hitName = normalize(hit.name ?? "");
  const baseName = normalize(base);
  let score = 0;
  if (hitName === baseName) score += 40;
  else if (hitName.startsWith(baseName) || baseName.startsWith(hitName)) score += 10;
  const regionMatch =
    !!normRegion &&
    (normalize(normalizeRegion(hit.admin1 ?? "")) === normalize(normRegion) ||
      normalize(hit.country ?? "") === normalize(normRegion));
  if (regionMatch) score += 50;
  if (hit.country_code === "IN" && isKnownRegion(normRegion)) score += 5;
  score += Math.min(5, Math.log10((hit.population ?? 0) + 1));
  return { score, regionMatch, exact: hitName === baseName };
}

async function geocode(place: string, region: string): Promise<GeoHit | null> {
  const normRegion = effectiveRegion(place, region);
  for (const cand of candidates(place, region)) {
    const q = encodeURIComponent(cand.query);
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${q}&count=10&language=en&format=json`,
      { signal: AbortSignal.timeout(5000), next: { revalidate: 86400 } },
    );
    if (!geoRes.ok) continue;
    const geo = await geoRes.json();
    const results: GeoHit[] = geo?.results ?? [];
    if (!results.length) continue;
    const best = results
      .map((hit) => ({ hit, ...scoreHit(hit, cand.base, normRegion) }))
      .sort((a, b) => b.score - a.score)[0];
    // Fallback candidates (generic suffix / first word stripped) must land
    // in the right region, so "Dayara Bugyal" never becomes Dayara, Telangana.
    if (cand.strict && normRegion && !best.regionMatch) continue;
    if (!best.exact && !best.regionMatch) continue;
    return best.hit;
  }
  return null;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const place = (searchParams.get("place") ?? "").trim().slice(0, 100);
  const region = (searchParams.get("region") ?? "").trim().slice(0, 100);
  if (!place) return NextResponse.json({ error: "place is required" });
  try {
    const hit = await geocode(place, region);
    if (!hit) return NextResponse.json({ error: "Location not found for weather." });
    const fcRes = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${hit.latitude}&longitude=${hit.longitude}` +
        `&current=temperature_2m,weather_code,wind_speed_10m` +
        `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
        `&forecast_days=4&timezone=auto`,
      { signal: AbortSignal.timeout(6000), next: { revalidate: 1800 } },
    );
    if (!fcRes.ok) return NextResponse.json({ error: "Weather service unavailable." });
    const fc = await fcRes.json();
    const days = (fc.daily?.time ?? []).map((date: string, i: number) => ({
      date,
      label: label(fc.daily.weather_code?.[i]),
      min: Math.round(fc.daily.temperature_2m_min?.[i] ?? 0),
      max: Math.round(fc.daily.temperature_2m_max?.[i] ?? 0),
      rain: Math.round(fc.daily.precipitation_probability_max?.[i] ?? 0),
    }));
    return NextResponse.json({
      placeName: [hit.name, hit.admin1, hit.country].filter(Boolean).join(", "),
      current: {
        temp: Math.round(fc.current?.temperature_2m ?? 0),
        label: label(fc.current?.weather_code),
        wind: Math.round(fc.current?.wind_speed_10m ?? 0),
      },
      days,
    });
  } catch {
    return NextResponse.json({ error: "Weather service unavailable." });
  }
}
