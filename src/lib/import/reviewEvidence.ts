import type { WaMsg } from "./whatsapp";
import { findRating } from "./ratings.ts";

export interface OriginalMessage { id: number; at: string; who: string; text: string }
export interface RatingOption { messageId: number; rating: number; raw: string; at: string; text: string }

/** Only return original messages explicitly selected for this review. */
export function originalEvidence(messages: WaMsg[], ids: number[], who: string): OriginalMessage[] {
  const selected = new Set(ids);
  return messages.filter(m => selected.has(m.id) && m.who === who)
    .map(({ id, at, who, text }) => ({ id, at, who, text }));
}

/** Nearby explicit scores are candidates, not facts; never silently choose between different values. */
export function ratingOptions(messages: WaMsg[], ids: number[], who: string): RatingOption[] {
  const anchors = originalEvidence(messages, ids, who);
  if (!anchors.length) return [];
  const anchorMinutes = (at: string) => Date.parse(`${at}:00Z`);
  return messages.filter(m => m.who === who && anchors.some(a =>
    a.at.slice(0, 10) === m.at.slice(0, 10) &&
    Math.abs(a.id - m.id) <= 6 &&
    Math.abs(anchorMinutes(a.at) - anchorMinutes(m.at)) <= 20 * 60_000
  )).flatMap(m => {
    const match = findRating([m]);
    return match ? [{ messageId: m.id, rating: match.rating, raw: match.raw, at: m.at, text: m.text }] : [];
  }).filter((x, i, a) => a.findIndex(y => y.messageId === x.messageId) === i);
}

export function chooseRating(options: RatingOption[], messageId: number): RatingOption | null {
  return options.find(o => o.messageId === messageId) ?? null;
}
