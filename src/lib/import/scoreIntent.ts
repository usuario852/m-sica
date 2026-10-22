import type { WaMsg } from './whatsapp';

export type ScoreIntent = 'explicit' | 'possible_sarcasm' | 'hypothetical' | 'negated' | 'uncertain';
export interface ScoreIntentFinding { intent: ScoreIntent; reason: string; messageIds: number[] }

/** Conservative triage only. An LLM can reason about tone, but must never promote
 * an uncertain score to a historical fact without original-message evidence. */
export function assessScoreIntent(messages: WaMsg[], scoreMessageId: number, who: string): ScoreIntentFinding {
  const index = messages.findIndex(m => m.id === scoreMessageId && m.who === who);
  if (index < 0) return { intent: 'uncertain', reason: 'No se encontró el mensaje original del autor.', messageIds: [] };
  const target = messages[index];
  // A new album recommendation is a context boundary, even if posted by another person.
  // Do not let a later joke or retraction retroactively change a score for a different album.
  const albumBoundary = /(?:music\.youtube\.com\/(?:playlist|browse)|open\.spotify\.com\/album|music\.apple\.com\/[^\s]*album|deezer\.com\/album|\.bandcamp\.com\/album)/i;
  const nextBoundary = messages.findIndex((m, i) => i > index && albumBoundary.test(m.text));
  const end = nextBoundary < 0 ? messages.length : nextBoundary;
  const nearby = messages.slice(Math.max(0,index-5), Math.min(end,index+7))
    .filter(m => m.who === who && m.date === target.date && Math.abs(Date.parse(`${m.at}:00Z`) - Date.parse(`${target.at}:00Z`)) <= 20*60_000);
  const text = target.text;
  // A single message can compare production, songs and the album. Without a
  // value-aware evidence span we cannot safely choose which number is global.
  const numericScores = [...text.matchAll(/(?:^|[^\d])(?:10(?:[.,]0)?|[1-9](?:[.,]5|[.,]0)?)(?:\s*\/\s*10)?(?=$|[^\d])/g)]
    .map(match => match[0].match(/\d+(?:[.,]\d+)?/)?.[0]).filter(Boolean);
  const distinctScores = new Set(numericScores);
  // A labelled global score is safe to distinguish from an aspect score,
  // but only if the extractor actually identifies that global value.
  const globalScore = /\b(?:disco|[aá]lbum|nota\s+(?:global|final))\s*(?:(?:es|le\s+(?:doy|pongo)|tiene|merece)\s*)?(?:un\s*)?(10(?:[.,]0)?|[1-9](?:[.,][05])?)\s*(?:\/\s*10)?\b/i.exec(text);
  if (distinctScores.size > 1 && !globalScore && /\b(?:producci[oó]n|canciones?|disco|[aá]lbum|voz|letras?)\b/i.test(text))
    return { intent: 'uncertain', reason: 'El mensaje compara varios aspectos con notas distintas; confirmar la nota global.', messageIds: [target.id] };
  if (/\b(?:producci[oó]n|mezcla|voz|bater[ií]a|guitarra|letras?|portada)\s+(?:es|un|una|le\s+doy|tiene|merece)\s*(?:un\s*)?\d/i.test(text) && !/\b(?:disco|[aá]lbum|nota\s+(?:final|global)|en\s+general)\b/i.test(text))
    return { intent: 'uncertain', reason: 'Parece una puntuación de un aspecto musical, no del álbum completo.', messageIds: [target.id] };
  if (/\b(?:dijo|dice|escribi[oó]|citando|seg[uú]n)\s+(?:que\s+)?(?:[^\n]{0,50})?\b(?:le\s+(?:da|dio|puso)|un\s+\d|\d\s*\/\s*10)/i.test(text))
    return { intent: 'uncertain', reason: 'La nota podría ser una cita o atribución a otra persona.', messageIds: [target.id] };
  const ids = nearby.map(m=>m.id);
  const after = nearby.filter(m=>m.id > target.id).map(m=>m.text).join(' \n ');
  if (/\b(?:mentira|era\s+broma|es\s+broma|lo\s+dije\s+en\s+broma|no\s+era\s+en\s+serio|obviamente\s+no|ni\s+de\s+broma)\b/i.test(text + ' ' + after))
    return { intent:'negated', reason:'El autor desmiente o presenta la puntuación como broma en mensajes cercanos.', messageIds:ids };
  if (/\b(?:si\s+(?:fuera|tuviera|le\s+diera)|hipot[eé]ticamente|imag[ií]nate\s+que|ser[ií]a\s+un\s+\d|ojal[aá]\s+fuera)\b/i.test(text))
    return { intent:'hypothetical', reason:'La puntuación aparece en una construcción hipotética.', messageIds:[target.id] };
  if (/\b(?:sarcasmo|ir[oó]nicamente|modo\s+ir[oó]nico|\/s\b)\b/i.test(text))
    return { intent:'possible_sarcasm', reason:'El mensaje contiene indicios de ironía; necesita interpretación contextual.', messageIds:[target.id] };
  return { intent:'explicit', reason:'No se encontraron señales textuales de negación o hipótesis; sigue requiriendo asociación correcta con el álbum.', messageIds:[target.id] };
}
