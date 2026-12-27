// Pull whatever a pasted link honestly reveals: cover frame + text clues.
// Includes SSRF protection and strict fetch timeouts for public Vercel hosting.

export type LinkClues = {
  imageBase64: string | null;
  imageMime: string;
  textClues: string[];
  error: string | null;
};

const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB cap for serverless safety
const FETCH_TIMEOUT_MS = 8000;

/** Block localhost, private networks, link-local metadata endpoints, and raw internal hostnames. */
function isSafePublicUrl(url: URL): boolean {
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  const host = url.hostname.toLowerCase();

  if (
    host === "localhost" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host === "[::1]" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost")
  ) {
    return false;
  }

  // Block private/reserved IPv4 ranges
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 10 || a === 127 || a === 0) return false;
    if (a === 169 && b === 254) return false; // cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
  }

  // Block IPv6 literal private/link-local addresses
  if (host.startsWith("[")) {
    const raw = host.slice(1, -1);
    if (raw.startsWith("fc") || raw.startsWith("fd") || raw.startsWith("fe80")) {
      return false;
    }
  }

  return true;
}

async function fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
  return fetch(url, {
    ...init,
    redirect: "follow",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
}

async function fetchImageBase64(url: string): Promise<{ b64: string; mime: string } | null> {
  try {
    const parsed = new URL(url);
    if (!isSafePublicUrl(parsed)) return null;

    const res = await fetchWithTimeout(parsed.toString(), {
      headers: { "user-agent": "Mozilla/5.0 (compatible; ReelToItinerary/1.0)" },
    });
    if (!res.ok) return null;

    // Verify final redirected URL is still public
    if (res.url) {
      const finalUrl = new URL(res.url);
      if (!isSafePublicUrl(finalUrl)) return null;
    }

    const mime = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (mime !== "image/jpeg" && mime !== "image/png" && mime !== "image/webp") return null;

    const contentLength = Number(res.headers.get("content-length") ?? "0");
    if (contentLength > MAX_IMAGE_BYTES) return null;

    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > MAX_IMAGE_BYTES) return null;
    return { b64: buf.toString("base64"), mime };
  } catch {
    return null;
  }
}

export async function fetchLinkClues(rawUrl: string): Promise<LinkClues> {
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
    if (!isSafePublicUrl(url)) throw new Error("Unsafe or unsupported URL");
  } catch {
    return {
      imageBase64: null,
      imageMime: "image/jpeg",
      textClues: [],
      error: "Please paste a valid public http/https link (Instagram, YouTube, or photo URL).",
    };
  }
  const host = url.hostname.replace(/^www\./, "").replace(/^m\./, "");

  if (/\.(jpe?g|png|webp)(\?|$)/i.test(url.pathname)) {
    const img = await fetchImageBase64(url.toString());
    return img
      ? { imageBase64: img.b64, imageMime: img.mime, textClues: [], error: null }
      : {
          imageBase64: null,
          imageMime: "image/jpeg",
          textClues: [],
          error: "Couldn't download that photo. Upload a screenshot instead.",
        };
  }

  if (host === "youtube.com" || host === "youtu.be" || host.endsWith(".youtube.com")) {
    try {
      const res = await fetchWithTimeout(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(url.toString())}&format=json`,
      );
      if (res.ok) {
        const d = await res.json();
        const clues = [
          typeof d.title === "string" ? d.title.slice(0, 240) : "",
          typeof d.author_name === "string" ? `by ${d.author_name.slice(0, 100)}` : "",
        ].filter(Boolean);
        const img =
          typeof d.thumbnail_url === "string"
            ? await fetchImageBase64(d.thumbnail_url)
            : null;
        return {
          imageBase64: img?.b64 ?? null,
          imageMime: img?.mime ?? "image/jpeg",
          textClues: clues,
          error: null,
        };
      }
    } catch {
      /* fall through */
    }
    return {
      imageBase64: null,
      imageMime: "image/jpeg",
      textClues: [],
      error: "Couldn't read that YouTube link. Upload a screenshot instead.",
    };
  }

  try {
    const res = await fetchWithTimeout(url.toString(), {
      headers: { "user-agent": "facebookexternalhit/1.1", accept: "text/html" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const html = (await res.text()).slice(0, 900_000);
    const og = (prop: string) => {
      const m =
        html.match(new RegExp(`property="og:${prop}"[^>]*content="([^"]*)"`)) ??
        html.match(new RegExp(`content="([^"]*)"[^>]*property="og:${prop}"`));
      return (
        m?.[1]
          ?.replace(/&amp;/g, "&")
          .replace(/&quot;/g, '"')
          .replace(/&#39;|&apos;/g, "'")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">") ?? null
      );
    };
    const clues: string[] = [];
    const title = og("title");
    const desc = og("description");
    if (title && !/^instagram$/i.test(title)) clues.push(title.slice(0, 240));
    if (desc) clues.push(desc.slice(0, 400));
    const creator = og("url")?.match(/instagram\.com\/([^/]+)\/(reel|p)\//)?.[1];
    if (creator) clues.push(`Instagram creator: @${creator}`);
    const hashtags = Array.from(
      new Set((desc ?? "").match(/#[\p{L}\p{N}_]+/gu) ?? []),
    ).slice(0, 20);
    if (hashtags.length) clues.push(`Hashtags: ${hashtags.join(" ")}`);
    if (!desc && !title) {
      const metaDesc = html.match(
        /<meta[^>]+name="description"[^>]+content="([^"]*)"/i,
      )?.[1];
      if (metaDesc) clues.push(metaDesc.replace(/&amp;/g, "&").slice(0, 400));
    }
    const imageUrl =
      og("image") ??
      html.match(/<meta[^>]+name="twitter:image"[^>]+content="([^"]*)"/i)?.[1]?.replace(/&amp;/g, "&") ??
      null;
    const img = imageUrl ? await fetchImageBase64(imageUrl) : null;
    if (!img && clues.length === 0) {
      return {
        imageBase64: null,
        imageMime: "image/jpeg",
        textClues: [],
        error:
          "That link didn't reveal a cover photo (private or login-walled?). Upload a screenshot — that always works.",
      };
    }
    return {
      imageBase64: img?.b64 ?? null,
      imageMime: img?.mime ?? "image/jpeg",
      textClues: clues,
      error: null,
    };
  } catch {
    return {
      imageBase64: null,
      imageMime: "image/jpeg",
      textClues: [],
      error: "Couldn't open that link. Upload a screenshot instead.",
    };
  }
}
