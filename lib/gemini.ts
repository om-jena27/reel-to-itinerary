// Minimal Gemini REST client (no SDK dependency).
// Docs: https://ai.google.dev/gemini-api/docs
// Automatically retries across fallback Flash models when a model hits 503/429/404.
// Override the primary model via GEMINI_MODEL in .env.local or Vercel Environment Variables.

const FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-flash-lite-latest",
  "gemini-flash-latest",
  "gemini-3.1-flash-lite",
];

const TIMEOUT_MS = 22_000;

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

function getModelOrder(): string[] {
  const custom = process.env.GEMINI_MODEL?.trim();
  const list = custom ? [custom, ...FALLBACK_MODELS] : [...FALLBACK_MODELS];
  return Array.from(new Set(list));
}

export async function geminiJson<T>(args: {
  prompt: string;
  imageBase64?: string | null;
  imageMime?: string;
}): Promise<T> {
  const key = process.env.GEMINI_API_KEY?.trim().replace(/^["']|["']$/g, "");
  if (!key) {
    throw new Error(
      "Service is not configured yet (missing GEMINI_API_KEY). Add it in Vercel Project Settings → Environment Variables.",
    );
  }

  const parts: unknown[] = [{ text: args.prompt }];
  if (args.imageBase64) {
    parts.push({
      inline_data: { mime_type: args.imageMime ?? "image/jpeg", data: args.imageBase64 },
    });
  }

  const models = getModelOrder();
  let lastError = "AI service is temporarily busy. Please try again in a moment.";

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    let res: Response;

    try {
      res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-goog-api-key": key,
          },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.4 },
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
      );
    } catch (e) {
      if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) {
        lastError = "AI request timed out. Please try again in a moment.";
        continue;
      }
      lastError = "Could not reach the AI service. Please try again shortly.";
      continue;
    }

    if (res.ok) {
      const data = await res.json();
      const text: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        lastError = "AI returned no content. Try a clearer photo or add a short hint.";
        continue;
      }
      try {
        return JSON.parse(extractJsonText(text)) as T;
      } catch {
        lastError = "AI returned an unexpected format. Please try again.";
        continue;
      }
    }

    const errText = await res.text().catch(() => "");
    let apiReason = "";
    let apiMessage = "";
    try {
      const parsed = JSON.parse(errText);
      apiMessage = typeof parsed?.error?.message === "string" ? parsed.error.message : "";
      const details = Array.isArray(parsed?.error?.details) ? parsed.error.details : [];
      const info = details.find((d: { reason?: string }) => typeof d?.reason === "string");
      apiReason = info?.reason ?? "";
    } catch {
      /* ignore JSON parse error */
    }

    // Hard auth failure — don't waste time trying other models
    if (
      res.status === 401 ||
      res.status === 403 ||
      apiReason === "API_KEY_INVALID" ||
      /api key not valid/i.test(apiMessage)
    ) {
      throw new Error(
        "Your GEMINI_API_KEY is invalid or expired. Check your key in .env.local (or Vercel Environment Variables) and restart.",
      );
    }

    // Transient / model-specific errors — automatically fall back to next model
    if (res.status === 503 || res.status === 500 || res.status === 429 || res.status === 404) {
      lastError =
        res.status === 429
          ? "AI service is busy right now (rate limit reached). Please try again in a minute."
          : `AI service is experiencing high demand (${res.status}). Please try again in a moment.`;
      if (i < models.length - 1) {
        await new Promise((r) => setTimeout(r, 350));
      }
      continue;
    }

    throw new Error(
      apiMessage
        ? `AI service error (${res.status}): ${apiMessage.slice(0, 160)}`
        : `AI service error (${res.status}). Please try again.`,
    );
  }

  throw new Error(lastError);
}
