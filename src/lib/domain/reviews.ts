import type { Db } from "../db";
import { audit, requireMember } from "./groups";
import { DomainError, forbidden, invalid, notFound } from "./errors";

export interface MyReview {
  body: string;
  rating: number | null;
  quote: string | null;
  favTrack: string | null;
  top: string[];
  submitted: boolean;
  listened: boolean;
}

async function openListeningCycle(t: Db, cycleId: string, userId: string) {
  const c = await t.query<any>(`SELECT * FROM cycles WHERE id=$1 FOR UPDATE`, [cycleId]);
  if (!c[0]) throw notFound("Ciclo no encontrado.");
  await requireMember(t, userId, c[0].group_id);
  if (c[0].status === "revealed") throw new DomainError("LOCKED", "La revelación ya ocurrió: las reseñas están bloqueadas. Puedes añadir una reevaluación aparte.");
  if (c[0].status !== "listening") throw invalid("Todavía no hay álbum para reseñar.");
  return c[0];
}

export async function setListened(db: Db, userId: string, cycleId: string, listened: boolean) {
  await db.tx(async (t) => {
    await openListeningCycle(t, cycleId, userId);
    await t.query(
      `INSERT INTO listening (cycle_id, user_id, listened, listened_at) VALUES ($1,$2,$3::boolean, CASE WHEN $3::boolean THEN now() END)
       ON CONFLICT (cycle_id, user_id) DO UPDATE SET listened=$3::boolean, listened_at = CASE WHEN $3::boolean THEN COALESCE(listening.listened_at, now()) END`,
      [cycleId, userId, listened],
    );
  });
}

function parseRating(r: unknown): number | null {
  if (r === null || r === undefined || r === "") return null;
  const n = typeof r === "number" ? r : Number(r);
  if (!Number.isFinite(n) || !Number.isInteger(n * 2) || n < 1 || n > 10) throw invalid("La nota va del 1 al 10, en pasos de medio punto.");
  return n;
}

/** Top de canciones: lista ordenada de títulos (sin repetir, máx. 20, cada uno hasta 200 caracteres). */
export function parseTop(v: unknown): string[] {
  let arr: unknown = v;
  if (typeof v === "string") { try { arr = JSON.parse(v || "[]"); } catch { arr = []; } }
  if (!Array.isArray(arr)) return [];
  const out: string[] = [];
  for (const x of arr) {
    const t = String(x ?? "").trim().slice(0, 200);
    if (t && !out.includes(t)) out.push(t);
    if (out.length >= 20) break;
  }
  return out;
}

/** Frase destacada para la revelación: libre (máx. 280 caracteres). */
function validateQuote(_body: string, quote: string | null | undefined): string | null {
  const q = quote?.trim();
  if (!q) return null;
  if (q.length > 280) throw invalid("La frase destacada puede tener hasta 280 caracteres.");
  return q;
}

/** Genera una frase corta representativa de la reseña si no se colocó una manualmente. */
export function autoQuote(body: string): string | null {
  const clean = body.trim();
  if (!clean) return null;
  const first = clean.split(/[.\n!?]/)[0]?.trim();
  if (first && first.length >= 6 && first.length <= 200) return first;
  return clean.slice(0, 160).trim();
}

async function saveInternal(t: Db, cycleId: string, userId: string, input: { body: string; rating?: unknown; quote?: string | null; favTrack?: string | null; top?: unknown }, submit: boolean) {
  await openListeningCycle(t, cycleId, userId);
  const body = input.body ?? "";
  if (body.length > 8000) throw invalid("La reseña es demasiado larga (máx. 8,000 caracteres).");
  const rating = parseRating(input.rating);
  const quote = validateQuote(body, input.quote);
  const top = parseTop(input.top);
  const fav = top[0] ?? ((input.favTrack ?? "").trim().slice(0, 200) || null);
  const existing = await t.query<any>(`SELECT * FROM reviews WHERE cycle_id=$1 AND user_id=$2 FOR UPDATE`, [cycleId, userId]);
  const wasSubmitted = !!existing[0]?.submitted_at;
  if (submit || wasSubmitted) {
    const l = await t.query<{ listened: boolean }>(`SELECT listened FROM listening WHERE cycle_id=$1 AND user_id=$2`, [cycleId, userId]);
    if (!l[0]?.listened) throw invalid("Marca primero que escuchaste el álbum.");
    if (!body.trim()) throw invalid("La reseña es obligatoria.");
    if (rating === null) throw invalid("La nota es obligatoria: del 1 al 10.");
  }
  if (existing[0]) {
    await t.query(
      `UPDATE reviews SET body=$3, rating=$4, quote=$5, fav_track=$7, top=$8, updated_at=now(), submitted_at = CASE WHEN $6::boolean THEN COALESCE(submitted_at, now()) ELSE submitted_at END WHERE cycle_id=$1 AND user_id=$2`,
      [cycleId, userId, body, rating, quote, submit, fav, JSON.stringify(top)],
    );
  } else {
    await t.query(
      `INSERT INTO reviews (cycle_id,user_id,body,rating,quote,submitted_at,fav_track,top) VALUES ($1,$2,$3,$4,$5, CASE WHEN $6::boolean THEN now() END, $7, $8)`,
      [cycleId, userId, body, rating, quote, submit, fav, JSON.stringify(top)],
    );
  }
  if (!existing[0] || existing[0].body !== body || Number(existing[0].rating) !== rating) {
    await t.query(`INSERT INTO review_revisions (cycle_id,user_id,body,rating) VALUES ($1,$2,$3,$4)`, [cycleId, userId, body, rating]);
  }
  return { submitted: submit || wasSubmitted };
}

export const saveDraft = (db: Db, userId: string, cycleId: string, input: { body: string; rating?: unknown; quote?: string | null; favTrack?: string | null; top?: unknown }) =>
  db.tx((t) => saveInternal(t, cycleId, userId, input, false));

export const submitReview = (db: Db, userId: string, cycleId: string, input: { body: string; rating?: unknown; quote?: string | null; favTrack?: string | null; top?: unknown }) =>
  db.tx(async (t) => {
    const r = await saveInternal(t, cycleId, userId, input, true);
    const c = await t.query<{ group_id: string }>(`SELECT group_id FROM cycles WHERE id=$1`, [cycleId]);
    await audit(t, c[0].group_id, userId, "review_submitted", { cycle: cycleId });
    return r;
  });

/** Devuelve SOLO la reseña propia. No existe ninguna función que entregue reseñas ajenas antes de la revelación. */
export async function getMyReview(db: Db, userId: string, cycleId: string): Promise<MyReview> {
  const c = await db.query<{ group_id: string }>(`SELECT group_id FROM cycles WHERE id=$1`, [cycleId]);
  if (!c[0]) throw notFound();
  await requireMember(db, userId, c[0].group_id);
  const r = await db.query<any>(`SELECT body, rating, quote, fav_track, top, submitted_at FROM reviews WHERE cycle_id=$1 AND user_id=$2`, [cycleId, userId]);
  const l = await db.query<{ listened: boolean }>(`SELECT listened FROM listening WHERE cycle_id=$1 AND user_id=$2`, [cycleId, userId]);
  return {
    body: r[0]?.body ?? "",
    rating: r[0]?.rating == null ? null : Number(r[0].rating),
    quote: r[0]?.quote ?? null,
    favTrack: r[0]?.fav_track ?? null,
    top: Array.isArray(r[0]?.top) ? r[0].top : [],
    submitted: !!r[0]?.submitted_at,
    listened: !!l[0]?.listened,
  };
}

export interface Progress {
  total: number;
  submitted: number;
  listened: number;
  excepted: number;
  /** Quiénes faltan (todo el grupo lo ve; nunca notas ni texto). */
  missing: { userId: string; name: string; listened: boolean }[];
}

/** Conteos y quién falta, para todos los miembros (decisión del grupo, oct. 2026). Nunca notas ni texto. */
export async function progressFor(db: Db, userId: string, cycleId: string): Promise<Progress> {
  const c = await db.query<{ group_id: string }>(`SELECT group_id FROM cycles WHERE id=$1`, [cycleId]);
  if (!c[0]) throw notFound();
  await requireMember(db, userId, c[0].group_id);
  const rows = await db.query<any>(
    `SELECT u.id, u.display_name,
            (r.submitted_at IS NOT NULL) AS submitted, COALESCE(l.listened,false) AS listened, (e.user_id IS NOT NULL) AS excepted
       FROM memberships m JOIN users u ON u.id = m.user_id
       LEFT JOIN reviews r ON r.cycle_id=$2 AND r.user_id=u.id
       LEFT JOIN listening l ON l.cycle_id=$2 AND l.user_id=u.id
       LEFT JOIN cycle_exceptions e ON e.cycle_id=$2 AND e.user_id=u.id
      WHERE m.group_id=$1 AND m.status='active' ORDER BY m.position`,
    [c[0].group_id, cycleId],
  );
  const p: Progress = {
    total: rows.length,
    submitted: rows.filter((r: any) => r.submitted).length,
    listened: rows.filter((r: any) => r.listened).length,
    excepted: rows.filter((r: any) => r.excepted && !r.submitted).length,
    missing: rows.filter((r: any) => !r.submitted).map((r: any) => ({ userId: r.id, name: r.display_name, listened: r.listened })),
  };
  return p;
}

export async function addReevaluation(db: Db, userId: string, cycleId: string, ratingRaw: unknown, note: string) {
  const c = await db.query<any>(`SELECT * FROM cycles WHERE id=$1`, [cycleId]);
  if (!c[0]) throw notFound();
  await requireMember(db, userId, c[0].group_id);
  if (c[0].status !== "revealed") throw forbidden("Solo puedes reevaluar después de la revelación.");
  const rating = parseRating(ratingRaw);
  if (rating === null) throw invalid("Indica una nota del 1 al 10.");
  await db.query(`INSERT INTO reevaluations (cycle_id,user_id,rating,note) VALUES ($1,$2,$3,$4)`, [cycleId, userId, rating, note.trim().slice(0, 1000) || null]);
}

/**
 * Reseña después de la revelación: para quien no alcanzó a entregar (o se unió después).
 * Queda marcada como tardía; no cambia la revelación ya hecha, pero entra al archivo y a las notas.
 */
export async function submitLateReview(db: Db, userId: string, cycleId: string, input: { body: string; rating?: unknown; top?: unknown }) {
  return db.tx(async (t) => {
    const c = await t.query<{ group_id: string; status: string }>(`SELECT group_id, status FROM cycles WHERE id=$1`, [cycleId]);
    if (!c[0]) throw notFound();
    await requireMember(t, userId, c[0].group_id);
    if (c[0].status !== "revealed") throw invalid("Este ciclo todavía no se reveló; usa la reseña normal.");
    const ex = await t.query<any>(`SELECT submitted_at FROM reviews WHERE cycle_id=$1 AND user_id=$2 FOR UPDATE`, [cycleId, userId]);
    if (ex[0]?.submitted_at) throw invalid("Ya tienes una reseña de este disco.");
    const rating = parseRating(input.rating);
    if (rating === null) throw invalid("La nota es obligatoria: del 1 al 10.");
    const body = (input.body ?? "").trim();
    if (!body) throw invalid("La reseña es obligatoria.");
    if (body.length > 8000) throw invalid("La reseña es demasiado larga (máx. 8,000 caracteres).");
    const top = parseTop(input.top);
    await t.query(
      `INSERT INTO reviews (cycle_id,user_id,body,rating,submitted_at,fav_track,top,late) VALUES ($1,$2,$3,$4,now(),$5,$6,true)
       ON CONFLICT (cycle_id,user_id) DO UPDATE SET body=$3, rating=$4, submitted_at=now(), fav_track=$5, top=$6, late=true, updated_at=now()`,
      [cycleId, userId, body, rating, top[0] ?? null, JSON.stringify(top)],
    );
    await t.query(`INSERT INTO listening (cycle_id,user_id,listened,listened_at) VALUES ($1,$2,true,now()) ON CONFLICT (cycle_id,user_id) DO UPDATE SET listened=true`, [cycleId, userId]);
    await t.query(`DELETE FROM ai_outputs WHERE key = ANY($1::text[])`, [[`sum:${cycleId}`, `wa:${cycleId}`, `wrapped:${cycleId}`]]);
  });
}

/**
 * Permite al líder reasignar una reseña existente de un usuario a otro miembro activo.
 */
export async function reassignReview(db: Db, ownerId: string, cycleId: string, fromUserId: string, toUserId: string) {
  if (fromUserId === toUserId) return;
  return db.tx(async (t) => {
    const c = await t.query<{ group_id: string }>(`SELECT group_id FROM cycles WHERE id=$1`, [cycleId]);
    if (!c[0]) throw notFound("Ciclo no encontrado.");
    const { requireOwner } = await import("./groups");
    await requireOwner(t, ownerId, c[0].group_id);
    const toMember = await t.query(`SELECT 1 FROM memberships WHERE group_id=$1 AND user_id=$2 AND status='active'`, [c[0].group_id, toUserId]);
    if (!toMember[0]) throw notFound("El destinatario no es un miembro activo del grupo.");
    const existing = await t.query(`SELECT 1 FROM reviews WHERE cycle_id=$1 AND user_id=$2`, [cycleId, toUserId]);
    if (existing[0]) throw invalid("Ese miembro ya tiene una reseña en este álbum.");
    await t.query(`UPDATE reviews SET user_id=$3 WHERE cycle_id=$1 AND user_id=$2`, [cycleId, fromUserId, toUserId]);
    await t.query(`UPDATE listening SET user_id=$3 WHERE cycle_id=$1 AND user_id=$2 ON CONFLICT DO NOTHING`, [cycleId, fromUserId, toUserId]);
    await t.query(`UPDATE reactions SET review_user_id=$3 WHERE cycle_id=$1 AND review_user_id=$2`, [cycleId, fromUserId, toUserId]);
    await audit(t, c[0].group_id, ownerId, "review_reassigned", { cycle: cycleId, from: fromUserId, to: toUserId });
  });
}

/**
 * Permite al líder asignar una reseña importada huérfana de WhatsApp directamente a un miembro.
 */
export async function assignOrphanReview(
  db: Db,
  ownerId: string,
  cycleId: string,
  toUserId: string,
  data: { body: string; rating: number; top?: string[]; favTrack?: string | null }
) {
  return db.tx(async (t) => {
    const c = await t.query<{ group_id: string; starts_at: Date }>(`SELECT group_id, starts_at FROM cycles WHERE id=$1`, [cycleId]);
    if (!c[0]) throw notFound("Ciclo no encontrado.");
    const { requireOwner } = await import("./groups");
    await requireOwner(t, ownerId, c[0].group_id);
    const toMember = await t.query(`SELECT 1 FROM memberships WHERE group_id=$1 AND user_id=$2 AND status='active'`, [c[0].group_id, toUserId]);
    if (!toMember[0]) throw notFound("Ese usuario no es miembro activo del grupo.");
    const top = Array.isArray(data.top) ? data.top : [];
    await t.query(
      `INSERT INTO reviews (cycle_id,user_id,body,rating,submitted_at,fav_track,top,imported)
       VALUES ($1,$2,$3,$4,now(),$5,$6,true)
       ON CONFLICT (cycle_id,user_id) DO UPDATE SET body=$3, rating=$4, submitted_at=now(), fav_track=$5, top=$6, imported=true`,
      [cycleId, toUserId, data.body.trim(), data.rating, data.favTrack ?? top[0] ?? null, JSON.stringify(top)],
    );
    await t.query(`INSERT INTO listening (cycle_id,user_id,listened,listened_at) VALUES ($1,$2,true,$3) ON CONFLICT DO NOTHING`, [cycleId, toUserId, c[0].starts_at]);
    await audit(t, c[0].group_id, ownerId, "orphan_review_assigned", { cycle: cycleId, to: toUserId });
  });
}
