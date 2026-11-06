import { visibleCycleSql } from "./visibility";
import type { Db } from "../db";
import { activeMemberIds, audit, notify, requireMember, requireOwner } from "./groups";
import { ensureOpenCycle } from "./cycles";
import { enqueueAlbumJob } from "../ai/workQueue";
import { DomainError, forbidden, invalid, notFound } from "./errors";

export interface Readiness {
  hasAlbum: boolean;
  required: string[];
  submitted: string[];
  missing: string[];
  excepted: string[];
  ready: boolean;
}

export async function readiness(db: Db, cycleId: string): Promise<Readiness> {
  const c = await db.query<any>(`SELECT * FROM cycles WHERE id=$1`, [cycleId]);
  if (!c[0]) throw notFound();
  const members = await activeMemberIds(db, c[0].group_id);
  const subs = await db.query<{ user_id: string }>(`SELECT user_id FROM reviews WHERE cycle_id=$1 AND submitted_at IS NOT NULL`, [cycleId]);
  const exc = await db.query<{ user_id: string }>(`SELECT user_id FROM cycle_exceptions WHERE cycle_id=$1`, [cycleId]);
  const submitted = members.filter((m) => subs.some((s) => s.user_id === m));
  const excepted = members.filter((m) => exc.some((e) => e.user_id === m) && !submitted.includes(m));
  const missing = members.filter((m) => !submitted.includes(m) && !excepted.includes(m));
  return {
    hasAlbum: c[0].status === "listening",
    required: members,
    submitted,
    missing,
    excepted,
    ready: c[0].status === "listening" && missing.length === 0 && submitted.length > 0,
  };
}

/**
 * Excepción por integrante. La fila del ciclo se bloquea dentro de la misma
 * transacción que modifica la excepción para serializarla frente a submit/reveal.
 * La operación es idempotente: repetir el mismo motivo no duplica avisos ni auditoría.
 */
export async function grantException(db: Db, ownerId: string, cycleId: string, userId: string, reason: string) {
  const why = reason.trim();
  if (why.length < 3) throw invalid("Indica el motivo de la excepción.");
  const normalizedReason = why.slice(0, 300);

  return db.tx(async (t) => {
    const c = await t.query<any>(`SELECT * FROM cycles WHERE id=$1 FOR UPDATE`, [cycleId]);
    if (!c[0]) throw notFound();
    await requireOwner(t, ownerId, c[0].group_id);
    if (c[0].status !== "listening") throw invalid("Solo se pueden registrar excepciones mientras el ciclo está en escucha.");

    const m = await t.query<{ display_name: string }>(
      `SELECT u.display_name FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.group_id=$1 AND m.user_id=$2 AND m.status='active'`,
      [c[0].group_id, userId],
    );
    if (!m[0]) throw notFound("Esa persona no es miembro activo.");

    const existing = await t.query<{ reason: string }>(
      `SELECT reason FROM cycle_exceptions WHERE cycle_id=$1 AND user_id=$2 FOR UPDATE`, [cycleId, userId]);
    if (existing[0] && existing[0].reason === normalizedReason) return { changed: false, updated: false };

    const r = await t.query(`SELECT 1 FROM reviews WHERE cycle_id=$1 AND user_id=$2 AND submitted_at IS NOT NULL`, [cycleId, userId]);
    if (r[0]) throw invalid("Esa persona ya entregó su reseña.");

    if (existing[0]) {
      await t.query(`UPDATE cycle_exceptions SET reason=$3, granted_by=$4 WHERE cycle_id=$1 AND user_id=$2`, [cycleId, userId, normalizedReason, ownerId]);
      await audit(t, c[0].group_id, ownerId, "exception_updated", { cycle: cycleId, user: userId, previousReason: existing[0].reason, reason: normalizedReason });
      return { changed: true, updated: true };
    }

    await t.query(`INSERT INTO cycle_exceptions (cycle_id,user_id,reason,granted_by) VALUES ($1,$2,$3,$4)`, [cycleId, userId, normalizedReason, ownerId]);
    const all = await activeMemberIds(t, c[0].group_id);
    await notify(t, c[0].group_id, all, "exception_granted", `El propietario permitió revelar sin la reseña de ${m[0].display_name}. Motivo: ${normalizedReason}`);
    await audit(t, c[0].group_id, ownerId, "exception_granted", { cycle: cycleId, user: userId, reason: normalizedReason });
    return { changed: true, updated: false };
  });
}

/** Revocar una excepción de forma serializable e idempotente. */
export async function revokeException(db: Db, ownerId: string, cycleId: string, userId: string) {
  return db.tx(async (t) => {
    const c = await t.query<any>(`SELECT * FROM cycles WHERE id=$1 FOR UPDATE`, [cycleId]);
    if (!c[0]) throw notFound();
    await requireOwner(t, ownerId, c[0].group_id);
    if (c[0].status !== "listening") throw invalid("El ciclo ya no admite cambios de excepciones.");
    const deleted = await t.query(`DELETE FROM cycle_exceptions WHERE cycle_id=$1 AND user_id=$2 RETURNING user_id`, [cycleId, userId]);
    if (!deleted[0]) return { changed: false };
    await audit(t, c[0].group_id, ownerId, "exception_revoked", { cycle: cycleId, user: userId });
    return { changed: true };
  });
}

/** Pueden activar la revelación el propietario del club o quien recomendó el álbum del ciclo (decisión 2026-11-06). */
export async function requireRevealer(t: Db, userId: string, cycle: { group_id: string; picker_id: string }) {
  if (cycle.picker_id === userId) return requireMember(t, userId, cycle.group_id);
  try {
    await requireOwner(t, userId, cycle.group_id);
  } catch {
    throw forbidden("Solo el propietario o quien recomendó el álbum pueden revelar.");
  }
}

/**
 * Revelación: transacción atómica e idempotente, por el propietario o quien recomendó el álbum.
 * El bloqueo FOR UPDATE del ciclo serializa clics concurrentes y envíos simultáneos de reseñas.
 */
export async function revealCycle(db: Db, ownerId: string, cycleId: string, now = new Date()) {
  const result = await db.tx(async (t) => {
    const c = await t.query<any>(`SELECT * FROM cycles WHERE id=$1 FOR UPDATE`, [cycleId]);
    if (!c[0]) throw notFound("Ciclo no encontrado.");
    await requireRevealer(t, ownerId, c[0]);
    if (c[0].status === "revealed") {
      // Repeated reveal repairs a missing background job without duplicating it.
      if (c[0].album_id) await enqueueAlbumJob(t,c[0].group_id,c[0].album_id,ownerId,"album_research");
      return { already: true, groupId: c[0].group_id };
    }
    if (c[0].status !== "listening") throw invalid("Este ciclo todavía no tiene álbum.");
    const r = await readiness(t, cycleId);
    if (!r.ready) throw new DomainError("NOT_READY", `Faltan ${r.missing.length} reseña(s). Cuando entreguen todos —o registres una excepción— podrás revelar.`);
    // Guardar una instantánea de la carátula y sus colores: cambiar metadatos en el futuro
    // no altera la apariencia original del Wrapped que vio el club.
    const [cover] = await t.query<{ cover_url: string | null; palette: string[] | null }>(
      `SELECT a.cover_url, a.palette FROM albums a WHERE a.id=$1`, [c[0].album_id]);
    await t.query(`INSERT INTO reveal_events (cycle_id, revealed_by, revealed_at, voters, abstained, cover_url, cover_palette)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`, [
      cycleId, ownerId, now, JSON.stringify(r.submitted), JSON.stringify(r.excepted), cover?.cover_url ?? null,
      cover?.palette ? JSON.stringify(cover.palette) : null,
    ]);
    await t.query(`UPDATE cycles SET status='revealed', revealed_at=$2, revealed_by=$3 WHERE id=$1`, [cycleId, now, ownerId]);
    await enqueueAlbumJob(t,c[0].group_id,c[0].album_id,ownerId,"album_research");
    await audit(t, c[0].group_id, ownerId, "revealed", { cycle: cycleId, voters: r.submitted.length, abstained: r.excepted.length });
    await notify(t, c[0].group_id, r.required, "revealed", "Ya se reveló el álbum. Entra a ver qué dijo cada uno.");
    return { already: false, groupId: c[0].group_id };
  });
  // Reparación idempotente: también al repetir una revelación ya completada,
  // asegurar el ciclo siguiente cubre una caída entre el commit de reveal y su creación.
  // ensureOpenCycle bloquea el grupo y reutiliza el ciclo abierto si ya existe.
  await ensureOpenCycle(db, result.groupId, now);
  return result;
}

export interface Perspective {
  userId: string;
  name: string;
  color: string;
  rating: number;
  quote: string | null;
  favTrack: string | null;
  top: string[];
  late?: boolean;
  /** Lo más fuerte de su reseña: su frase destacada o el comienzo de lo que escribió. */
  excerpt?: string | null;
  /** true si `excerpt` es el resumen de El Rajao (no una cita textual). */
  summarized?: boolean;
}
export interface RevealPayload {
  cycleId: string;
  album: { title: string; artist: string; coverUrl: string | null; palette: string[] | null; releaseDate: string | null };
  picker: { name: string; color: string } | null;
  perspectives: Perspective[];
  abstained: { name: string }[];
  stats: { mean: number; min: number; max: number; spread: number; votes: number; summary: string };
}

export function buildStats(ps: { name: string; rating: number }[]) {
  const n = ps.length;
  const mean = n ? ps.reduce((a, p) => a + p.rating, 0) / n : 0;
  const sorted = [...ps].sort((a, b) => a.rating - b.rating);
  const min = sorted[0]?.rating ?? 0;
  const max = sorted[n - 1]?.rating ?? 0;
  const sd = n ? Math.sqrt(ps.reduce((a, p) => a + (p.rating - mean) ** 2, 0) / n) : 0;
  let summary = `Media ${mean.toFixed(1)} sobre ${n} voto${n === 1 ? "" : "s"}.`;
  if (n >= 2) {
    if (max === min) summary += ` Todas las notas coinciden en ${max}.`;
    else summary += ` Mayor distancia: ${sorted[n - 1].name} (${max}) y ${sorted[0].name} (${min}).`;
  }
  return { mean: Math.round(mean * 10) / 10, min, max, spread: Math.round(sd * 10) / 10, votes: n, summary };
}

/**
 * ÚNICO punto que entrega reseñas ajenas. Exige: ser miembro del grupo del ciclo y que el ciclo esté REVELADO
 * (verificado dentro de la misma consulta). Sin revelación, lanza error sin leer ninguna reseña.
 */
export async function getRevealPayload(db: Db, userId: string, cycleId: string): Promise<RevealPayload> {
  // 1) pertenencia actual o pasada al club del ciclo; 2) ciclo revelado; 3) revelación dentro de un intervalo de membresía.
  const c = await db.query<any>(
    `SELECT c.id, c.group_id, c.status, c.picker_id, m.status AS member_status FROM cycles c
       JOIN memberships m ON m.group_id = c.group_id AND m.user_id = $2 AND m.status IN ('active','left')
      WHERE c.id = $1`,
    [cycleId, userId],
  );
  if (!c[0]) throw forbidden("No tienes acceso a este ciclo.");
  if (c[0].status !== "revealed") {
    // A un exintegrante no se le confirma el estado de ciclos posteriores.
    if (c[0].member_status !== "active") throw forbidden("No tienes acceso a este ciclo.");
    throw new DomainError("NOT_REVEALED", "La revelación aún no ocurrió.");
  }
  const inPeriod = await db.query(`SELECT 1 FROM cycles c WHERE c.id=$1 AND ${visibleCycleSql("c", "$2")}`, [cycleId, userId]);
  if (!inPeriod[0]) throw forbidden("No tienes acceso a este ciclo.");
  const al = await db.query<any>(`SELECT a.* FROM albums a JOIN cycles c ON c.album_id=a.id WHERE c.id=$1`, [cycleId]);
  const [coverAtReveal] = await db.query<{ cover_url: string | null; cover_palette: string[] | null }>(
    `SELECT cover_url,cover_palette FROM reveal_events WHERE cycle_id=$1`, [cycleId]);
  const rows = await db.query<any>(
    `SELECT u.id, u.display_name, u.avatar_color, r.rating, r.quote, r.fav_track, r.top, r.late, left(r.body, 600) AS body
       FROM reviews r JOIN users u ON u.id = r.user_id
      WHERE r.cycle_id=$1 AND r.submitted_at IS NOT NULL AND r.late=false ORDER BY r.submitted_at`,
    [cycleId],
  );
  const perspectives: Perspective[] = rows.map((r: any) => ({ userId: r.id, name: r.display_name, color: r.avatar_color, rating: Number(r.rating), quote: r.quote ?? null, favTrack: r.fav_track ?? null, top: Array.isArray(r.top) ? r.top : [], late: !!r.late, excerpt: excerptOf(r.quote, r.body) }));
  const abst = await db.query<any>(
    `SELECT u.display_name FROM cycle_exceptions e JOIN users u ON u.id=e.user_id
      WHERE e.cycle_id=$1 AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.cycle_id=e.cycle_id AND r.user_id=e.user_id AND r.submitted_at IS NOT NULL)`,
    [cycleId],
  );
  const a = al[0];
  const pk = await db.query<any>(`SELECT display_name, avatar_color FROM users WHERE id=$1`, [c[0].picker_id]);
  return {
    cycleId,
    album: { title: a.title, artist: a.artist, coverUrl: coverAtReveal ? coverAtReveal.cover_url : a.cover_url, palette: coverAtReveal ? coverAtReveal.cover_palette : a.palette ?? null, releaseDate: a.release_date },
    picker: pk[0] ? { name: pk[0].display_name, color: pk[0].avatar_color } : null,
    perspectives,
    abstained: abst.map((x: any) => ({ name: x.display_name })),
    stats: buildStats(perspectives),
  };
}

/** Reseñas completas, solo tras la revelación y con las mismas comprobaciones de acceso. */
export async function getRevealedReviews(db: Db, userId: string, cycleId: string) {
  await getRevealPayload(db, userId, cycleId); // lanza si no corresponde
  const rows = await db.query<any>(
    `SELECT u.id AS user_id, u.display_name, u.avatar_color, r.rating, r.body, r.quote, r.fav_track, r.top, r.late, r.imported
       FROM reviews r JOIN users u ON u.id=r.user_id WHERE r.cycle_id=$1 AND r.submitted_at IS NOT NULL ORDER BY r.submitted_at`,
    [cycleId],
  );
  const reevals = await db.query<any>(
    `SELECT e.user_id, u.display_name, e.rating, e.note, e.created_at FROM reevaluations e JOIN users u ON u.id=e.user_id WHERE e.cycle_id=$1 ORDER BY e.created_at`,
    [cycleId],
  );
  const comments = await db.query<any>(
    `SELECT c.id, c.user_id, u.display_name, c.body, c.created_at FROM comments c JOIN users u ON u.id=c.user_id WHERE c.cycle_id=$1 ORDER BY c.created_at`,
    [cycleId],
  );
  const reactions = await db.query<any>(`SELECT review_user_id, user_id, emoji FROM reactions WHERE cycle_id=$1`, [cycleId]);
  return { reviews: rows, reevaluations: reevals, comments, reactions };
}

export async function addComment(db: Db, userId: string, cycleId: string, body: string) {
  const c = await db.query<any>(`SELECT * FROM cycles WHERE id=$1`, [cycleId]);
  if (!c[0]) throw notFound();
  await requireMember(db, userId, c[0].group_id);
  if (c[0].status !== "revealed") throw forbidden("Los comentarios se abren tras la revelación.");
  if (!body.trim() || body.length > 1000) throw invalid("El comentario debe tener entre 1 y 1,000 caracteres.");
  await db.query(`INSERT INTO comments (cycle_id,user_id,body) VALUES ($1,$2,$3)`, [cycleId, userId, body.trim()]);
}

export async function toggleReaction(db: Db, userId: string, cycleId: string, reviewUserId: string, emoji: string) {
  const c = await db.query<any>(`SELECT * FROM cycles WHERE id=$1`, [cycleId]);
  if (!c[0]) throw notFound();
  await requireMember(db, userId, c[0].group_id);
  if (c[0].status !== "revealed") throw forbidden("Las reacciones se abren tras la revelación.");
  const ex = await db.query<{ emoji: string }>(`SELECT emoji FROM reactions WHERE cycle_id=$1 AND review_user_id=$2 AND user_id=$3`, [cycleId, reviewUserId, userId]);
  if (ex[0]?.emoji === emoji) {
    await db.query(`DELETE FROM reactions WHERE cycle_id=$1 AND review_user_id=$2 AND user_id=$3`, [cycleId, reviewUserId, userId]);
  } else {
    await db.query(
      `INSERT INTO reactions (cycle_id,review_user_id,user_id,emoji) VALUES ($1,$2,$3,$4) ON CONFLICT (cycle_id,review_user_id,user_id) DO UPDATE SET emoji=$4`,
      [cycleId, reviewUserId, userId, emoji],
    );
  }
}

/** Top del grupo: cada top individual reparte puntos por posición (el 1.º vale más). Devuelve los 3 más votados. */
export function groupTop(ps: { top: string[] }[], n = 3): { title: string; points: number; votes: number }[] {
  const score = new Map<string, { points: number; votes: number }>();
  for (const p of ps) {
    const k = p.top.length;
    p.top.forEach((t, i) => {
      const e = score.get(t) ?? { points: 0, votes: 0 };
      e.points += k - i;
      e.votes += 1;
      score.set(t, e);
    });
  }
  return [...score.entries()].map(([title, e]) => ({ title, ...e })).sort((a, b) => b.points - a.points || b.votes - a.votes || a.title.localeCompare(b.title)).slice(0, n);
}

/** Frase para la historia de cada persona: la que eligió como destacada o las primeras oraciones (máx. ~170 caracteres). */
export function excerptOf(quote: string | null, body: string | null): string | null {
  const q = (quote ?? "").trim();
  const b = String(body ?? "").replace(/\s+/g, " ").trim();
  // Una «frase» que es solo el comienzo cortado de la reseña no sirve: se usan oraciones completas.
  const cut = q && b.startsWith(q) && !/[.!?…»"”]$/.test(q);
  if (q && !cut) return q;
  if (!b) return null;
  const parts = b.split(/(?<=[.!?…])\s+/);
  let out = "";
  for (const p of parts) { if ((out + " " + p).trim().length > 260) break; out = (out + " " + p).trim(); }
  return out || b.slice(0, 240).replace(/\s+\S*$/, "") + "…";
}
