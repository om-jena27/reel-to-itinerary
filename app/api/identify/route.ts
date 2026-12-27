import { NextResponse } from "next/server";
import { fetchLinkClues } from "@/lib/link-clues";
import { geminiJson } from "@/lib/gemini";
import { identifyPrompt } from "@/lib/prompts";
import {
  DATASET_PLACES,
  candidateList,
  exactReelMatch,
  retrieveCandidates,
} from "@/lib/places";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const maxDuration = 60;

const ALLOWED_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BASE64_LENGTH = 6_000_000; // ~4.5 MB raw image
const MAX_URL_LENGTH = 1000;
const MAX_HINT_LENGTH = 300;

type Identification = {
  place: string;
  region: string;
  country: string;
  confidence: number;
  clues: string[];
  alternatives: { place: string; region: string; why: string }[];
};

// POST { url?, hint?, imageBase64?, imageMime? }
// -> { identification, coverDataUrl } or { error }
export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit({
      key: `identify:${ip}`,
      limit: 15,
      windowMs: 60 * 60 * 1000, // 15 identifications / hour per IP
    });
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: `You've hit the hourly limit for place identification. Please wait ${rl.retryAfterSeconds}s and try again.`,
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

    const rawUrl = typeof body.url === "string" ? body.url.trim().slice(0, MAX_URL_LENGTH) : "";
    const hint = typeof body.hint === "string" ? body.hint.trim().slice(0, MAX_HINT_LENGTH) : "";
    let img: string | null =
      typeof body.imageBase64 === "string" && body.imageBase64.length > 0
        ? body.imageBase64
        : null;
    let mime: string =
      typeof body.imageMime === "string" ? body.imageMime.toLowerCase() : "image/jpeg";
    let textClues: string[] = [];

    if (img) {
      if (img.length > MAX_BASE64_LENGTH) {
        return NextResponse.json(
          { error: "Image is too large. Please upload a smaller screenshot (under 4 MB)." },
          { status: 413 },
        );
      }
      if (!ALLOWED_MIMES.has(mime)) {
        return NextResponse.json(
          { error: "Unsupported image format. Use JPG, PNG, or WebP." },
          { status: 400 },
        );
      }
    }

    if (!img && rawUrl) {
      const clues = await fetchLinkClues(rawUrl);
      if (clues.error && !clues.imageBase64 && clues.textClues.length === 0) {
        return NextResponse.json({ error: clues.error }, { status: 422 });
      }
      img = clues.imageBase64;
      mime = clues.imageMime;
      textClues = clues.textClues;
    }

    if (!img && !hint && textClues.length === 0) {
      return NextResponse.json(
        { error: "Paste a public link, upload a photo, or type a hint." },
        { status: 400 },
      );
    }

    const exact = rawUrl ? exactReelMatch(rawUrl) : undefined;
    const candidates = retrieveCandidates(`${textClues.join(" ")} ${hint}`, exact);
    const identification = await geminiJson<Identification>({
      prompt: identifyPrompt({
        textClues,
        hint,
        candidates: candidateList(candidates),
        exactNote: exact
          ? `This exact reel is in the curated Trip collection (creator @${exact.username}${exact.location_tag ? `, location tag: ${exact.location_tag}` : ""}${exact.extracted_place_names.length ? `, extracted places: ${exact.extracted_place_names.join(", ")}` : ""}). Treat that as strong evidence unless the image clearly contradicts it.`
          : undefined,
      }),
      imageBase64: img,
      imageMime: mime,
    });

    // Honesty guard: without an exact saved-reel match, a user hint, or a
    // candidate place/region actually named in the text clues, a link/photo
    // guess must never be presented as confident (e.g. a caption with no
    // location tag). Cap it so the UI shows the low-confidence picker.
    const clueText = textClues.join(" ").toLowerCase();
    const namedInClues = candidates.some(
      (c) =>
        clueText.includes(c.name.toLowerCase()) ||
        (c.region && clueText.includes(c.region.toLowerCase())),
    );
    if (!exact && !hint && !namedInClues && identification.confidence > 0.55) {
      identification.confidence = 0.55;
      identification.clues = [
        ...(identification.clues ?? []),
        "no location tag or place name found in the link — please verify",
      ];
    }
    // Always offer alternatives to pick from when unsure — including the
    // refusal path (empty place / confidence < 0.2), so the UI can show
    // tappable candidates instead of a dead-end warning.
    if (!Array.isArray(identification.alternatives)) identification.alternatives = [];
    if (typeof identification.confidence !== "number") identification.confidence = 0;
    if (identification.confidence < 0.6 && identification.alternatives.length < 3) {
      // Retrieval candidates first; if clues matched nothing, fall back to
      // the most-saved places, clearly labelled as popular picks.
      const pool =
        candidates.length > 0
          ? candidates
          : [...DATASET_PLACES].sort((a, b) => b.reel_count - a.reel_count);
      for (const c of pool) {
        if (identification.alternatives.length >= 3) break;
        if (c.name.toLowerCase() === (identification.place ?? "").toLowerCase()) continue;
        if (identification.alternatives.some((x) => x.place === c.name)) continue;
        identification.alternatives.push({
          place: c.name,
          region: c.region ?? "",
          why:
            candidates.length > 0
              ? c.place_type
                ? `similar ${c.place_type} in saved reels`
                : "similar place in saved reels"
              : "popular saved place — pick if this looks right",
        });
      }
    }

    return NextResponse.json({
      identification,
      coverDataUrl: img ? `data:${mime};base64,${img}` : null,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Identification failed." },
      { status: 500 },
    );
  }
}
