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

export function parseRating(r: unknown): number | null {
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

async function saveInternal(t: Db, cycleId: string, userId: string, input: { body: string; rating?: unknown; quote?: string | null; favTrack?: string | null; top?: unknown }, submit: boolean, autosave = false) {
  await openListeningCycle(t, cycleId, userId);
  const body = input.body ?? "";
  if (body.length > 8000) throw invalid("La reseña es demasiado larga (máx. 8,000 caracteres).");
  const rating = parseRating(input.rating);
  const quote = validateQuote(body, input.quote);
  const top = parseTop(input.top);
  const fav = top[0] ?? ((input.favTrack ?? "").trim().slice(0, 200) || null);
  const existing = await t.query<any>(`SELECT * FROM reviews WHERE cycle_id=$1 AND user_id=$2 FOR UPDATE`, [cycleId, userId]);
  const wasSubmitted = !!existing[0]?.submitted_at;
  // Nunca permitir que una petición de autoguardado tardía modifique una reseña ya entregada.
  if (autosave && wasSubmitted) return { submitted: true };
  if (submit || wasSubmitted) {
    if (!body.trim()) throw invalid("La reseña es obligatoria.");
    if (rating === null) throw invalid("La nota es obligatoria: del 1 al 10.");
  }
  if (submit) {
    // Entregar la reseña implica escucha: no hay checkbox ni bloqueo de confirmación.
    await t.query(`INSERT INTO listening (cycle_id,user_id,listened,listened_at) VALUES ($1,$2,true,now()) ON CONFLICT (cycle_id,user_id) DO UPDATE SET listened=true, listened_at=COALESCE(listening.listened_at,now())`, [cycleId, userId]);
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

export const saveDraft = (db: Db, userId: string, cycleId: string, input: { body: string; rating?: unknown; quote?: string | null; favTrack?: string | null; top?: unknown }, autosave = false) =>
  db.tx((t) => saveInternal(t, cycleId, userId, input, false, autosave));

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
    missing: rows.filter((r: any) => !r.submitted && !r.excepted).map((r: any) => ({ userId: r.id, name: r.display_name, listened: r.listened })),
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
 * Queda marcada como tardía; no cambia el promedio ni la revelación histórica.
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
    const c = await t.query<{ group_id: string; status: string }>(`SELECT group_id, status FROM cycles WHERE id=$1 FOR UPDATE`, [cycleId]);
    if (!c[0]) throw notFound("Ciclo no encontrado.");
    if (c[0].status === "revealed") throw invalid("La historia revelada es inmutable.");
    const { requireOwner } = await import("./groups");
    await requireOwner(t, ownerId, c[0].group_id);
    if ((await t.query(`SELECT 1 FROM reveal_events WHERE cycle_id=$1`, [cycleId]))[0]) throw invalid("No se pueden reasignar reseñas de un Wrapped ya revelado; su historia es inmutable.");
    const toMember = await t.query(`SELECT 1 FROM memberships WHERE group_id=$1 AND user_id=$2 AND status='active'`, [c[0].group_id, toUserId]);
    if (!toMember[0]) throw notFound("El destinatario no es un miembro activo del grupo.");
    const existing = await t.query(`SELECT 1 FROM reviews WHERE cycle_id=$1 AND user_id=$2`, [cycleId, toUserId]);
    if (existing[0]) throw invalid("Ese miembro ya tiene una reseña en este álbum.");
    const source = await t.query(`SELECT 1 FROM reviews WHERE cycle_id=$1 AND user_id=$2 FOR UPDATE`, [cycleId, fromUserId]);
    if (!source[0]) throw notFound("La reseña de origen no existe.");
    await t.query(`UPDATE reviews SET user_id=$3 WHERE cycle_id=$1 AND user_id=$2`, [cycleId, fromUserId, toUserId]);
    // Las revisiones pertenecen a la reseña reasignada: no dejarlas con un autor huérfano.
    await t.query(`UPDATE review_revisions SET user_id=$3 WHERE cycle_id=$1 AND user_id=$2`, [cycleId, fromUserId, toUserId]);
    // UPDATE no acepta ON CONFLICT: copiar la escucha si hace falta y borrar la antigua.
    await t.query(`INSERT INTO listening (cycle_id,user_id,listened,listened_at)
      SELECT cycle_id,$3,listened,listened_at FROM listening WHERE cycle_id=$1 AND user_id=$2
      ON CONFLICT (cycle_id,user_id) DO NOTHING`, [cycleId, fromUserId, toUserId]);
    await t.query(`DELETE FROM listening WHERE cycle_id=$1 AND user_id=$2`, [cycleId, fromUserId]);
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
    // El bloqueo impide que una revelación simultánea cambie el estado
    // entre comprobarlo y guardar la reseña.
    const c = await t.query<{ group_id: string; starts_at: Date; status: string }>(`SELECT group_id, starts_at, status FROM cycles WHERE id=$1 FOR UPDATE`, [cycleId]);
    if (!c[0]) throw notFound("Ciclo no encontrado.");
    const { requireOwner } = await import("./groups");
    await requireOwner(t, ownerId, c[0].group_id);
    const toMember = await t.query(`SELECT 1 FROM memberships WHERE group_id=$1 AND user_id=$2 AND status='active'`, [c[0].group_id, toUserId]);
    if (!toMember[0]) throw notFound("Ese usuario no es miembro activo del grupo.");
    const rating = parseRating(data.rating);
    if (rating === null) throw invalid("La nota es obligatoria.");
    if (!data.body?.trim() || data.body.length > 8000) throw invalid("La reseña debe tener entre 1 y 8,000 caracteres.");
    const top = parseTop(data.top);
    if ((await t.query(`SELECT 1 FROM reviews WHERE cycle_id=$1 AND user_id=$2`, [cycleId, toUserId]))[0]) throw invalid("Ese integrante ya tiene una reseña. No se sobrescribirá.");
    if (c[0].status !== "listening" && c[0].status !== "revealed") throw invalid("El ciclo todavía no admite reseñas.");
    const hasRevealEvent = c[0].status === "revealed" || !!(await t.query(`SELECT 1 FROM reveal_events WHERE cycle_id=$1`, [cycleId]))[0];
    await t.query(
      `INSERT INTO reviews (cycle_id,user_id,body,rating,submitted_at,fav_track,top,imported,late)
       VALUES ($1,$2,$3,$4,now(),$5,$6,true,$7)`,
      [cycleId, toUserId, data.body.trim(), rating, data.favTrack ?? top[0] ?? null, JSON.stringify(top), hasRevealEvent],
    );
    await t.query(`INSERT INTO listening (cycle_id,user_id,listened,listened_at) VALUES ($1,$2,true,$3) ON CONFLICT DO NOTHING`, [cycleId, toUserId, c[0].starts_at]);
    // Registrar procedencia y evitar conservar resúmenes de IA obsoletos.
    await t.query(`INSERT INTO review_revisions (cycle_id,user_id,body,rating) VALUES ($1,$2,$3,$4)`, [cycleId, toUserId, data.body.trim(), rating]);
    await t.query(`DELETE FROM ai_outputs WHERE key = ANY($1::text[])`, [[`sum:${cycleId}`, `wa:${cycleId}`, `wrapped:${cycleId}`]]);
    await audit(t, c[0].group_id, ownerId, "orphan_review_assigned", { cycle: cycleId, to: toUserId, late: hasRevealEvent });
  });
}


/** Cachés derivados de las notas de un ciclo (resumen, mensaje de WhatsApp, Wrapped). */
export const RATING_CACHE_KEYS = (cycleId: string) => [`sum:${cycleId}`, `wa:${cycleId}`, `wrapped:${cycleId}`];

/**
 * Corrección histórica de una nota IMPORTADA mal leída (solo propietario, solo ciclos revelados).
 * Cambia la puntuación —y con ella media, rankings y Wrapped, que se calculan en vivo— pero NUNCA el texto.
 * Deja: revisión anterior, fila en rating_corrections (motivo obligatorio), auditoría y cachés invalidados.
 */
export async function correctImportedRating(db: Db, ownerId: string, cycleId: string, userId: string, ratingRaw: unknown, reasonRaw: unknown) {
  const reason = String(reasonRaw ?? "").trim();
  if (reason.length < 8 || reason.length > 500) throw invalid("Explica el motivo de la corrección (entre 8 y 500 caracteres).");
  const rating = parseRating(ratingRaw);
  if (rating === null) throw invalid("Indica la nota correcta.");
  return db.tx(async (t) => {
    const [c] = await t.query<{ group_id: string; status: string }>(`SELECT group_id, status FROM cycles WHERE id=$1 FOR UPDATE`, [cycleId]);
    if (!c) throw notFound("Ciclo no encontrado.");
    const { requireOwner } = await import("./groups");
    await requireOwner(t, ownerId, c.group_id);
    if (c.status !== "revealed") throw invalid("Antes de la revelación cada integrante edita su propia reseña.");
    const [r] = await t.query<any>(`SELECT body, rating, imported, late FROM reviews WHERE cycle_id=$1 AND user_id=$2 AND submitted_at IS NOT NULL FOR UPDATE`, [cycleId, userId]);
    if (!r) throw notFound("Esa reseña no existe.");
    if (!r.imported) throw forbidden("Solo se corrigen notas importadas. Las reseñas escritas en la app usan reevaluaciones.");
    const previous = Number(r.rating);
    if (previous === rating) throw invalid(`La nota ya es ${rating}.`);
    await t.query(`INSERT INTO review_revisions (cycle_id,user_id,body,rating) VALUES ($1,$2,$3,$4)`, [cycleId, userId, r.body, previous]);
    await t.query(`UPDATE reviews SET rating=$3, updated_at=now() WHERE cycle_id=$1 AND user_id=$2`, [cycleId, userId, rating]);
    await t.query(`INSERT INTO rating_corrections (group_id,cycle_id,user_id,corrected_by,source,previous_rating,corrected_rating,reason)
      VALUES ($1,$2,$3,$4,'owner',$5,$6,$7)`, [c.group_id, cycleId, userId, ownerId, previous, rating, reason]);
    await t.query(`DELETE FROM ai_outputs WHERE group_id=$1 AND key = ANY($2::text[])`, [c.group_id, RATING_CACHE_KEYS(cycleId)]);
    await audit(t, c.group_id, ownerId, "imported_rating_corrected", { cycle: cycleId, user: userId, previous, rating });
    return { previous, rating };
  });
}

export interface RatingCorrection { userId: string; previous: number; corrected: number; reason: string; source: string; at: string; by: string }
/** Avisos de corrección histórica de un ciclo. Quien llama ya verificó el acceso (getRevealPayload). */
export async function ratingCorrections(db: Db, cycleId: string): Promise<RatingCorrection[]> {
  const rows = await db.query<any>(`SELECT rc.user_id, rc.previous_rating, rc.corrected_rating, rc.reason, rc.source, rc.created_at, u.display_name AS by
    FROM rating_corrections rc JOIN users u ON u.id=rc.corrected_by WHERE rc.cycle_id=$1 ORDER BY rc.created_at`, [cycleId]);
  return rows.map((r: any) => ({ userId: String(r.user_id), previous: Number(r.previous_rating), corrected: Number(r.corrected_rating), reason: String(r.reason), source: String(r.source), at: new Date(r.created_at).toISOString(), by: String(r.by) }));
}
