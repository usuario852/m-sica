/** Intervalo semiabierto: la revelacion en el instante de salida ya no es visible. */
export interface MembershipPeriod { joinedAt: Date; leftAt: Date | null }
export function visibleAtReveal(periods: readonly MembershipPeriod[], revealedAt: Date): boolean {
  const at = revealedAt.getTime();
  return periods.some(p => at >= p.joinedAt.getTime() && (p.leftAt === null || at < p.leftAt.getTime()));
}
