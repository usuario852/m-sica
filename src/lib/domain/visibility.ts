/**
 * Regla ÚNICA de visibilidad histórica (decisión del propietario, 2026-10-22):
 * un integrante (activo o exintegrante) ve un ciclo revelado si
 *   (a) se reveló ANTES de su primer ingreso al club (historial previo, incluido lo importado de WhatsApp), o
 *   (b) se reveló dentro de uno de sus periodos de pertenencia [joined_at, left_at).
 * Se ocultan los huecos entre salida y reingreso y todo lo revelado después de salir.
 * Quien nunca fue integrante (sin periodos) no ve nada: min() sobre vacío es NULL.
 *
 * `c` es el alias SQL de la tabla cycles; `user` es el placeholder del usuario (p. ej. "$2").
 */
export function visibleCycleSql(c: string, user: string): string {
  return `(${c}.status='revealed' AND ${c}.revealed_at IS NOT NULL AND (
    ${c}.revealed_at < (SELECT min(p0.joined_at) FROM membership_periods p0 WHERE p0.group_id=${c}.group_id AND p0.user_id=${user})
    OR EXISTS (SELECT 1 FROM membership_periods mp WHERE mp.group_id=${c}.group_id AND mp.user_id=${user}
      AND ${c}.revealed_at>=mp.joined_at AND (mp.left_at IS NULL OR ${c}.revealed_at<mp.left_at))))`;
}

/**
 * Revelación EN CURSO para esa persona: el club la activó en la app, la persona era integrante en ese momento
 * y todavía no llegó al final de las historias. Cada integrante avanza por su cuenta y el promedio final queda
 * oculto hasta su momento (PRODUCT_SPEC): mientras tanto, las notas de ese disco no aparecen fuera de la revelación.
 */
export function revealPendingSql(c: string, user: string): string {
  return `(EXISTS (SELECT 1 FROM reveal_events e JOIN memberships m ON m.group_id=${c}.group_id AND m.user_id=${user}
      AND m.status='active' AND m.joined_at<=e.revealed_at WHERE e.cycle_id=${c}.id)
    AND NOT EXISTS (SELECT 1 FROM reveal_views v WHERE v.cycle_id=${c}.id AND v.user_id=${user} AND v.completed_at IS NOT NULL))`;
}

/** Ciclo visible y ya «asentado» para esa persona (no hay una revelación suya a medio ver): sirve para notas y promedios. */
export function settledCycleSql(c: string, user: string): string {
  return `(${visibleCycleSql(c, user)} AND NOT ${revealPendingSql(c, user)})`;
}

/** Misma regla en TypeScript, para pruebas y lógica sin SQL. Intervalo semiabierto. */
export interface Period { joinedAt: Date; leftAt: Date | null }
export function cycleVisible(periods: readonly Period[], revealedAt: Date | null): boolean {
  if (!revealedAt || !periods.length) return false;
  const at = revealedAt.getTime();
  const first = Math.min(...periods.map((p) => p.joinedAt.getTime()));
  return at < first || periods.some((p) => at >= p.joinedAt.getTime() && (p.leftAt === null || at < p.leftAt.getTime()));
}
