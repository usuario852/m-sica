import { requestAlbumResearch } from "../ai/workQueue";
import type { Db } from "../db";
import { DOW_NAMES, defaultTarget, validCalendar, type ClubCalendar } from "../time";
import { classifyYtmUrl, cleanAltLink } from "../ytm";
import { audit, notify, activeMemberIds, requireMember, requireOwner } from "./groups";
import { DomainError, forbidden, invalid, notFound } from "./errors";

export interface AlbumInput {
  title: string;
  artist: string;
  releaseDate?: string | null;
  country?: string | null;
  label?: string | null;
  genres?: string[];
  coverUrl?: string | null;
  palette?: string[] | null;
  mbid?: string | null;
  edition?: string | null;
  tracklist?: { n: number; title: string; lengthMs?: number | null }[];
  context?: string | null;
  ytmUrl?: string | null;
  ytmConfirmed?: boolean;
  altLinks?: { label: string; url: string }[];
  source?: string;
  isFixture?: boolean;
  deezerId?: string | null;
}

export interface CycleRow {
  id: string;
  group_id: string;
  ordinal: number;
  picker_id: string;
  album_id: string | null;
  status: "awaiting_album" | "listening" | "revealed";
  starts_at: Date;
  target_at: Date;
  revealed_at: Date | null;
  pick_since?: Date | null;
}

export const PICK_HOURS_MIN = 12;
export const PICK_HOURS_MAX = 336;

/** Fin del plazo para elegir disco: desde que el turno empezó (la revelación anterior o el último cambio de turno). */
export function pickDeadline(cycle: Pick<CycleRow, "starts_at" | "pick_since">, pickHours: number): Date {
  const since = new Date(cycle.pick_since ?? cycle.starts_at);
  return new Date(since.getTime() + pickHours * 3_600_000);
}

export async function clubPickHours(db: Db, groupId: string): Promise<number> {
  const g = await db.query<{ pick_hours: number }>(`SELECT pick_hours FROM groups WHERE id=$1`, [groupId]);
  if (!g[0]) throw notFound("Grupo no encontrado.");
  return Number(g[0].pick_hours);
}

/** El propietario cambia el plazo para elegir disco (en horas). Se aplica también al turno en curso. */
export async function setPickHours(db: Db, ownerId: string, groupId: string, hours: unknown) {
  const h = Number(hours);
  if (!Number.isInteger(h) || h < PICK_HOURS_MIN || h > PICK_HOURS_MAX) throw invalid(`El plazo tiene que ser de ${PICK_HOURS_MIN} a ${PICK_HOURS_MAX} horas.`);
  return db.tx(async (t) => {
    await requireOwner(t, ownerId, groupId);
    const prev = await clubPickHours(t, groupId);
    await t.query(`UPDATE groups SET pick_hours=$2 WHERE id=$1`, [groupId, h]);
    await audit(t, groupId, ownerId, "pick_hours_changed", { from: prev, to: h });
    return h;
  });
}

/**
 * Turnos estrictos: si a quien le toca no eligió disco dentro del plazo, pierde el turno y elige el siguiente
 * en el orden del club. El nuevo turno tiene su propio plazo completo. Como la rotación sigue a quien eligió
 * por última vez, quien perdió el turno vuelve a elegir al final de la vuelta.
 * Idempotente y seguro ante llamadas concurrentes (bloquea el ciclo). Devuelve el ciclo si cambió de turno.
 */
export async function skipExpiredPick(db: Db, groupId: string, now = new Date()): Promise<CycleRow | null> {
  return db.tx(async (t) => {
    const c = await t.query<CycleRow>(`SELECT * FROM cycles WHERE group_id=$1 AND status='awaiting_album' FOR UPDATE`, [groupId]);
    if (!c[0]) return null;
    const hours = await clubPickHours(t, groupId);
    if (now.getTime() < pickDeadline(c[0], hours).getTime()) return null;
    const members = await activeMemberIds(t, groupId);
    if (members.length < 2) return null;
    const i = members.indexOf(c[0].picker_id);
    const next = members[(i + 1) % members.length];
    if (!next || next === c[0].picker_id) return null;
    const r = await t.query<CycleRow>(`UPDATE cycles SET picker_id=$2, pick_since=$3 WHERE id=$1 RETURNING *`, [c[0].id, next, now]);
    const names = await t.query<{ id: string; display_name: string }>(`SELECT id, display_name FROM users WHERE id = ANY($1::uuid[])`, [[c[0].picker_id, next]]);
    const nm = (id: string) => names.find((x) => x.id === id)?.display_name ?? "Alguien";
    await notify(t, groupId, members, "cycle_started", `${nm(c[0].picker_id)} no eligió a tiempo y pierde el turno: ahora elige ${nm(next)}.`);
    await audit(t, groupId, null, "turn_skipped", { cycle: c[0].id, from: c[0].picker_id, to: next, hours });
    return r[0];
  });
}

/** Aplica skipExpiredPick a todos los clubes (lo llama el cron horario). */
export async function skipAllExpiredPicks(db: Db, now = new Date()): Promise<number> {
  const gs = await db.query<{ group_id: string }>(`SELECT DISTINCT group_id FROM cycles WHERE status='awaiting_album'`);
  let n = 0;
  for (const g of gs) if (await skipExpiredPick(db, g.group_id, now)) n++;
  return n;
}

/**
 * Devuelve el ciclo abierto del grupo; si no hay ninguno, crea el siguiente.
 * Solo existe un ciclo no revelado por grupo (índice único parcial). El siguiente turno
 * no se activa hasta que el actual se revela.
 */
export async function ensureOpenCycle(db: Db, groupId: string, now = new Date()): Promise<CycleRow> {
  return db.tx(async (t) => {
    const g = await t.query<any>(`SELECT reveal_dow, reveal_time FROM groups WHERE id=$1 FOR UPDATE`, [groupId]);
    if (!g[0]) throw notFound("Grupo no encontrado.");
    const open = await t.query<CycleRow>(`SELECT * FROM cycles WHERE group_id=$1 AND status <> 'revealed'`, [groupId]);
    if (open[0]) return open[0];
    const last = await t.query<{ ordinal: number }>(`SELECT COALESCE(max(ordinal),0) AS ordinal FROM cycles WHERE group_id=$1`, [groupId]);
    const ordinal = last[0].ordinal + 1;
    const members = await activeMemberIds(t, groupId);
    if (members.length === 0) throw invalid("El grupo no tiene miembros activos.");
    // El turno sigue al de quien trajo el último disco, en el orden del grupo (el líder puede reordenarlo).
    const prev = await t.query<{ picker_id: string }>(`SELECT picker_id FROM cycles WHERE group_id=$1 ORDER BY ordinal DESC LIMIT 1`, [groupId]);
    const pi = prev[0] ? members.indexOf(prev[0].picker_id) : -1;
    const picker = pi >= 0 ? members[(pi + 1) % members.length] : members[(ordinal - 1) % members.length];
    const target = defaultTarget(now, calendarOf(g[0]));
    const r = await t.query<CycleRow>(
      `INSERT INTO cycles (group_id, ordinal, picker_id, starts_at, target_at) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [groupId, ordinal, picker, now, target],
    );
    const nm = await t.query<{ display_name: string }>(`SELECT display_name FROM users WHERE id=$1`, [picker]);
    await notify(t, groupId, members, "cycle_started", `Nuevo turno: ${nm[0].display_name} elige el álbum.`);
    return r[0];
  });
}

function calendarOf(row: { reveal_dow: number; reveal_time: string }): ClubCalendar {
  return validCalendar(row.reveal_dow, row.reveal_time) ?? { dow: 0, time: "22:00" };
}

/** Calendario del club (día y hora de revelación por defecto, hora de Lima). */
export async function clubCalendar(db: Db, groupId: string): Promise<ClubCalendar> {
  const g = await db.query<any>(`SELECT reveal_dow, reveal_time FROM groups WHERE id=$1`, [groupId]);
  if (!g[0]) throw notFound("Grupo no encontrado.");
  return calendarOf(g[0]);
}

/**
 * El propietario cambia el día y la hora de revelación por defecto del club.
 * Se aplica a los ciclos que empiecen o elijan disco desde ahora; el cierre del ciclo en curso no se mueve.
 */
export async function setClubCalendar(db: Db, ownerId: string, groupId: string, dow: unknown, time: unknown) {
  const cal = validCalendar(dow, time);
  if (!cal) throw invalid("Elige un día de la semana y una hora válidos.");
  return db.tx(async (t) => {
    await requireOwner(t, ownerId, groupId);
    const prev = await clubCalendar(t, groupId);
    await t.query(`UPDATE groups SET reveal_dow=$2, reveal_time=$3 WHERE id=$1`, [groupId, cal.dow, cal.time]);
    await audit(t, groupId, ownerId, "calendar_changed", { from: prev, to: cal });
    return cal;
  });
}

export function calendarLabel(cal: ClubCalendar): string {
  return `${DOW_NAMES[cal.dow]} ${cal.time}`;
}

/** Hora de Lima (UTC-5, sin horario de verano) a instante UTC. */
export function limaToUtc(date: string, time: string): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  const t = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!d || !t) return null;
  const [y, m, dd] = [Number(d[1]), Number(d[2]), Number(d[3])];
  const [h, mi] = [Number(t[1]), Number(t[2])];
  if (m < 1 || m > 12 || dd < 1 || dd > 31 || h > 23 || mi > 59) return null;
  return new Date(Date.UTC(y, m - 1, dd, h + 5, mi));
}

/** El propietario o el recomendador de turno cambian la hora de cierre del ciclo abierto. No revela nada por sí sola. */
export async function setTarget(db: Db, userId: string, cycleId: string, target: Date, now = new Date()) {
  return db.tx(async (t) => {
    const c = await t.query<CycleRow>(`SELECT * FROM cycles WHERE id=$1 FOR UPDATE`, [cycleId]);
    if (!c[0]) throw notFound("Ciclo no encontrado.");
    const isPicker = c[0].picker_id === userId;
    if (!isPicker) await requireOwner(t, userId, c[0].group_id);
    else await requireMember(t, userId, c[0].group_id);
    if (c[0].status === "revealed") throw invalid("Ese ciclo ya se reveló.");
    if (!(target instanceof Date) || isNaN(target.getTime())) throw invalid("Fecha u hora no válida.");
    if (target.getTime() < now.getTime() + 5 * 60_000) throw invalid("La hora de cierre tiene que ser al menos 5 minutos en el futuro.");
    if (target.getTime() > now.getTime() + 60 * 86_400_000) throw invalid("Como máximo, 60 días desde hoy.");
    await t.query(`UPDATE cycles SET target_at=$2 WHERE id=$1`, [cycleId, target]);
    const members = await activeMemberIds(t, c[0].group_id);
    const when = new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(target);
    await notify(t, c[0].group_id, members.filter((m) => m !== userId), "deadline_changed", `Nueva hora de cierre: ${when}.`);
    await audit(t, c[0].group_id, userId, "deadline_changed", { cycle: cycleId, from: c[0].target_at, to: target.toISOString() });
  });
}

function validateAlbum(a: AlbumInput) {
  const title = a.title?.trim();
  const artist = a.artist?.trim();
  if (!title || title.length > 200) throw invalid("El título del álbum es obligatorio (máx. 200 caracteres).");
  if (!artist || artist.length > 200) throw invalid("El artista es obligatorio (máx. 200 caracteres).");
  let ytmUrl: string | null = null;
  let ytmKind: string | null = null;
  if (a.ytmUrl && a.ytmUrl.trim()) {
    const c = classifyYtmUrl(a.ytmUrl);
    if (c.kind === "invalid") throw invalid(c.warning ?? "Enlace de YouTube Music no válido.");
    if (!c.confident && !a.ytmConfirmed) {
      throw new DomainError("NEEDS_CONFIRMATION", c.warning ?? "Confirma que este enlace corresponde al álbum.");
    }
    ytmUrl = c.url;
    ytmKind = c.kind;
  }
  if (a.coverUrl && !(a.isFixture && a.coverUrl.startsWith("/api/cover/"))) {
    try {
      const u = new URL(a.coverUrl);
      if (u.protocol !== "https:") throw new Error();
    } catch {
      throw invalid("La portada debe ser una URL https válida.");
    }
  }
  const alt = (a.altLinks ?? []).map((l) => cleanAltLink(l.label, l.url)).filter(Boolean);
  return { title, artist, ytmUrl, ytmKind, alt };
}

async function insertAlbum(t: Db, groupId: string, a: AlbumInput) {
  const v = validateAlbum(a);
  const r = await t.query<{ id: string }>(
    `INSERT INTO albums (group_id,title,artist,release_date,country,label,genres,cover_url,palette,mbid,edition,tracklist,context,ytm_url,ytm_kind,alt_links,source,is_fixture,deezer_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING id`,
    [
      groupId, v.title, v.artist, a.releaseDate ?? null, a.country ?? null, a.label ?? null, a.genres ?? [], a.coverUrl ?? null,
      a.palette ? JSON.stringify(a.palette) : null, a.mbid ?? null, a.edition ?? null, JSON.stringify(a.tracklist ?? []), a.context ?? null,
      v.ytmUrl, v.ytmKind, JSON.stringify(v.alt), a.source ?? "manual", a.isFixture ?? false, a.deezerId ?? null,
    ],
  );
  return r[0].id;
}

/** Solo el recomendador de turno elige el álbum del ciclo (y el propietario puede corregir metadatos después). */
/** Normaliza para comparar títulos y artistas: minúsculas, sin tildes, sin signos ni "the"/"los" iniciales. */
export function normKey(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\(.*?\)|\[.*?\]/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/^(the|los|las|el|la) /, "")
    .trim();
}

export const ARTIST_COOLDOWN = 8;

export interface PastAlbum { titleKey: string; artistKey: string; ordinal: number; title: string; artist: string }

export async function pastAlbums(db: Db, groupId: string): Promise<PastAlbum[]> {
  const rows = await db.query<any>(
    `SELECT a.title, a.artist, c.ordinal FROM cycles c JOIN albums a ON a.id=c.album_id WHERE c.group_id=$1 AND a.is_fixture=false`,
    [groupId],
  );
  return rows.map((r: any) => ({ title: r.title, artist: r.artist, ordinal: r.ordinal, titleKey: normKey(r.title), artistKey: normKey(r.artist) }));
}

/** Curiosidad histórica: informa si el álbum o banda ya sonó antes, sin bloquear la elección. */
export function repeatReason(past: PastAlbum[], _ordinal: number, title: string, artist: string): string | null {
  const tk = normKey(title);
  const ak = normKey(artist);
  const albumHit = past.find((p) => p.titleKey === tk && p.artistKey === ak);
  if (albumHit) return `Ya se escuchó en la semana ${albumHit.ordinal}`;
  const artistHit = past.find((p) => p.artistKey === ak);
  if (artistHit) return `${artistHit.artist} ya sonó en la semana ${artistHit.ordinal}`;
  return null;
}

export async function chooseAlbum(db: Db, userId: string, cycleId: string, album: AlbumInput, customTarget?: Date | null) {
  return db.tx(async (t) => {
    const c = await t.query<CycleRow>(`SELECT * FROM cycles WHERE id=$1 FOR UPDATE`, [cycleId]);
    if (!c[0]) throw notFound("Ciclo no encontrado.");
    await requireMember(t, userId, c[0].group_id);
    if (c[0].picker_id !== userId) throw forbidden("Este turno no te corresponde.");
    if (c[0].status !== "awaiting_album") throw invalid("Este ciclo ya tiene álbum. Pide al propietario que corrija los datos si hace falta.");
    const id = await insertAlbum(t, c[0].group_id, album);
    const now = new Date();
    const defTarget = defaultTarget(now, await clubCalendar(t, c[0].group_id));
    const target = customTarget && !isNaN(customTarget.getTime()) && customTarget.getTime() >= now.getTime() + 5 * 60_000 ? customTarget : defTarget;
    await t.query(`UPDATE cycles SET album_id=$2, status='listening', target_at=$3 WHERE id=$1`, [cycleId, id, target]);
    const members = await activeMemberIds(t, c[0].group_id);
    await notify(t, c[0].group_id, members.filter((m) => m !== userId), "album_chosen", `Ya hay álbum: ${album.title.trim()}, de ${album.artist.trim()}.`);
    await audit(t, c[0].group_id, userId, "album_chosen", { album: id, target: target.toISOString() });
    return id;
  });
}

/** Corrección de metadatos/enlaces por el recomendador o el propietario (no toca reseñas). */
export async function updateAlbum(db: Db, userId: string, albumId: string, patch: Partial<AlbumInput> & { palette?: string[] | null }) {
  const a = await db.query<any>(`SELECT * FROM albums WHERE id=$1`, [albumId]);
  if (!a[0]) throw notFound();
  const cyc = await db.query<CycleRow>(`SELECT * FROM cycles WHERE album_id=$1`, [albumId]);
  const isPicker = cyc[0]?.picker_id === userId;
  if (!isPicker) await requireOwner(db, userId, a[0].group_id);
  else await requireMember(db, userId, a[0].group_id);
  const merged: AlbumInput = {
    title: patch.title ?? a[0].title,
    artist: patch.artist ?? a[0].artist,
    ytmUrl: patch.ytmUrl !== undefined ? patch.ytmUrl : a[0].ytm_url,
    ytmConfirmed: patch.ytmConfirmed,
    coverUrl: patch.coverUrl !== undefined ? patch.coverUrl : a[0].cover_url,
    altLinks: patch.altLinks ?? a[0].alt_links,
    palette: patch.palette !== undefined ? patch.palette : a[0].palette,
  };
  const v = validateAlbum(merged);
  await db.query(
    `UPDATE albums SET title=$2, artist=$3, ytm_url=$4, ytm_kind=$5, cover_url=$6, alt_links=$7,
       release_date=COALESCE($8,release_date), label=COALESCE($9,label), country=COALESCE($10,country), context=COALESCE($11,context), edition=COALESCE($12,edition),
       palette=COALESCE($13,palette)
     WHERE id=$1`,
    [albumId, v.title, v.artist, v.ytmUrl, v.ytmKind, merged.coverUrl ?? null, JSON.stringify(v.alt), patch.releaseDate ?? null, patch.label ?? null, patch.country ?? null, patch.context ?? null, patch.edition ?? null, merged.palette ? JSON.stringify(merged.palette) : null],
  );
  await audit(db, a[0].group_id, userId, "album_updated", { album: albumId });
  // Evento para Oído: si cambia la identidad del disco, la investigación anterior ya no vale.
  if (v.title !== a[0].title || v.artist !== a[0].artist) {
    await db.query(`DELETE FROM ai_outputs WHERE group_id=$1 AND key = ANY($2::text[])`, [a[0].group_id, [`research1:${albumId}`, `story5:${albumId}`, `fail:webresearch:${albumId}`, `fail:story:${albumId}`]]);
    await requestAlbumResearch(db, a[0].group_id, albumId, userId);
  }
}

/** Inserta un álbum ya revelado (archivo/historial). Usado por fixtures e importaciones aprobadas. */
export { insertAlbum };
