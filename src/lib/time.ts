/** Lima (America/Lima) es UTC-5 fijo, sin horario de verano. Otras zonas con DST no están soportadas en V1. */
export const LIMA_OFFSET_MIN = -5 * 60;
const DAY = 86_400_000;

/** Primer "sábado 22:00 Lima" estrictamente posterior a `after`. */
export function nextSaturday22Lima(after: Date): Date {
  const lima = new Date(after.getTime() + LIMA_OFFSET_MIN * 60_000); // reloj de pared Lima como UTC
  const d = new Date(Date.UTC(lima.getUTCFullYear(), lima.getUTCMonth(), lima.getUTCDate(), 22, 0, 0));
  const diff = (6 - d.getUTCDay() + 7) % 7;
  d.setTime(d.getTime() + diff * DAY);
  let result = new Date(d.getTime() - LIMA_OFFSET_MIN * 60_000);
  if (result.getTime() <= after.getTime()) result = new Date(result.getTime() + 7 * DAY);
  return result;
}

/** Primer límite de la rejilla (anchor + k*cycleDays) que sea >= `atLeast`. */
export function boundaryAtLeast(anchor: Date, cycleDays: number, atLeast: Date): Date {
  const step = cycleDays * DAY;
  const k = Math.max(0, Math.ceil((atLeast.getTime() - anchor.getTime()) / step));
  return new Date(anchor.getTime() + k * step);
}

/** Objetivo del primer ciclo de un grupo nuevo: primer sábado 22:00 Lima con al menos 3 días de margen. */
export function firstTarget(now: Date): Date {
  return nextSaturday22Lima(new Date(now.getTime() + 3 * DAY));
}

export function fmtLima(d: Date | string, opts: Intl.DateTimeFormatOptions = {}): string {
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return "";
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    ...opts,
  }).format(dt);
}
