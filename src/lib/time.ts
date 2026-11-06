/** Lima (America/Lima) es UTC-5 fijo, sin horario de verano. Otras zonas con DST no están soportadas en V1. */
export const LIMA_OFFSET_MIN = -5 * 60;
const DAY = 86_400_000;

/** Calendario de un club: día de la semana (0 = domingo … 6 = sábado) y hora «HH:MM» de Lima. */
export interface ClubCalendar { dow: number; time: string }
/** Valor inicial de cada club (decisión 2026-11-06): domingo 22:00, hora de Lima. */
export const DEFAULT_CALENDAR: ClubCalendar = { dow: 0, time: "22:00" };
export const DOW_NAMES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
export const MIN_LISTEN_DAYS = 3;

export function validCalendar(dow: unknown, time: unknown): ClubCalendar | null {
  const d = Number(dow);
  if (!Number.isInteger(d) || d < 0 || d > 6) return null;
  if (typeof time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  return { dow: d, time };
}

/** Primer «día `dow` a la hora `time` de Lima» estrictamente posterior a `after`. */
export function nextRevealLima(after: Date, cal: ClubCalendar): Date {
  const [h, m] = cal.time.split(":").map(Number);
  const lima = new Date(after.getTime() + LIMA_OFFSET_MIN * 60_000); // reloj de pared Lima como UTC
  const d = new Date(Date.UTC(lima.getUTCFullYear(), lima.getUTCMonth(), lima.getUTCDate(), h, m, 0));
  const diff = (cal.dow - d.getUTCDay() + 7) % 7;
  d.setTime(d.getTime() + diff * DAY);
  let result = new Date(d.getTime() - LIMA_OFFSET_MIN * 60_000);
  if (result.getTime() <= after.getTime()) result = new Date(result.getTime() + 7 * DAY);
  return result;
}

/** Cierre por defecto de un ciclo: el día y la hora del club, con al menos MIN_LISTEN_DAYS días para escuchar. */
export function defaultTarget(now: Date, cal: ClubCalendar = DEFAULT_CALENDAR): Date {
  return nextRevealLima(new Date(now.getTime() + MIN_LISTEN_DAYS * DAY), cal);
}

/** Primer "sábado 22:00 Lima" estrictamente posterior a `after`. */
export function nextSaturday22Lima(after: Date): Date {
  return nextRevealLima(after, { dow: 6, time: "22:00" });
}

/** Primer límite de la rejilla (anchor + k*cycleDays) que sea >= `atLeast`. */
export function boundaryAtLeast(anchor: Date, cycleDays: number, atLeast: Date): Date {
  const step = cycleDays * DAY;
  const k = Math.max(0, Math.ceil((atLeast.getTime() - anchor.getTime()) / step));
  return new Date(anchor.getTime() + k * step);
}

/** Objetivo del primer ciclo de un grupo nuevo: el calendario inicial con al menos 3 días de margen. */
export function firstTarget(now: Date): Date {
  return defaultTarget(now);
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
