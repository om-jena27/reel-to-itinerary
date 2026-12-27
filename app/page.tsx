"use client";

import { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  Compass,
  Link2,
  Upload,
  X,
  MapPin,
  Minus,
  Plus,
  ChevronRight,
  ChevronLeft,
  Trash2,
  Check,
  Loader2,
  AlertCircle,
  Calendar,
  Navigation,
} from "lucide-react";
import ItineraryView, { type Trip } from "@/components/ItineraryView";

type Identification = {
  place: string;
  region: string;
  country: string;
  confidence: number;
  clues: string[];
  alternatives: { place: string; region: string; why: string }[];
};

const STEPS = [
  "Opening your link and grabbing the cover frame…",
  "Reading the photo — railings, signboards, landscape…",
  "Identifying landmarks and location details…",
  "Checking how to reach, best season, nearby spots…",
  "Writing your day-wise plan and budget…",
];

const QUICK_REGIONS = [
  "Odisha",
  "Maharashtra",
  "Kerala",
  "Kashmir",
  "Uttarakhand",
  "Himachal Pradesh",
];

const QUICK_CITIES = ["Cuttack", "Bhubaneswar", "Kolkata", "Mumbai", "Delhi"];

export default function Home() {
  const [tab, setTab] = useState<"make" | "trips">("make");
  const [url, setUrl] = useState("");
  const [hint, setHint] = useState("");
  const [days, setDays] = useState(2);
  const [startCity, setStartCity] = useState("Cuttack");
  const [photo, setPhoto] = useState<{
    b64: string;
    mime: string;
    preview: string;
    name?: string;
  } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<{
    id: Identification;
    coverDataUrl: string | null;
  } | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [selected, setSelected] = useState<Trip | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      setTrips(JSON.parse(localStorage.getItem("trips") ?? "[]"));
    } catch {
      /* ignore */
    }
  }, []);

  const saveTrip = (trip: Trip) => {
    const next = [trip, ...trips];
    setTrips(next);
    try {
      localStorage.setItem("trips", JSON.stringify(next));
    } catch {
      /* ignore quota errors */
    }
    setSelected(trip);
    setTab("trips");
  };

  const deleteTrip = (id: string) => {
    const next = trips.filter((t) => t.id !== id);
    setTrips(next);
    try {
      localStorage.setItem("trips", JSON.stringify(next));
    } catch {
      /* ignore */
    }
    setSelected(null);
  };

  const compressImage = (
    file: File,
  ): Promise<{ b64: string; mime: string; preview: string }> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Could not read image."));
      reader.onload = () => {
        const dataUrl = String(reader.result);
        const img = new Image();
        img.onerror = () => {
          resolve({
            b64: dataUrl.split(",")[1] ?? "",
            mime: file.type || "image/jpeg",
            preview: dataUrl,
          });
        };
        img.onload = () => {
          const maxDim = 1280;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const scale = maxDim / Math.max(width, height);
            width = Math.round(width * scale);
            height = Math.round(height * scale);
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve({
              b64: dataUrl.split(",")[1] ?? "",
              mime: file.type || "image/jpeg",
              preview: dataUrl,
            });
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL("image/jpeg", 0.82);
          resolve({
            b64: compressed.split(",")[1] ?? "",
            mime: "image/jpeg",
            preview: compressed,
          });
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (
      file.type !== "image/jpeg" &&
      file.type !== "image/png" &&
      file.type !== "image/webp"
    ) {
      setError("Please upload a JPG, PNG, or WebP photo/screenshot.");
      return;
    }
    try {
      const result = await compressImage(file);
      if (result.b64.length > 5_500_000) {
        setError(
          "That image is still too large after compression. Try a smaller screenshot.",
        );
        return;
      }
      setPhoto({ ...result, name: file.name });
      setError("");
    } catch {
      setError("Could not process that photo. Please try another screenshot.");
    }
  };

  async function buildItinerary(
    place: string,
    region: string,
    id: Identification,
    coverDataUrl: string | null,
  ) {
    setStep(3);
    const stepTimer = setTimeout(() => setStep(4), 3500);
    try {
      const res = await fetch("/api/itinerary", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          place,
          region,
          country: id.country,
          days,
          startCity,
        }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(data.error ?? "Itinerary generation failed.");
      saveTrip({
        id: String(Date.now()),
        place,
        region,
        country: id.country,
        confidence: id.confidence,
        clues: id.clues,
        coverDataUrl,
        sourceUrl: url || null,
        days,
        startCity,
        createdAt: new Date().toISOString(),
        itinerary: data.itinerary,
        sources: data.sources ?? [],
        matchedReels: [],
      });
    } finally {
      clearTimeout(stepTimer);
    }
  }

  async function submit() {
    if (!photo && !url.trim() && !hint.trim()) {
      setError(
        "Paste a reel/photo link, upload a photo, or type a place hint first.",
      );
      return;
    }
    setBusy(true);
    setError("");
    setConfirm(null);
    setStep(0);
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, 2)), 4200);
    try {
      const res = await fetch("/api/identify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          url: photo ? "" : url.trim(),
          hint: hint.trim(),
          imageBase64: photo?.b64 ?? null,
          imageMime: photo?.mime,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Identification failed.");
      const id: Identification = data.identification;
      if (!id.place || id.confidence < 0.2) {
        setError(
          "Couldn't identify that place confidently. Add a hint or a clearer screenshot.",
        );
      } else if (id.confidence < 0.55) {
        setConfirm({ id, coverDataUrl: data.coverDataUrl });
      } else {
        await buildItinerary(id.place, id.region, id, data.coverDataUrl);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      clearInterval(timer);
      setBusy(false);
    }
  }

  async function pick(place: string, region: string) {
    if (!confirm) return;
    setBusy(true);
    setError("");
    try {
      await buildItinerary(place, region, confirm.id, confirm.coverDataUrl);
      setConfirm(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-32 pt-6 sm:px-6 sm:pt-10">
      {/* Top floating brand bar */}
      <div className="no-print mb-6 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-400 text-[#060d1f] shadow-glass-glow">
            <Compass className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-extrabold tracking-tight text-white">
              Reel <span className="text-marigold">→</span> Itinerary
            </p>
            <p className="text-[11px] font-medium text-mist/50">
              AI Vision Travel Planner
            </p>
          </div>
        </div>
      </div>

      {/* MAKE TAB */}
      {tab === "make" && (
        <div className="animate-fade-up space-y-5">
          {/* Hero Glass Header */}
          <header className="glass-panel relative overflow-hidden rounded-[2rem] p-6 sm:p-8">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-sky-400/20 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-20 -left-16 h-48 w-48 rounded-full bg-indigo-400/20 blur-3xl"
            />

            <div className="relative">
              <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-marigold">
                <Sparkles className="h-3.5 w-3.5" />
                Free AI Travel Planner · No login required
              </span>

              <h1 className="font-display mt-4 max-w-xl text-4xl leading-[1.12] tracking-tight text-white sm:text-5xl">
                That saved reel?{" "}
                <span className="bg-gradient-to-r from-sky-300 via-indigo-200 to-teal-200 bg-clip-text text-transparent">
                  Let&apos;s make it a real trip.
                </span>
              </h1>

              <p className="mt-3 max-w-lg text-sm leading-relaxed text-mist/75 sm:text-[15px]">
                Paste an Instagram reel, YouTube video, or photo link — or drop
                a screenshot. I&apos;ll identify the exact spot and craft a
                grounded day-wise plan with budget and Maps links.
              </p>

              {/* Quick region chips (no internal counts exposed) */}
              <div className="mt-5 flex flex-wrap gap-2">
                {QUICK_REGIONS.map((region) => {
                  const isPicked = hint.toLowerCase() === region.toLowerCase();
                  return (
                    <button
                      key={region}
                      onClick={() => setHint(region)}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        isPicked
                          ? "glass-pill-active"
                          : "glass-pill text-mist/80 hover:text-white"
                      }`}
                    >
                      {region}
                    </button>
                  );
                })}
              </div>
            </div>
          </header>

          {/* Main Form Glass Card */}
          <section className="glass-panel rounded-[2rem] p-5 sm:p-7">
            {/* Link Input */}
            <div>
              <label
                htmlFor="url"
                className="flex items-center gap-2 text-sm font-semibold text-white"
              >
                <Link2 className="h-4 w-4 text-marigold" />
                Reel / video / photo link
              </label>
              <div className="relative mt-2">
                <input
                  id="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://www.instagram.com/reel/…"
                  inputMode="url"
                  className="glass-input w-full rounded-2xl px-4 py-3.5 pr-10 text-sm"
                />
                {url && (
                  <button
                    aria-label="Clear link"
                    onClick={() => setUrl("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-mist/45 hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Divider */}
            <div className="my-5 flex items-center gap-3 text-[11px] font-bold uppercase tracking-widest text-mist/40">
              <span className="h-px flex-1 bg-gradient-to-r from-transparent via-white/15 to-white/15" />
              or drop a screenshot
              <span className="h-px flex-1 bg-gradient-to-l from-transparent via-white/15 to-white/15" />
            </div>

            {/* Photo Upload Zone */}
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              aria-label="Upload a photo of the place"
              onChange={(e) => onFile(e.target.files?.[0])}
            />
            {photo ? (
              <div className="glass-card flex items-center gap-4 rounded-2xl p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.preview}
                  alt="Uploaded place"
                  className="h-20 w-20 rounded-xl border border-white/15 object-cover shadow-md"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">
                    {photo.name ?? "Screenshot attached"}
                  </p>
                  <p className="mt-0.5 text-xs text-emeraldGlass">
                    Ready for vision identification
                  </p>
                </div>
                <button
                  onClick={() => setPhoto(null)}
                  className="glass-pill inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-coral hover:bg-coral/20"
                >
                  <X className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  onFile(e.dataTransfer.files?.[0]);
                }}
                className={`group flex w-full flex-col items-center justify-center rounded-2xl border border-dashed px-4 py-7 text-center transition ${
                  dragging
                    ? "border-marigold bg-marigold/10"
                    : "border-white/20 bg-white/[0.03] hover:border-marigold/50 hover:bg-white/[0.06]"
                }`}
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/[0.08] text-marigold transition group-hover:scale-105 group-hover:bg-marigold/20">
                  <Upload className="h-5 w-5" />
                </span>
                <span className="mt-3 text-sm font-semibold text-white">
                  Tap or drag a reel screenshot here
                </span>
                <span className="mt-1 text-xs text-mist/50">
                  JPG, PNG, or WebP · Auto-compressed · Works for private reels
                </span>
              </button>
            )}

            {/* Hint */}
            <div className="mt-5">
              <label
                htmlFor="hint"
                className="flex items-center gap-2 text-sm font-semibold text-white"
              >
                <MapPin className="h-4 w-4 text-emeraldGlass" />
                Hint{" "}
                <span className="text-xs font-normal text-mist/45">
                  (optional — helps narrow it down)
                </span>
              </label>
              <input
                id="hint"
                value={hint}
                onChange={(e) => setHint(e.target.value)}
                placeholder="e.g. waterfall near Keonjhar, Odisha"
                className="glass-input mt-2 w-full rounded-2xl px-4 py-3 text-sm"
              />
            </div>

            {/* Trip length & Start city */}
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="glass-card rounded-2xl p-3.5">
                <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-mist/60">
                  <Calendar className="h-3.5 w-3.5 text-cyanGlass" />
                  Trip length
                </span>
                <div className="mt-2.5 flex items-center justify-between">
                  <button
                    aria-label="Fewer days"
                    onClick={() => setDays(Math.max(1, days - 1))}
                    className="glass-pill flex h-10 w-10 items-center justify-center rounded-xl text-white active:scale-95"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <div className="text-center">
                    <span className="text-xl font-extrabold text-white">
                      {days}
                    </span>
                    <span className="ml-1.5 text-xs font-semibold text-mist/60">
                      {days === 1 ? "day" : "days"}
                    </span>
                  </div>
                  <button
                    aria-label="More days"
                    onClick={() => setDays(Math.min(7, days + 1))}
                    className="glass-pill flex h-10 w-10 items-center justify-center rounded-xl text-white active:scale-95"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="glass-card rounded-2xl p-3.5">
                <label
                  htmlFor="start"
                  className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-mist/60"
                >
                  <Navigation className="h-3.5 w-3.5 text-marigold" />
                  Starting from
                </label>
                <input
                  id="start"
                  value={startCity}
                  onChange={(e) => setStartCity(e.target.value)}
                  className="glass-input mt-2 w-full rounded-xl px-3 py-2 text-sm font-semibold"
                />
                <div className="mt-2 flex flex-wrap gap-1">
                  {QUICK_CITIES.map((city) => (
                    <button
                      key={city}
                      type="button"
                      onClick={() => setStartCity(city)}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition ${
                        startCity === city
                          ? "bg-sky-400/25 text-sky-200"
                          : "bg-white/[0.06] text-mist/50 hover:text-white"
                      }`}
                    >
                      {city}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Error Alert */}
            {error && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-2xl border border-coral/35 bg-coral/15 px-4 py-3 text-sm text-rose-100 backdrop-blur-md"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-coral" />
                <span>{error}</span>
              </div>
            )}

            {/* Primary CTA */}
            <button
              onClick={submit}
              disabled={busy}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-400 via-blue-400 to-indigo-400 py-4 text-sm font-extrabold tracking-wide text-[#060d1f] shadow-glass-glow transition hover:scale-[1.01] hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 sm:text-[15px]"
            >
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Building your itinerary…
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Identify place &amp; make my itinerary
                </>
              )}
            </button>

            {/* Animated AI Stepper */}
            {busy && (
              <div
                role="status"
                className="mt-5 space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-4"
              >
                {STEPS.map((label, idx) => {
                  const done = idx < step;
                  const active = idx === step;
                  return (
                    <div
                      key={label}
                      className={`flex items-center gap-2.5 text-xs transition ${
                        done
                          ? "text-emeraldGlass"
                          : active
                            ? "font-semibold text-white"
                            : "text-mist/35"
                      }`}
                    >
                      {done ? (
                        <Check className="h-3.5 w-3.5 shrink-0" />
                      ) : active ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-marigold" />
                      ) : (
                        <span className="mx-1 h-1.5 w-1.5 shrink-0 rounded-full bg-white/25" />
                      )}
                      <span>{label}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Low-confidence confirmation picker */}
          {confirm && (
            <section className="glass-panel animate-fade-up rounded-[2rem] p-5 sm:p-6">
              <h2 className="font-display text-2xl text-white">
                Is this the place?
              </h2>
              <p className="mt-1 text-sm text-mist/65">
                I have a strong hunch, pick the right spot to generate your
                plan:
              </p>
              {confirm.coverDataUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={confirm.coverDataUrl}
                  alt="Cover frame"
                  className="mt-4 h-48 w-full rounded-2xl border border-white/15 object-cover"
                />
              )}
              <div className="mt-4 space-y-2.5">
                <button
                  disabled={busy}
                  onClick={() => pick(confirm.id.place, confirm.id.region)}
                  className="glass-budget-card w-full rounded-2xl px-4 py-3.5 text-left transition hover:brightness-110 disabled:opacity-60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white">
                      {confirm.id.place}
                    </span>
                    <span className="rounded-full bg-sky-400/20 px-2.5 py-0.5 text-xs font-bold text-sky-200">
                      {Math.round(confirm.id.confidence * 100)}% sure
                    </span>
                  </div>
                  <span className="mt-1 block text-xs text-mist/75">
                    {confirm.id.region}
                    {confirm.id.clues.length
                      ? ` · ${confirm.id.clues.join(", ")}`
                      : ""}
                  </span>
                </button>
                {confirm.id.alternatives.map((a) => (
                  <button
                    key={a.place}
                    disabled={busy}
                    onClick={() => pick(a.place, a.region)}
                    className="glass-card w-full rounded-2xl px-4 py-3 text-left disabled:opacity-60"
                  >
                    <span className="block font-semibold text-white">
                      {a.place}
                    </span>
                    <span className="mt-0.5 block text-xs text-mist/60">
                      {a.region} · {a.why}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* MY TRIPS TAB */}
      {tab === "trips" && (
        <div className="animate-fade-up space-y-5">
          {selected ? (
            <>
              <button
                onClick={() => setSelected(null)}
                className="no-print glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-mist/90"
              >
                <ChevronLeft className="h-4 w-4" />
                All trips
              </button>
              <ItineraryView trip={selected} />
              <div className="no-print pt-2">
                <button
                  onClick={() => deleteTrip(selected.id)}
                  className="glass-pill inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-semibold text-coral hover:bg-coral/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete this trip
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="glass-panel rounded-[2rem] p-6">
                <h1 className="font-display text-3xl text-white sm:text-4xl">
                  My trips
                </h1>
                <p className="mt-1.5 text-sm text-mist/65">
                  {trips.length === 0
                    ? "Your generated itineraries will be saved right here in your browser."
                    : `${trips.length} saved ${trips.length === 1 ? "itinerary" : "itineraries"} ready to explore.`}
                </p>
              </div>

              {trips.length === 0 ? (
                <div className="glass-card flex flex-col items-center rounded-[2rem] px-6 py-12 text-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/[0.08] text-marigold">
                    <Compass className="h-7 w-7" />
                  </span>
                  <h2 className="font-display mt-4 text-2xl text-white">
                    No itineraries yet
                  </h2>
                  <p className="mt-2 max-w-sm text-sm text-mist/60">
                    Paste your first Instagram reel or drop a travel photo to
                    generate a personalized route.
                  </p>
                  <button
                    onClick={() => setTab("make")}
                    className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-sky-400 to-indigo-400 px-5 py-2.5 text-sm font-bold text-[#060d1f] shadow-glass-glow transition hover:brightness-110"
                  >
                    <Sparkles className="h-4 w-4" />
                    Make your first trip
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {trips.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setSelected(t)}
                      className="glass-card group flex w-full items-center gap-4 rounded-3xl p-3.5 text-left hover:-translate-y-0.5"
                    >
                      {t.coverDataUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={t.coverDataUrl}
                          alt=""
                          className="h-20 w-16 shrink-0 rounded-2xl border border-white/15 object-cover"
                        />
                      ) : (
                        <span className="flex h-20 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400/20 to-indigo-400/20 text-sky-300">
                          <MapPin className="h-6 w-6" />
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="font-display block truncate text-xl text-white">
                          {t.place}
                        </span>
                        <span className="mt-0.5 block text-xs font-medium text-marigold/90">
                          {t.region || t.country} · {t.days}{" "}
                          {t.days === 1 ? "day" : "days"} from {t.startCity}
                        </span>
                        <span className="mt-1 block truncate text-xs text-mist/60">
                          {t.itinerary.summary}
                        </span>
                      </span>
                      <ChevronRight className="h-5 w-5 shrink-0 text-mist/35 transition group-hover:translate-x-0.5 group-hover:text-marigold" />
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Public privacy footer */}
      <footer className="no-print mt-10 text-center text-[11px] text-mist/40">
        No account required · Trips save privately in your browser · AI
        estimates should be verified before booking
      </footer>

      {/* Floating Glass Bottom Navigation Dock */}
      <nav
        aria-label="Main"
        className="no-print fixed inset-x-0 bottom-4 z-40 px-4 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="glass-nav mx-auto grid max-w-xs grid-cols-2 gap-1 rounded-full p-1.5">
          {(
            [
              ["make", "Make", Sparkles],
              ["trips", "My trips", Compass],
            ] as const
          ).map(([key, label, Icon]) => {
            const active = tab === key;
            return (
              <button
                key={key}
                aria-pressed={active}
                onClick={() => {
                  setTab(key);
                  if (key === "trips") setSelected(null);
                }}
                className={`relative flex items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-bold transition ${
                  active
                    ? "bg-gradient-to-r from-sky-400 to-indigo-400 text-[#060d1f] shadow-glass-glow"
                    : "text-mist/65 hover:bg-white/[0.06] hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
                {key === "trips" && trips.length > 0 && !active && (
                  <span className="ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-white/15 px-1 text-[10px] text-white">
                    {trips.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </main>
  );
}
