import type { WaMsg } from './whatsapp';
import type { RatingOption } from './reviewEvidence';

/** An advisory hint, never an automatic score assignment. The model may supply
 * additional context, but a score is only suggested when the text itself makes
 * a correction explicit and no competing album recommendation intervenes. */
export function suggestExplicitCorrection(messages: WaMsg[], options: RatingOption[], who: string): { messageId: number; reason: string } | null {
  if (options.length < 2 || new Set(options.map(o => o.rating)).size < 2) return null;
  const sorted = [...options].sort((a,b) => a.messageId - b.messageId);
  const latest = sorted[sorted.length - 1];
  const previous = sorted[sorted.length - 2];
  if (latest.messageId <= previous.messageId || latest.at.slice(0,10) !== previous.at.slice(0,10)) return null;
  const elapsed = Date.parse(`${latest.at}:00Z`) - Date.parse(`${previous.at}:00Z`);
  if (!Number.isFinite(elapsed) || elapsed < 0 || elapsed > 30 * 60_000) return null;
  const between = messages.filter(m => m.id > previous.messageId && m.id < latest.messageId);
  // An intervening music recommendation is an ambiguity barrier, even from another person.
  if (between.some(m => /(?:music\.youtube\.com\/(?:playlist|browse)|open\.spotify\.com\/album|music\.apple\.com\/[^\s]*album|deezer\.com\/album|\.bandcamp\.com\/album)\b/i.test(m.text))) return null;
  if (latest.messageId - previous.messageId > 12) return null;
  if (!messages.some(m => m.id === latest.messageId && m.who === who)) return null;
  if (!/(?:\b(?:mejor|pens[aá]ndolo|rectifico|corrijo|cambio\s+(?:mi\s+)?nota|subo\s+(?:mi\s+)?nota|bajo\s+(?:mi\s+)?nota|en\s+realidad|al\s+final|ahora\s+(?:le\s+)?(?:doy|pongo))\b)/i.test(latest.text)) return null;
  return { messageId: latest.messageId, reason: 'La persona parece corregir explícitamente su nota anterior; comprueba ambos mensajes.' };
}
