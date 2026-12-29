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

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const place = (searchParams.get("place") ?? "").trim().slice(0, 100);
  const region = (searchParams.get("region") ?? "").trim().slice(0, 100);
  if (!place) return NextResponse.json({ error: "place is required" });
  try {
    const q = encodeURIComponent(region ? `${place}, ${region}` : place);
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${q}&count=1&language=en&format=json`,
      { signal: AbortSignal.timeout(6000), next: { revalidate: 86400 } },
    );
    const geo = geoRes.ok ? await geoRes.json() : null;
    const hit = geo?.results?.[0];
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
