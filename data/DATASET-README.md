# Reel-to-Itinerary place knowledge dataset

Built from OM's own saved Instagram trip reels (Trip collection snapshot, 18 Dec 2026) so the
Reel-to-Itinerary app can identify locations **without needing Instagram access** at build/run time.

**Honest note on "training":** this is *data preparation* — a retrieval knowledge base plus an
evaluation set. It is **not** a neural network trained from scratch, and ~517 reels would be far
too little data for that anyway. The accurate approach is: embed this dataset, retrieve the closest
known places for a new reel/photo, and let a vision/LLM model decide among those candidates.
That is how the app gets accurate identification from OM's saved places.

## Files

| File | Records | What it is |
|---|---:|---|
| `places.json` | 259 | Deduplicated distinct places extracted from the trip reels |
| `reels_dataset.json` | 517 | One record per trip reel — the retrieval corpus |
| `eval_set.json` | 283 | Location-tagged reels with scrubbed input clues + expected answer, for accuracy measurement |

### `places.json` fields
`name`, `region` (state/region, best effort; `null` = unknown), `location_tag` (Instagram tag if any),
`reel_count` (saved reels mentioning it), `example_reel_urls` (max 3), `keywords_hashtags`,
`place_type` (waterfall/café/beach/temple/fort/hotel-stay/lake/valley/etc., `null` if not inferable),
`identifying_clues` (short summary in our own words — not copied captions), `confidence`
(`high` = from an Instagram location tag, `medium` = extracted from caption/summary text).

### `reels_dataset.json` fields
`reel_url`, `username`, `location_tag`, `extracted_place_names`, `region`, `hashtags`,
`caption_keywords` (short keyword list, not the caption), `place_type`, `extraction_confidence`.

### `eval_set.json` fields
`reel_url`, `input_clues` (`caption_keywords`, `hashtags`, `visual_clue_summary` — with the expected
place/region words scrubbed out so the answer does not leak), `expected_place`, `expected_region`,
`place_type`.

## Real counts (validated against the files)

- Trip reels processed: **517**
- Reels with an Instagram location tag: **283** (these form the eval set: **283**)
- Distinct places in `places.json`: **259**
- Reels where no specific place could be extracted with confidence: **108** (kept in
  `reels_dataset.json` with empty `extracted_place_names` and `low` confidence — not invented)
- Extraction confidence across reels: {'medium': 126, 'high': 283, 'low': 108}

### Reels by region (best-effort inference; a reel is assigned its single best region here)

| Region | Reels |
|---|---:|
| Odisha | 109 |
| Maharashtra | 66 |
| Kerala | 41 |
| Kashmir | 37 |
| Uttarakhand | 33 |
| Himachal Pradesh | 28 |
| Uttar Pradesh | 27 |
| unknown | 25 |
| Goa | 18 |
| Ladakh | 17 |
| Meghalaya | 16 |
| Sikkim | 13 |
| International | 13 |
| Karnataka | 11 |
| West Bengal | 8 |
| Chhattisgarh | 6 |
| Arunachal Pradesh | 6 |
| Bali / Indonesia | 6 |
| Tamil Nadu | 6 |
| Nepal | 5 |
| Gujarat | 5 |
| Andhra Pradesh | 4 |
| Rajasthan | 4 |
| Delhi | 4 |
| Madhya Pradesh | 3 |
| Assam | 2 |
| Bihar | 1 |
| Jharkhand | 1 |
| Punjab | 1 |
| Telangana | 1 |

### Places by region

| Region | Places |
|---|---:|
| Odisha | 59 |
| Maharashtra | 34 |
| Kerala | 20 |
| Uttarakhand | 16 |
| Kashmir | 15 |
| Uttar Pradesh | 13 |
| Himachal Pradesh | 12 |
| Karnataka | 10 |
| Meghalaya | 7 |
| Goa | 7 |
| Sikkim | 6 |
| International | 6 |
| Chhattisgarh | 6 |
| unknown | 6 |
| Ladakh | 5 |
| Arunachal Pradesh | 5 |
| West Bengal | 4 |
| Gujarat | 4 |
| Bali / Indonesia | 3 |
| Tamil Nadu | 3 |
| Delhi | 3 |
| Rajasthan | 3 |
| Madhya Pradesh | 2 |
| Andhra Pradesh | 2 |
| Assam | 2 |
| Nepal | 2 |
| Jharkhand | 1 |
| Punjab | 1 |
| Bihar | 1 |
| Telangana | 1 |

### Places by type

| Type | Places |
|---|---:|
| waterfall | 100 |
| viewpoint/peak | 27 |
| beach | 22 |
| valley | 20 |
| hotel/stay | 18 |
| temple | 14 |
| unknown | 12 |
| village/town | 10 |
| lake | 10 |
| fort | 9 |
| café | 7 |
| park/sanctuary | 5 |
| river/gorge | 2 |
| island | 2 |
| trek | 1 |

Note: the earlier places index reported region *mentions* (Odisha 96, Maharashtra 50, Kashmir 38,
Kerala 37), where one reel can count under several regions. The tables above assign each reel/place
one best region, so numbers differ slightly. Both views are honest; they measure different things.

## How the app should use this

1. **Embed** each `places.json` record (name + region + type + identifying_clues + keywords) and each
   `reels_dataset.json` record (place names + region + hashtags + caption_keywords) into a vector
   store (e.g. Supabase pgvector). Re-embed only when this dataset is regenerated.
2. **On a new input** (reel link or photo): extract caption/hashtags/location tag if available and/or
   run vision on the image to get visual clues; embed that clue text and retrieve the top 5–10
   candidate places from this dataset.
3. **Prompt the vision/LLM** with the input clues + retrieved candidates and ask it to pick the best
   match with a confidence score, or return top-3 guesses when unsure. Never force a single answer
   at low confidence.
4. **Generate the itinerary** for the confirmed place (reach, best time, nearby, day plan, budget,
   maps links), using `example_reel_urls` as "from your saved reels" references.
5. **Measure accuracy** on `eval_set.json`: feed only `input_clues`, compare the model's pick with
   `expected_place` / `expected_region`, and report Top-1 and Top-3 accuracy. Use this number in the
   README/resume — it is a real, reproducible metric.
6. **Grow the dataset**: every newly saved trip reel and every user-confirmed identification can be
   appended in the same schema, then re-embedded. Accuracy improves with coverage, not retraining.

## Known limits

- Source coverage: selection came from 3,042 retrieved saved posts; **669 reported saved posts
  Instagram never returned were not checked**, so some saved trip places may be missing.
- This snapshot is the 517-reel Trip collection from 18 Dec 2026; later daily additions are not included.
- Region/place-type inference is keyword-based best effort; `null`/unknown values are kept honest
  rather than guessed. Some location tags are broad (a whole state/country) or promotional
  (e.g. "Exotic Odisha"), so a "place" can be a region-level tag.
- Caption/summary extraction (`medium` confidence) can occasionally name a nearby or comparison
  place instead of the exact spot; the `confidence` field marks this.
- No images/thumbnails are included, so visual identification still relies on the vision model
  plus these text clues.

## Privacy

This dataset is derived from OM's own saved reels for OM's own app. Reel URLs point to public
Instagram posts. Captions are reduced to short keywords and clues are summarized in our own words;
do not redistribute original captions or images, and do not scrape other people's saved data at scale.
