import type { WaMsg } from "./whatsapp";
import { findRating } from "./ratings.ts";

export interface UnresolvedEvidence {
  id: number;
  at: string;
  who: string;
  text: string;
  possibleRating: number | null;
  reason: "unlinked_rating" | "second_pass_flag";
  detail: string | null;
}

/** Only inspect messages explicitly selected for AI processing. Never infer an album or score. */
export function unresolvedEvidence(
  selected: readonly WaMsg[],
  linkedMessageIds: ReadonlySet<number>,
  reviewFlags: ReadonlyMap<number, string>,
  limit = 100,
): { items: UnresolvedEvidence[]; remaining: number } {
  const candidates: UnresolvedEvidence[] = [];
  const seen = new Set<number>();
  for (const m of selected) {
    if (linkedMessageIds.has(m.id) || seen.has(m.id)) continue;
    seen.add(m.id);
    const rating = findRating([m]);
    const flag = reviewFlags.get(m.id);
    if (!rating && !flag) continue;
    candidates.push({
      id: m.id, at: m.at, who: m.who, text: m.text,
      possibleRating: rating?.rating ?? null,
      reason: flag ? "second_pass_flag" : "unlinked_rating",
      detail: flag ?? null,
    });
  }
  const max = Math.max(0, Math.floor(limit));
  return { items: candidates.slice(0, max), remaining: Math.max(0, candidates.length - max) };
}
