/** A second model is an auditor, never a source of new scores or review text. */
export interface SemanticFlag { messageId: number; reason: string }
export function validateSemanticFlags(output: unknown, allowed: ReadonlySet<number>): SemanticFlag[] | null {
  if (!output || typeof output !== "object" || !Array.isArray((output as { flags?: unknown }).flags)) return null;
  const flags: SemanticFlag[] = [];
  for (const item of (output as { flags: unknown[] }).flags) {
    if (!item || typeof item !== "object") return null;
    const { messageId, reason } = item as Record<string, unknown>;
    if (!Number.isSafeInteger(messageId) || !allowed.has(messageId as number) || typeof reason !== "string" || reason.trim().length < 8 || reason.length > 300) return null;
    if (!flags.some(f => f.messageId === messageId)) flags.push({ messageId: messageId as number, reason: reason.trim() });
    if (flags.length > 100) return null;
  }
  return flags;
}
export function flagsForReview(flags: readonly SemanticFlag[] | null, ids: readonly number[], ratingId: number | null): { review: boolean; reason: string | null } {
  if (flags === null) return { review: true, reason: "La segunda revisión no pudo verificarse; confirmar la nota manualmente." };
  const set = new Set(ids);
  if (ratingId !== null) set.add(ratingId);
  const match = flags.find(f => set.has(f.messageId));
  return { review: Boolean(match), reason: match?.reason ?? null };
}
