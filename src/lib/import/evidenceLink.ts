import type { Draft } from '../domain/importer';
import { invalid } from '../domain/errors.ts';

/** Evidence IDs, not text supplied by the browser, are the source of truth. */
export function resolveEvidenceLink(draft: Draft, messageId: number, cycleKey: string, reviewIndex: number) {
  const message = draft.unresolvedEvidence?.find(m => m.id === messageId);
  const cycle = draft.cycles.find(c => c.key === cycleKey);
  const review = cycle?.reviews[reviewIndex];
  if (!message || !cycle || !review || !Number.isSafeInteger(reviewIndex) || reviewIndex < 0) throw invalid('Evidencia o reseña no encontrada.');
  if (message.who !== review.who) throw invalid('La evidencia pertenece a otra persona.');
  if (message.possibleRating === null || !Number.isInteger(message.possibleRating * 2) || message.possibleRating < 1 || message.possibleRating > 10) throw invalid('Esta evidencia no contiene una nota válida.');
  return { message, cycle, review, rating: message.possibleRating };
}
