import type { Db } from "../db";
import { activeMemberIds, audit, notify, requireMember, requireOwner } from "./groups";
import { ensureOpenCycle } from "./cycles";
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

/** Excepción al 4/4: solo el propietario, con motivo, aviso al grupo y auditoría. No revela nada por sí sola. */
export async function grantException(db: Db, ownerId: string, cycleId: string, userId: string, reason: string) {
  const c = await db.query<any>(`SELECT * FROM cycles WHERE id=$1`, [cycleId]);
  if (!c[0]) throw notFound();
  await requireOwner(db, ownerId, c[0].group_id);
  if (c[0].status !== "listening") throw invalid("Solo se pueden registrar excepciones mientras el ciclo está en escucha.");
  const why = reason.trim();
  if (why.length < 3) throw invalid("Indica el motivo de la excepción.");
  await db.tx(async (t) => {
    const r = await t.query(`SELECT 1 FROM reviews WHERE cycle_id=$1 AND user_id=$2 AND submitted_at IS NOT NULL`, [cycleId, userId]);
    if (r[0]) throw invalid("Esa persona ya entregó su reseña.");
    const m = await t.query<{ display_name: string }>(
      `SELECT u.display_name FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.group_id=$1 AND m.user_id=$2 AND m.status='active'`,
      [c[0].group_id, userId],
    );
    if (!m[0]) throw notFound("Esa persona no es miembro activo.");
    await t.query(`INSERT INTO cycle_exceptions (cycle_id,user_id,reason,granted_by) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`, [cycleId, userId, why.slice(0, 300), ownerId]);
    const all = await activeMemberIds(t, c[0].group_id);
    await notify(t, c[0].group_id, all, "exception_granted", `El propietario permitió revelar sin la reseña de ${m[0].display_name}. Motivo: ${why.slice(0, 300)}`);
    await audit(t, c[0].group_id, ownerId, "exception_granted", { cycle: cycleId, user: userId, reason: why });
  });
}

export async function revokeException(db: Db, ownerId: string, cycleId: string, userId: string) {
  const c = await db.query<any>(`SELECT * FROM cycles WHERE id=$1`, [cycleId]);
  if (!c[0]) throw notFound();
  await requireOwner(db, ownerId, c[0].group_id);
  if (c[0].status !== "listening") throw invalid("El ciclo ya no admite cambios de excepciones.");
  await db.query(`DELETE FROM cycle_exceptions WHERE cycle_id=$1 AND user_id=$2`, [cycleId, userId]);
  await audit(db, c[0].group_id, ownerId, "exception_revoked", { cycle: cycleId, user: userId });
}

/**
 * Revelación: transacción atómica e idempotente, solo propietario.
 * El bloqueo FOR UPDATE del ciclo serializa clics concurrentes y envíos simultáneos de reseñas.
 */
export async function revealCycle(db: Db, ownerId: string, cycleId: string, now = new Date()) {
  const result = await db.tx(async (t) => {
    const c = await t.query<any>(`SELECT * FROM cycles WHERE id=$1 FOR UPDATE`, [cycleId]);
    if (!c[0]) throw notFound("Ciclo no encontrado.");
    await requireOwner(t, ownerId, c[0].group_id);
    if (c[0].status === "revealed") return { already: true, groupId: c[0].group_id };
    if (c[0].status !== "listening") throw invalid("Este ciclo todavía no tiene álbum.");
    const r = await readiness(t, cycleId);
    if (!r.ready) throw new DomainError("NOT_READY", `Faltan ${r.missing.length} reseña(s). Cuando entreguen todos —o registres una excepción— podrás revelar.`);
    await t.query(`INSERT INTO reveal_events (cycle_id, revealed_by, revealed_at, voters, abstained) VALUES ($1,$2,$3,$4,$5)`, [
      cycleId, ownerId, now, JSON.stringify(r.submitted), JSON.stringify(r.excepted),
    ]);
    await t.query(`UPDATE cycles SET status='revealed', revealed_at=$2, revealed_by=$3 WHERE id=$1`, [cycleId, now, ownerId]);
    await audit(t, c[0].group_id, ownerId, "revealed", { cycle: cycleId, voters: r.submitted.length, abstained: r.excepted.length });
    await notify(t, c[0].group_id, r.required, "revealed", "Ya se reveló el álbum. Entra a ver qué dijo cada uno.");
    return { already: false, groupId: c[0].group_id };
  });
  if (!result.already) await ensureOpenCycle(db, result.groupId, now); // activa el siguiente turno, fuera de la revelación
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
  const c = await db.query<any>(
    `SELECT c.id, c.group_id, c.status, c.picker_id FROM cycles c
       JOIN memberships m ON m.group_id = c.group_id AND m.user_id = $2 AND m.status IN ('active','left')
      WHERE c.id = $1`,
    [cycleId, userId],
  );
  if (!c[0]) throw forbidden("No tienes acceso a este ciclo.");
  if (c[0].status !== "revealed") throw new DomainError("NOT_REVEALED", "La revelación aún no ocurrió.");
  const al = await db.query<any>(`SELECT a.* FROM albums a JOIN cycles c ON c.album_id=a.id WHERE c.id=$1`, [cycleId]);
  const rows = await db.query<any>(
    `SELECT u.id, u.display_name, u.avatar_color, r.rating, r.quote, r.fav_track, r.top, r.late
       FROM reviews r JOIN users u ON u.id = r.user_id
      WHERE r.cycle_id=$1 AND r.submitted_at IS NOT NULL ORDER BY r.submitted_at`,
    [cycleId],
  );
  const perspectives: Perspective[] = rows.map((r: any) => ({ userId: r.id, name: r.display_name, color: r.avatar_color, rating: Number(r.rating), quote: r.quote ?? null, favTrack: r.fav_track ?? null, top: Array.isArray(r.top) ? r.top : [], late: !!r.late }));
  const abst = await db.query<any>(
    `SELECT u.display_name FROM cycle_exceptions e JOIN users u ON u.id=e.user_id
      WHERE e.cycle_id=$1 AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.cycle_id=e.cycle_id AND r.user_id=e.user_id AND r.submitted_at IS NOT NULL)`,
    [cycleId],
  );
  const a = al[0];
  const pk = await db.query<any>(`SELECT display_name, avatar_color FROM users WHERE id=$1`, [c[0].picker_id]);
  return {
    cycleId,
    album: { title: a.title, artist: a.artist, coverUrl: a.cover_url, palette: a.palette ?? null, releaseDate: a.release_date },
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
    `SELECT u.id AS user_id, u.display_name, u.avatar_color, r.rating, r.body, r.quote, r.fav_track, r.top, r.late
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
