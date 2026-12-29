"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, MapPin, Search } from "lucide-react";
import "leaflet/dist/leaflet.css";

export type MapPlace = {
  name: string;
  region: string | null;
  place_type: string | null;
  reel_count: number;
  latitude: number | null;
  longitude: number | null;
  resolved_name?: string | null;
  approx?: boolean;
  example_reel_url?: string | null;
};

type Props = {
  places: MapPlace[];
  total: number;
  loading: boolean;
  busy: boolean;
  onMakeTrip: (place: MapPlace) => void;
};

const TYPE_COLORS: Record<string, string> = {
  waterfall: "#38bdf8",
  beach: "#2dd4bf",
  valley: "#a3e635",
  "viewpoint/peak": "#fbbf24",
  temple: "#fb923c",
  "hotel/stay": "#f472b6",
  "village/town": "#818cf8",
  lake: "#22d3ee",
  fort: "#e879f9",
  café: "#fda4af",
  island: "#34d399",
};

function escapeHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export default function PlacesMap({ places, total, loading, busy, onMakeTrip }: Props) {
  const mapRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const leafletRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const layerRef = useRef<any>(null);
  const filteredRef = useRef(false);
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState("");
  const [type, setType] = useState("");
  const [selected, setSelected] = useState<MapPlace | null>(null);
  const [mapError, setMapError] = useState("");

  const regions = useMemo(
    () =>
      Array.from(new Set(places.map((p) => p.region).filter(Boolean) as string[])).sort(),
    [places],
  );
  const types = useMemo(
    () =>
      Array.from(
        new Set(places.map((p) => p.place_type).filter(Boolean) as string[]),
      ).sort(),
    [places],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return places.filter((p) => {
      if (region && p.region !== region) return false;
      if (type && p.place_type !== type) return false;
      if (
        q &&
        !`${p.name} ${p.region ?? ""} ${p.place_type ?? ""}`.toLowerCase().includes(q)
      )
        return false;
      return true;
    });
  }, [places, query, region, type]);

  const pinned = filtered.filter((p) => p.latitude != null && p.longitude != null);
  const unpinned = filtered.filter((p) => p.latitude == null || p.longitude == null);
  const pinnedTotal = places.filter((p) => p.latitude != null).length;

  // Init map once (Leaflet needs window, so dynamic import client-side).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const L = (await import("leaflet")).default;
        if (cancelled || !mapRef.current || leafletRef.current) return;
        const map = L.map(mapRef.current, { scrollWheelZoom: true });
        // Open zoomed to India, not the world (pins include a few abroad).
        map.fitBounds(
          [
            [6.5, 68],
            [37, 97.5],
          ],
          { paddingTopLeft: [16, 16], paddingBottomRight: [16, 96] },
        );
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 18,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(map);
        layerRef.current = L.layerGroup().addTo(map);
        leafletRef.current = { L, map };
        // Container may have been hidden/animating when created.
        setTimeout(() => {
          map.invalidateSize();
          if (filteredRef.current) return;
          map.fitBounds(
            [
              [6.5, 68],
              [37, 97.5],
            ],
            { paddingTopLeft: [16, 16], paddingBottomRight: [16, 96] },
          );
        }, 250);
      } catch {
        if (!cancelled) setMapError("Map could not load — places are listed below.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Redraw pins when filters/data change.
  useEffect(() => {
    const ctx = leafletRef.current;
    if (!ctx || !layerRef.current) return;
    const { L, map } = ctx;
    layerRef.current.clearLayers();
    const bounds: [number, number][] = [];
    for (const p of pinned) {
      const lat = p.latitude as number;
      const lng = p.longitude as number;
      bounds.push([lat, lng]);
      const color = TYPE_COLORS[p.place_type ?? ""] ?? "#e2e8f0";
      const marker = L.circleMarker([lat, lng], {
        radius: Math.min(11, 5 + Math.sqrt(p.reel_count) * 1.6),
        color: "#060d1f",
        weight: 1.5,
        fillColor: color,
        fillOpacity: 0.92,
      });
      marker.bindPopup(
        `<strong>${escapeHtml(p.name)}</strong><br/>${escapeHtml(
          [p.region, p.place_type].filter(Boolean).join(" · ") || "Saved place",
        )}<br/>${p.reel_count} saved reel${p.reel_count === 1 ? "" : "s"}${
          p.approx ? "<br/><em>Pin at region centre (approx.)</em>" : ""
        }`,
      );
      marker.on("click", () => setSelected(p));
      marker.addTo(layerRef.current);
    }
    map.invalidateSize();
    const isFiltered = Boolean(region || type || query.trim());
    filteredRef.current = isFiltered;
    if (!isFiltered) {
      // Default view: India. Fitting all pins would zoom out to the world
      // because a few saved places are abroad (e.g. New Zealand).
      map.fitBounds(
        [
          [6.5, 68],
          [37, 97.5],
        ],
        { paddingTopLeft: [16, 16], paddingBottomRight: [16, 96] },
      );
    } else if (bounds.length === 1) map.setView(bounds[0], 9);
    else if (bounds.length > 1)
      map.fitBounds(bounds, {
        paddingTopLeft: [28, 28],
        paddingBottomRight: [28, 110],
        maxZoom: 9,
      });
    // Tiles can leave a grey band if container size settled after zoom.
    setTimeout(() => map.invalidateSize(), 200);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [places, query, region, type]);

  const selectClass =
    "glass-input min-w-0 flex-1 rounded-2xl px-3 py-2.5 text-sm [&>option]:text-slate-900";

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-300" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search place on map…"
          aria-label="Search places on map"
          className="glass-input w-full rounded-2xl py-3 pl-10 pr-4 text-sm"
        />
      </div>
      <div className="flex gap-2">
        <select
          value={region}
          onChange={(e) => setRegion(e.target.value)}
          aria-label="Filter by region"
          className={selectClass}
        >
          <option value="">All regions</option>
          {regions.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          aria-label="Filter by place type"
          className={selectClass}
        >
          <option value="">All types</option>
          {types.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      <p className="px-1 text-xs font-medium text-mist/85">
        {loading
          ? "Loading places…"
          : `${pinned.length} of ${total} saved places on map${
              region || type || query
                ? ` (filtered · ${pinnedTotal} pinned in total)`
                : ""
            } · bigger pin = more saved reels · tap a pin`}
      </p>

      {mapError ? (
        <p className="glass-card rounded-3xl px-5 py-8 text-center text-sm text-mist/85">
          {mapError}
        </p>
      ) : (
        <div
          ref={mapRef}
          role="application"
          aria-label="Map of saved trip places"
          className="z-0 h-[420px] w-full overflow-hidden rounded-[1.75rem] border border-white/15 sm:h-[480px]"
        />
      )}

      {selected && (
        <div className="glass-card scroll-mb-28 rounded-3xl p-4 pb-6">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-400/20 text-sky-300">
              <MapPin className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display truncate text-lg text-white">{selected.name}</p>
              <p className="text-xs font-medium text-sky-200">
                {[selected.region, selected.place_type].filter(Boolean).join(" · ") ||
                  "Saved place"}
                {` · ${selected.reel_count} saved reel${selected.reel_count === 1 ? "" : "s"}`}
                {selected.approx ? " · pin at region centre (approx.)" : ""}
              </p>
              {selected.example_reel_url && (
                <a
                  href={selected.example_reel_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-block text-xs font-semibold text-amber-300 underline"
                >
                  Watch a saved reel
                </a>
              )}
            </div>
            <button
              disabled={busy}
              onClick={() => onMakeTrip(selected)}
              className="shrink-0 rounded-xl bg-gradient-to-r from-sky-400 to-indigo-400 px-3.5 py-2 text-xs font-bold text-[#060d1f] disabled:opacity-60"
            >
              {busy ? "Building…" : "Make itinerary"}
            </button>
          </div>
        </div>
      )}

      {!loading && pinned.length === 0 && (
        <p className="glass-card rounded-3xl px-5 py-8 text-center text-sm text-mist/85">
          No mapped places match that filter. Try clearing search or region.
        </p>
      )}

      {unpinned.length > 0 && (
        <details className="glass-card rounded-3xl p-4">
          <summary className="cursor-pointer text-sm font-semibold text-white">
            {unpinned.length} place{unpinned.length === 1 ? "" : "s"} not on the map yet
            (no reliable coordinates)
          </summary>
          <div className="mt-3 space-y-2">
            {unpinned.map((p) => (
              <div key={p.name} className="flex items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-white">{p.name}</span>
                  <span className="block text-xs text-mist/85">
                    {[p.region, p.place_type].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <button
                  disabled={busy}
                  onClick={() => onMakeTrip(p)}
                  className="shrink-0 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60"
                >
                  Make trip
                </button>
              </div>
            ))}
          </div>
        </details>
      )}

      {loading && (
        <p className="flex items-center gap-2 px-1 text-sm text-mist/85">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading map places…
        </p>
      )}
    </div>
  );
}
