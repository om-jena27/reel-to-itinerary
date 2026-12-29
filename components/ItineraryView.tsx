"use client";

import { useEffect, useState } from "react";
import {
  MapPin,
  Sparkles,
  Wallet,
  Calendar,
  ExternalLink,
  Navigation,
  Compass,
  Lightbulb,
  Globe,
  Copy,
  Check,
  Printer,
  Clock,
  ArrowRight,
  Link2,
  Share2,
  MessageCircle,
  CloudSun,
} from "lucide-react";

export type Itinerary = {
  summary: string;
  bestTime: string;
  howToReach: string[];
  days: { title: string; stops: { time: string; what: string; why: string }[] }[];
  nearby: { name: string; note: string }[];
  budget: {
    low: number;
    high: number;
    currency: string;
    notes: string;
    breakdown?: { stay: number; food: number; transport: number; activities: number };
  };
  tips: string[];
  mapsQuery: string;
};

export type Trip = {
  id: string;
  place: string;
  region: string;
  country: string;
  confidence: number | null;
  clues: string[];
  coverDataUrl: string | null;
  sourceUrl: string | null;
  days: number;
  startCity: string;
  budgetInr?: number | null;
  createdAt: string;
  itinerary: Itinerary;
  sources: { title: string; url: string }[];
  matchedReels: { name: string; region: string; creator: string; url: string }[];
};

const money = (n: number, c: string) =>
  `${c === "INR" ? "₹" : c + " "}${Math.round(n).toLocaleString("en-IN")}`;

export default function ItineraryView({ trip }: { trip: Trip }) {
  const p = trip.itinerary;
  const [copied, setCopied] = useState(false);
  const [coverOk, setCoverOk] = useState(Boolean(trip.coverDataUrl));
  const [linkCopied, setLinkCopied] = useState(false);
  const [weather, setWeather] = useState<{
    placeName?: string;
    current?: { temp: number; label: string; wind: number };
    days?: { date: string; label: string; min: number; max: number; rain: number }[];
    error?: string;
  } | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/weather?place=${encodeURIComponent(trip.place)}&region=${encodeURIComponent(trip.region)}`)
      .then((r) => r.json())
      .then((d) => { if (alive) setWeather(d); })
      .catch(() => { if (alive) setWeather({ error: "Weather unavailable right now." }); });
    return () => { alive = false; };
  }, [trip.place, trip.region]);

  const shareLink = () => {
    const slim = { ...trip, coverDataUrl: null };
    const bytes = new TextEncoder().encode(JSON.stringify(slim));
    let bin = "";
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    const encoded = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const origin = typeof window !== "undefined" ? window.location.origin + window.location.pathname : "";
    return `${origin}?trip=${encoded}`;
  };
  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareLink());
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2200);
    } catch { /* ignore clipboard failures */ }
  };
  const whatsappHref = () =>
    `https://wa.me/?text=${encodeURIComponent(
      `${trip.place} — ${trip.days} day trip from ${trip.startCity}. See my itinerary: ${shareLink()}`,
    )}`;

  const handleCopy = async () => {
    const lines = [
      `${trip.place}${trip.region ? `, ${trip.region}` : ""}${trip.country ? `, ${trip.country}` : ""}`,
      `${trip.days} days from ${trip.startCity} · Est. Budget: ${money(p.budget.low, p.budget.currency)}–${money(p.budget.high, p.budget.currency)}`,
      `Best time: ${p.bestTime}`,
      "",
      p.summary,
      "",
      "How to reach:",
      ...p.howToReach.map((h) => `- ${h}`),
      "",
      ...p.days.flatMap((d, idx) => [
        `DAY ${idx + 1}: ${d.title}`,
        ...d.stops.map((s) => `  [${s.time}] ${s.what} — ${s.why}`),
        "",
      ]),
      p.tips.length ? "Tips:\n" + p.tips.map((t) => `- ${t}`).join("\n") : "",
    ]
      .filter(Boolean)
      .join("\n");

    try {
      await navigator.clipboard.writeText(lines);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      /* ignore clipboard failures */
    }
  };

  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    p.mapsQuery || `${trip.place} ${trip.region}`,
  )}`;

  const confidencePct =
    trip.confidence != null ? Math.round(trip.confidence * 100) : null;

  return (
    <article className="animate-fade-up space-y-6">
      {/* Hero Banner */}
      <div className="glass-panel overflow-hidden rounded-[2rem]">
        {trip.coverDataUrl && coverOk ? (
          <div className="relative h-64 w-full sm:h-72">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={trip.coverDataUrl}
              alt={trip.place}
              onError={() => setCoverOk(false)}
              className="h-full w-full bg-slate-800 object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#070a14] via-[#070a14]/45 to-transparent" />
            <div className="absolute left-4 right-4 top-4 flex items-center justify-between gap-2">
              {confidencePct != null && (
                <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-emerald-200">
                  <Sparkles className="h-3.5 w-3.5 text-marigold" />
                  {confidencePct}% match{confidencePct < 60 ? " · low confidence, please verify" : ""}
                </span>
              )}
              <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-mist/90">
                <Calendar className="h-3.5 w-3.5 text-cyanGlass" />
                {trip.days} {trip.days === 1 ? "day" : "days"} · from {trip.startCity}
              </span>
            </div>
            <div className="absolute bottom-5 left-5 right-5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-marigold">
                <MapPin className="h-3.5 w-3.5" />
                {[trip.region, trip.country].filter(Boolean).join(", ") || "Destination"}
              </div>
              <h2 className="font-display mt-1 text-3xl leading-tight text-white sm:text-4xl">
                {trip.place}
              </h2>
            </div>
          </div>
        ) : (
          <div className="relative bg-gradient-to-br from-sky-900 via-indigo-950 to-teal-950 p-6 pb-6 sm:p-8 sm:pb-8">
            <div className="flex flex-wrap items-center gap-2">
              <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider text-marigold">
                <MapPin className="h-3.5 w-3.5" />
                {[trip.region, trip.country].filter(Boolean).join(", ") || "Destination"}
              </span>
              {confidencePct != null && (
                <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-emerald-200">
                  <Sparkles className="h-3.5 w-3.5 text-marigold" />
                  {confidencePct}% match{confidencePct < 60 ? " · low confidence, please verify" : ""}
                </span>
              )}
              <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-mist/85">
                <Calendar className="h-3.5 w-3.5 text-cyanGlass" />
                {trip.days} {trip.days === 1 ? "day" : "days"} from {trip.startCity}
              </span>
            </div>
            <h2 className="font-display mt-4 text-3xl leading-tight text-white sm:text-4xl">
              {trip.place}
            </h2>
          </div>
        )}

        <div className="space-y-4 p-5 sm:p-6">
          <p className="text-sm leading-relaxed text-mist/85 sm:text-[15px]">
            {p.summary}
          </p>

          {trip.clues.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-semibold text-mist/90">
                Identified via:
              </span>
              {trip.clues.map((clue, i) => (
                <span
                  key={i}
                  className="rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-0.5 text-xs text-mist/90"
                >
                  {clue}
                </span>
              ))}
            </div>
          )}

          {/* Action bar */}
          <div className="no-print flex flex-wrap items-center gap-2 pt-1">
            <a
              href={mapsHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-indigo-400 px-4 py-2 text-xs font-bold text-[#060d1f] shadow-glass-glow transition hover:brightness-110"
            >
              <Navigation className="h-3.5 w-3.5" />
              Open in Google Maps
              <ExternalLink className="h-3 w-3" />
            </a>
            <button
              onClick={handleCopy}
              className="glass-pill inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-mist/90"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emeraldGlass" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy plan
                </>
              )}
            </button>
            <button
              onClick={() => window.print()}
              className="glass-pill inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-mist/90"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / PDF
            </button>
            <button
              onClick={handleCopyLink}
              className="glass-pill inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-mist/90"
            >
              {linkCopied ? (
                <><Check className="h-3.5 w-3.5 text-emeraldGlass" /> Link copied!</>
              ) : (
                <><Share2 className="h-3.5 w-3.5" /> Copy share link</>
              )}
            </button>
            <a
              href={whatsappHref()}
              target="_blank"
              rel="noreferrer"
              className="glass-pill inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-mist/90"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp
            </a>
            {trip.sourceUrl && (
              <a
                href={trip.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="glass-pill inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-mist/80"
              >
                <Link2 className="h-3.5 w-3.5" />
                Original reel
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Bento Info Grid */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="glass-budget-card rounded-3xl p-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-marigold">
            <Wallet className="h-4 w-4" />
            Estimated Budget
          </div>
          <p className="mt-2 text-2xl font-extrabold tracking-tight text-white">
            {money(p.budget.low, p.budget.currency)}–
            {money(p.budget.high, p.budget.currency)}
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-mist/80">
            {p.budget.notes}
          </p>
          {(() => {
            const mid = (p.budget.low + p.budget.high) / 2;
            const b = p.budget.breakdown ?? {
              stay: mid * 0.35, food: mid * 0.25,
              transport: mid * 0.25, activities: mid * 0.15,
            };
            const rows: [string, number][] = [
              ["Stay", b.stay], ["Food", b.food],
              ["Transport", b.transport], ["Activities", b.activities],
            ];
            const total = rows.reduce((s, [, v]) => s + v, 0);
            return (
              <div className="mt-3 space-y-1.5 border-t border-white/15 pt-3 text-xs">
                {rows.map(([label, v]) => (
                  <div key={label} className="flex items-center justify-between text-mist/85">
                    <span>{label}</span>
                    <span className="font-semibold text-white">{money(v, p.budget.currency)}</span>
                  </div>
                ))}
                <div className="flex items-center justify-between border-t border-white/15 pt-1.5 font-bold text-white">
                  <span>Breakup total (estimate)</span>
                  <span>{money(total, p.budget.currency)}</span>
                </div>
                {trip.budgetInr ? (
                  <p className={total <= trip.budgetInr ? "font-semibold text-emerald-300" : "font-semibold text-amber-300"}>
                    {total <= trip.budgetInr
                      ? `Under your ${money(trip.budgetInr, "INR")} budget`
                      : `Over your ${money(trip.budgetInr, "INR")} budget by about ${money(total - trip.budgetInr, "INR")} — try fewer days or budget stay/food`}
                  </p>
                ) : null}
              </div>
            );
          })()}
        </div>

        <div className="glass-card rounded-3xl p-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyanGlass">
            <Calendar className="h-4 w-4" />
            Best Time to Visit
          </div>
          <p className="mt-2 text-base font-semibold leading-snug text-white">
            {p.bestTime}
          </p>
          <p className="mt-2 text-xs text-mist/80">
            Starting from <span className="font-semibold text-mist/85">{trip.startCity}</span> · {trip.days}-day route
          </p>
        </div>
      </div>

      {/* Weather + best season */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6">
        <h3 className="font-display flex items-center gap-2.5 text-2xl text-white">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyanGlass/15 text-cyanGlass">
            <CloudSun className="h-4 w-4" />
          </span>
          Weather now
        </h3>
        {weather?.current ? (
          <>
            <p className="mt-3 text-sm text-mist/85">
              {weather.placeName ? `${weather.placeName}: ` : ""}
              <span className="font-bold text-white">{weather.current.temp}°C</span>, {weather.current.label.toLowerCase()}, wind {weather.current.wind} km/h.
            </p>
            {weather.days && weather.days.length > 0 && (
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {weather.days.map((d) => (
                  <div key={d.date} className="glass-card rounded-2xl p-3 text-xs">
                    <p className="font-bold text-white">{d.date.slice(5)}</p>
                    <p className="mt-1 text-mist/85">{d.label}</p>
                    <p className="mt-1 text-mist/85">{d.min}–{d.max}°C · rain {d.rain}%</p>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <p className="mt-3 text-sm text-mist/85">
            {weather?.error ?? "Loading weather…"}
          </p>
        )}
        <p className="mt-3 text-xs text-mist/80">
          Best season (estimate, verify before booking): {p.bestTime}
        </p>
      </section>

      {/* How to Reach */}
      {p.howToReach.length > 0 && (
        <section className="glass-panel rounded-3xl p-5 sm:p-6">
          <h3 className="font-display flex items-center gap-2.5 text-2xl text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emeraldGlass/15 text-emeraldGlass">
              <Compass className="h-4 w-4" />
            </span>
            How to reach from {trip.startCity}
          </h3>
          <ul className="mt-4 space-y-2.5">
            {p.howToReach.map((line, i) => (
              <li
                key={i}
                className="flex items-start gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 text-sm leading-relaxed text-mist/85"
              >
                <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-marigold" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Day-wise Plan */}
      <section className="space-y-4">
        <div className="flex items-center justify-between px-1">
          <h3 className="font-display text-2xl text-white sm:text-3xl">
            Day-wise plan
          </h3>
          <span className="glass-pill rounded-full px-3 py-1 text-xs font-semibold text-mist/90">
            {p.days.length} {p.days.length === 1 ? "day" : "days"}
          </span>
        </div>

        <div className="space-y-4">
          {p.days.map((day, i) => (
            <div key={i} className="glass-panel overflow-hidden rounded-3xl">
              <div className="flex flex-wrap items-center gap-3 border-b border-white/10 bg-white/[0.04] px-5 py-4">
                <span className="rounded-full bg-gradient-to-r from-sky-400 to-indigo-400 px-3 py-0.5 text-xs font-extrabold tracking-wide text-[#060d1f]">
                  DAY {i + 1}
                </span>
                <h4 className="font-display text-xl text-white">{day.title}</h4>
              </div>

              <ol className="relative space-y-1 p-4 sm:p-5">
                {/* Vertical timeline spine */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-8 left-[2.05rem] top-8 w-px bg-gradient-to-b from-marigold/50 via-white/15 to-transparent sm:left-[2.3rem]"
                />
                {day.stops.map((s, j) => (
                  <li
                    key={j}
                    className="relative flex gap-4 rounded-2xl p-2.5 transition hover:bg-white/[0.04]"
                  >
                    <span className="relative z-10 mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-sky-400/50 bg-[#0d1326] text-[10px] font-bold text-sky-300 shadow-md">
                      {j + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[11px] font-semibold text-marigold">
                          <Clock className="h-3 w-3" />
                          {s.time}
                        </span>
                        <span className="font-semibold text-white">
                          {s.what}
                        </span>
                      </div>
                      <p className="mt-1 text-sm leading-relaxed text-mist/90">
                        {s.why}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </section>

      {/* Nearby Spots */}
      {p.nearby.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-display px-1 text-2xl text-white">
            Nearby, worth adding
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {p.nearby.map((n, i) => (
              <div key={i} className="glass-card rounded-2xl p-4">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-white">{n.name}</span>
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emeraldGlass/80" />
                </div>
                <p className="mt-1 text-sm leading-relaxed text-mist/85">
                  {n.note}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Before you go */}
      {p.tips.length > 0 && (
        <section className="glass-panel rounded-3xl p-5 sm:p-6">
          <h3 className="font-display flex items-center gap-2.5 text-2xl text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-marigold/15 text-marigold">
              <Lightbulb className="h-4 w-4" />
            </span>
            Before you go
          </h3>
          <ul className="mt-4 space-y-2">
            {p.tips.map((t, i) => (
              <li
                key={i}
                className="flex items-start gap-2.5 text-sm leading-relaxed text-mist/80"
              >
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-marigold" />
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Sources checked */}
      {trip.sources.length > 0 && (
        <section className="glass-card rounded-2xl p-4 sm:p-5">
          <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-mist/80">
            <Globe className="h-3.5 w-3.5" />
            Sources checked
          </h3>
          <ul className="mt-3 flex flex-wrap gap-2">
            {trip.sources.map((s, i) => (
              <li key={i}>
                <a
                  href={s.url}
                  target="_blank"
                  rel="noreferrer"
                  className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-sky-200 hover:text-white"
                >
                  <span className="max-w-[220px] truncate">{s.title}</span>
                  <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
