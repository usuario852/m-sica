import type { WaMsg } from "./whatsapp";

export interface RatingEvidence { rating: number; raw: string; messageId: number }
// No redondear notas silenciosamente: 7.3 no significa 7.5.

/** Busca evidencias explícitas, nunca deduce una nota de la valoración emocional del texto. */
export function findRating(messages: WaMsg[]): RatingEvidence | null {
  for (const m of messages) {
    const text = m.text;
    const normalized = text.replace(/\u00a0/g, " ");
    // When a message rates a musical aspect and the whole album separately,
    // only a clearly labelled global score is eligible for the historical mean.
    // Do not mistake the first 10/10 (production, vocals, etc.) for the album score.
    const aspectLabel = /\b(?:producci[oó]n|mezcla|voz|voces|bater[ií]a|guitarra|letra|letras|portada|sonido)\b/i;
    const globalLabel = /\b(?:disco|[aá]lbum|nota\s+(?:global|final)|en\s+general)\b/i;
    if (aspectLabel.test(normalized)) {
      const explicitGlobal = /\b(?:disco|[aá]lbum|nota\s+(?:global|final))\s*(?:(?:es|le\s+(?:doy|pongo)|tiene|merece)\s*)?(?:un\s*)?(10(?:[.,]0)?|[1-9](?:[.,][05])?)\s*(?:\/\s*10)?\b/i.exec(normalized);
      if (explicitGlobal) {
        const v = Number(explicitGlobal[1].replace(',', '.'));
        if (v >= 1 && v <= 10 && Number.isInteger(v * 2))
          return { rating: v, raw: explicitGlobal[1], messageId: m.id };
      }
      // An aspect score with no clearly labelled album score must be reviewed.
      if (!globalLabel.test(normalized)) continue;
      // If both labels appear but the global score is not clear, abstain.
      continue;
    }
    const patterns = [
      /\b(\d{1,2}(?:[.,]\d)?)\s*(?:\/|de)\s*10\b/i,
      /\b(?:le doy|le pongo|le dar[ií]a|le pondr[ií]a|mi nota es|nota|calificaci[oó]n)\s*:?[\s]*(?:un\s*)?(\d{1,2})\s+y\s+medio\b/i,
      /\b(?:mi nota es|nota|calificaci[oó]n|puntaje|puntuaci[oó]n|le pongo|le doy|le dar[ií]a|le pondr[ií]a)\s*(?::|es)?[\s]*(?:un\s*)?(\d{1,2}(?:[.,]\d)?)\b/i,
      /\b(?:un\s+)?(\d{1,2}(?:[.,]\d)?)\s+(?:para\s+m[ií](?=\s|$|[.,;!?])|puntos\b)/i,
      /^\s*(\d{1,2}(?:[.,]\d)?)\s*$/m,
      /^\s*(?:un\s*)?(\d{1,2})\s+y\s+medio\s*[.!]?\s*$/im,
    ];
    for (const [i, re] of patterns.entries()) {
      const match = re.exec(normalized);
      if (!match) continue;
      const isHalfWord = i === 1 || i === 5;
      const v = Number(match[1].replace(",", ".")) + (isHalfWord ? 0.5 : 0);
      if (Number.isFinite(v) && v >= 1 && v <= 10 && Number.isInteger(v * 2))
        return { rating: v, raw: isHalfWord ? `${match[1]}.5` : match[1], messageId: m.id };
    }
  }
  return null;
}

/** El mensaje de nota puede estar fuera de los IDs elegidos por la IA pero junto a la reseña. */
export function nearbyRating(all: WaMsg[], who: string, anchorIds: number[]): RatingEvidence | null {
  const anchors = all.filter((m) => anchorIds.includes(m.id) && m.who === who);
  if (!anchors.length) return null;
  const candidates: WaMsg[] = [];
  for (const m of all) {
    if (m.who !== who || anchors.includes(m)) continue;
    if (Math.min(...anchors.map((x) => Math.abs(m.id - x.id))) > 6) continue;
    const secs = Math.min(...anchors.filter((x) => x.date === m.date).map((x) => Math.abs(
      (Number(x.at.slice(11, 13)) * 60 + Number(x.at.slice(14, 16))) -
      (Number(m.at.slice(11, 13)) * 60 + Number(m.at.slice(14, 16))),
    )));
    if (secs > 20) continue;
    candidates.push(m);
  }
  // Dos notas distintas cerca de la reseña: no elegir arbitrariamente.
  const found = candidates.map((m) => findRating([m])).filter((x): x is RatingEvidence => !!x);
  const unique = new Set(found.map((x) => x.rating));
  return unique.size === 1 ? found[0] : null;
}
