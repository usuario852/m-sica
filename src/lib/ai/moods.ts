import "server-only";
import type { Db } from "../db";
import { aiEnabled } from "./budget";
import { callOpenAI, aiInBackground } from "./oido";
import { visibleCycleSql } from "../domain/visibility";
import { plain } from "../text";
import type { Face } from "@/components/rx/Rajao";

/**
 * Cómo quedó cada uno con un disco: El Rajao lee la reseña (y cómo suele escribir y puntuar esa persona)
 * y le pone una cara. Mientras la IA no lo ha leído, se calcula una cara con la nota frente a su promedio
 * y su forma de ser (alguien que siempre pone 7 y de pronto pone 9 está eufórico; alguien que reparte nueves, no tanto).
 */
export interface Mood { face: Face; why: string | null }
export type Moods = Record<string, Mood>;

const AI_FACES: Face[] = ["esceptico", "contento", "emocionado", "euforico", "enamorado", "tranquilo", "sorprendido", "pensando", "decepcionado", "indignado", "dormido"];
const MOODS_KEY = (cycleId: string) => `moods1:${cycleId}`;

interface Hist { mean: number; sd: number; n: number }

/** Promedio y dispersión de las notas de cada persona en lo ya revelado del club. */
async function histories(db: Db, groupId: string): Promise<Map<string, Hist>> {
  const rows = await db.query<any>(
    `SELECT r.user_id, avg(r.rating)::float AS mean, coalesce(stddev_pop(r.rating),0)::float AS sd, count(*)::int AS n
       FROM reviews r JOIN cycles c ON c.id=r.cycle_id
      WHERE c.group_id=$1 AND c.status='revealed' AND r.submitted_at IS NOT NULL AND r.late=false
      GROUP BY r.user_id`,
    [groupId],
  );
  return new Map(rows.map((r: any) => [r.user_id, { mean: Number(r.mean), sd: Number(r.sd), n: Number(r.n) }]));
}

export function fallbackFace(rating: number | null, h: Hist | undefined): Face {
  if (rating == null) return "dormido";
  const mean = h && h.n >= 2 ? h.mean : 6.5;
  const sd = Math.max(0.7, h && h.n >= 2 ? h.sd : 1.2);
  const z = (rating - mean) / sd;
  const expressive = (h?.sd ?? 1.2) >= 1.4;
  if (rating >= 9 && z >= 0.9) return expressive ? "euforico" : "enamorado";
  if (z >= 1.4) return "sorprendido";
  if (z >= 0.8) return "emocionado";
  if (z >= 0.3) return "contento";
  if (z > -0.4) return rating >= 7 ? "tranquilo" : "esceptico";
  if (z > -1.2) return rating >= 6 ? "pensando" : "decepcionado";
  return rating <= 4 ? "indignado" : "decepcionado";
}

/** Caras de un ciclo revelado: la lectura del Rajao si existe; si no, la calculada. */
export async function moodsFor(db: Db, cycleId: string): Promise<Moods> {
  const c = (await db.query<any>(`SELECT group_id FROM cycles WHERE id=$1`, [cycleId]))[0];
  if (!c) return {};
  const [rows, h, cached] = await Promise.all([
    db.query<any>(`SELECT user_id, rating FROM reviews WHERE cycle_id=$1 AND submitted_at IS NOT NULL AND late=false`, [cycleId]),
    histories(db, c.group_id),
    db.query<any>(`SELECT payload FROM ai_outputs WHERE key=$1`, [MOODS_KEY(cycleId)]),
  ]);
  const ai: Record<string, Mood> = cached[0]?.payload?.byUser ?? {};
  const out: Moods = {};
  for (const r of rows) out[r.user_id] = ai[r.user_id] ?? { face: fallbackFace(Number(r.rating), h.get(r.user_id)), why: null };
  return out;
}

/** El Rajao lee las reseñas del ciclo y decide la cara de cada uno. Una llamada por revelación. */
async function readMoods(db: Db, userId: string, cycleId: string): Promise<void> {
  const c = (await db.query<any>(`SELECT c.group_id, c.status, a.title, a.artist FROM cycles c JOIN albums a ON a.id=c.album_id WHERE c.id=$1`, [cycleId]))[0];
  if (!c || c.status !== "revealed") return;
  const rows = await db.query<any>(
    `SELECT r.user_id, u.display_name, r.rating, left(coalesce(r.body,''), 1400) AS body FROM reviews r JOIN users u ON u.id=r.user_id
      WHERE r.cycle_id=$1 AND r.submitted_at IS NOT NULL AND r.late=false`, [cycleId]);
  if (!rows.length) return;
  const h = await histories(db, c.group_id);
  // Cómo escribe cada uno normalmente (para notar cuándo algo le movió más de lo habitual).
  const style = await db.query<any>(
    `SELECT DISTINCT ON (r.user_id, c.ordinal) r.user_id, c.ordinal, left(coalesce(r.body,''), 220) AS body
       FROM reviews r JOIN cycles c ON c.id=r.cycle_id
      WHERE c.group_id=$1 AND c.status='revealed' AND c.id<>$2 AND r.submitted_at IS NOT NULL AND r.late=false AND length(coalesce(r.body,''))>20
      ORDER BY r.user_id, c.ordinal DESC`, [c.group_id, cycleId]);
  const per = (id: string) => style.filter((s: any) => s.user_id === id).slice(0, 3).map((s: any) => s.body);
  const input = rows.map((r: any) => {
    const x = h.get(r.user_id);
    return { nombre: r.display_name, nota: Number(r.rating), reseña: r.body, su_promedio: x ? Math.round(x.mean * 10) / 10 : null, su_variacion: x ? Math.round(x.sd * 10) / 10 : null, como_suele_escribir: per(r.user_id) };
  });
  const out = await callOpenAI(db, userId, c.group_id, "moods", {
    system: `Eres El Rajao, un melómano irónico que conoce a este club. Lees cómo quedó cada persona con un disco y le pones una cara. Considera la nota frente a su promedio, su variación (alguien tranquilo que se emociona dice mucho) y el tono de la reseña frente a cómo suele escribir. Caras posibles: ${AI_FACES.join(", ")}. Además deja un comentario tuyo sobre cómo salió la rajada (la revelación de notas) del club. Devuelve JSON {"caras": [{"nombre": string, "cara": string, "por_que": string}], "comentario": string}. "por_que": máximo 12 palabras, en español, con gracia, sin inventar nada que no esté en la reseña. "comentario": máximo 30 palabras, irónico y cariñoso, nombra a alguien, sin inventar.`,
    user: JSON.stringify({ disco: `${c.title} de ${c.artist}`, personas: input }),
    maxOut: 450,
  }, 40_000);
  const byUser: Record<string, Mood> = {};
  for (const x of Array.isArray(out?.caras) ? out.caras : []) {
    const r = rows.find((y: any) => y.display_name === String(x?.nombre ?? "").trim());
    const face = String(x?.cara ?? "") as Face;
    if (r && AI_FACES.includes(face)) byUser[r.user_id] = { face, why: plain(String(x?.por_que ?? "")).slice(0, 90) || null };
  }
  if (!Object.keys(byUser).length) throw new Error("sin caras");
  await db.query(`INSERT INTO ai_outputs (key, group_id, payload) VALUES ($1,$2,$3) ON CONFLICT (key) DO UPDATE SET payload=$3, created_at=now()`, [MOODS_KEY(cycleId), c.group_id, JSON.stringify({ byUser, comment: plain(String(out?.comentario ?? "")).slice(0, 240) || null, createdAt: new Date().toISOString() })]);
}

/** El comentario del Rajao al final de la rajada (si ya lo escribió). */
export async function rajadaComment(db: Db, cycleId: string): Promise<string | null> {
  const r = await db.query<any>(`SELECT payload FROM ai_outputs WHERE key=$1`, [MOODS_KEY(cycleId)]);
  return r[0]?.payload?.comment ?? null;
}

/** Pide la lectura en segundo plano si aún no existe (una vez por ciclo). */
export async function moodsInBackground(db: Db, userId: string, groupId: string, cycleId: string): Promise<void> {
  if (!aiEnabled()) return;
  await aiInBackground(db, groupId, MOODS_KEY(cycleId), () => readMoods(db, userId, cycleId), 6);
}

/** La cara de cada miembro según el último disco revelado que esa persona ve. */
export async function lastMoods(db: Db, viewerId: string, groupId: string): Promise<{ cycleId: string | null; moods: Moods }> {
  const last = (await db.query<any>(`SELECT c.id FROM cycles c WHERE c.group_id=$1 AND ${visibleCycleSql("c", "$2")} ORDER BY c.revealed_at DESC LIMIT 1`, [groupId, viewerId]))[0];
  if (!last) return { cycleId: null, moods: {} };
  return { cycleId: last.id, moods: await moodsFor(db, last.id) };
}

// ---------- apodos ----------
/**
 * Cada uno puede ponerse su apodo. Si no lo hace, El Rajao le pone uno leyendo su historial
 * (se vuelve a pensar cuando hay un disco revelado más). Sin IA, queda el apodo calculado por cómo puntúa.
 */
export const NICK_KEY = (groupId: string, userId: string) => `nick:${groupId}:${userId}`;
const AUTO_KEY = (groupId: string, n: number) => `nicks1:${groupId}:${n}`;

export async function setNick(db: Db, groupId: string, userId: string, text: string) {
  const t = plain(text).replace(/\s+/g, " ").trim().slice(0, 28);
  if (!t) { await db.query(`DELETE FROM ai_outputs WHERE key=$1`, [NICK_KEY(groupId, userId)]); return; }
  await db.query(`INSERT INTO ai_outputs (key, group_id, payload) VALUES ($1,$2,$3) ON CONFLICT (key) DO UPDATE SET payload=$3, created_at=now()`, [NICK_KEY(groupId, userId), groupId, JSON.stringify({ text: t })]);
}

export async function manualNick(db: Db, groupId: string, userId: string): Promise<string | null> {
  const r = await db.query<any>(`SELECT payload FROM ai_outputs WHERE key=$1`, [NICK_KEY(groupId, userId)]);
  return r[0]?.payload?.text ?? null;
}

async function revealedCount(db: Db, groupId: string): Promise<number> {
  return Number((await db.query<any>(`SELECT count(*)::int AS n FROM cycles WHERE group_id=$1 AND status='revealed'`, [groupId]))[0]?.n ?? 0);
}

/** Apodos visibles: el propio si lo eligió; si no, el del Rajao (el más reciente que exista). */
export async function nicks(db: Db, groupId: string): Promise<Record<string, { text: string; manual: boolean }>> {
  const rows = await db.query<any>(`SELECT key, payload FROM ai_outputs WHERE group_id=$1 AND (key LIKE $2 OR key LIKE $3) ORDER BY created_at DESC`, [groupId, `nick:${groupId}:%`, `nicks1:${groupId}:%`]);
  const out: Record<string, { text: string; manual: boolean }> = {};
  const auto = rows.find((r: any) => r.key.startsWith("nicks1:") && r.payload?.byUser);
  for (const [id, text] of Object.entries<string>(auto?.payload?.byUser ?? {})) out[id] = { text, manual: false };
  for (const r of rows) if (r.key.startsWith("nick:") && r.payload?.text) out[r.key.split(":")[2]] = { text: r.payload.text, manual: true };
  return out;
}

async function inventNicks(db: Db, userId: string, groupId: string, n: number) {
  const rows = await db.query<any>(
    `SELECT u.id, u.display_name, avg(r.rating)::float AS mean, coalesce(stddev_pop(r.rating),0)::float AS sd, count(r.cycle_id)::int AS n,
            (SELECT count(*) FROM cycles c2 WHERE c2.group_id=$1 AND c2.picker_id=u.id AND c2.status='revealed')::int AS trajo,
            (array_agg(left(coalesce(r.body,''),200) ORDER BY c.ordinal DESC))[1:4] AS muestras,
            (array_agg(a.title || ' (' || r.rating || ')' ORDER BY r.rating DESC))[1:3] AS favoritos,
            (array_agg(a.title || ' (' || r.rating || ')' ORDER BY r.rating ASC))[1:3] AS odiados
       FROM memberships m JOIN users u ON u.id=m.user_id
       LEFT JOIN (reviews r JOIN cycles c ON c.id=r.cycle_id AND c.group_id=$1 AND c.status='revealed' JOIN albums a ON a.id=c.album_id)
              ON r.user_id=u.id AND r.submitted_at IS NOT NULL AND r.late=false
      WHERE m.group_id=$1 AND m.status='active'
      GROUP BY u.id, u.display_name`, [groupId]);
  if (rows.length < 2) return;
  const out = await callOpenAI(db, userId, groupId, "nicks", {
    system: `Eres El Rajao, un melómano irónico y cariñoso que conoce a este club de discos. Pon a cada persona un apodo corto en español (2 a 4 palabras, empieza con "el" o "la"), con gracia de amigos, basado SOLO en sus datos: cómo puntúa, qué le gusta, cómo escribe, cuántos discos trajo. Ejemplos del tono: "el culto", "el divertido", "el rajao", "el huevón", "la que nunca baja de 8". Nada ofensivo de verdad, nada sobre el cuerpo ni la vida privada. Todos distintos. Devuelve JSON {"apodos": [{"nombre": string, "apodo": string}]}.`,
    user: JSON.stringify(rows.map((r: any) => ({ nombre: r.display_name, promedio: r.mean ? Math.round(r.mean * 10) / 10 : null, variacion: Math.round(Number(r.sd) * 10) / 10, reseñas: r.n, trajo: r.trajo, favoritos: (r.favoritos ?? []).filter(Boolean), odiados: (r.odiados ?? []).filter(Boolean), como_escribe: (r.muestras ?? []).filter(Boolean) }))),
    maxOut: 300,
  }, 30_000);
  const byUser: Record<string, string> = {};
  for (const x of Array.isArray(out?.apodos) ? out.apodos : []) {
    const r = rows.find((y: any) => y.display_name === String(x?.nombre ?? "").trim());
    const t = plain(String(x?.apodo ?? "")).trim().slice(0, 28);
    if (r && t) byUser[r.id] = t.charAt(0).toLowerCase() + t.slice(1);
  }
  if (!Object.keys(byUser).length) throw new Error("sin apodos");
  await db.query(`INSERT INTO ai_outputs (key, group_id, payload) VALUES ($1,$2,$3) ON CONFLICT (key) DO UPDATE SET payload=$3, created_at=now()`, [AUTO_KEY(groupId, n), groupId, JSON.stringify({ byUser })]);
}

export async function nicksInBackground(db: Db, userId: string, groupId: string): Promise<void> {
  if (!aiEnabled()) return;
  const n = await revealedCount(db, groupId);
  if (n < 1) return;
  await aiInBackground(db, groupId, AUTO_KEY(groupId, n), () => inventNicks(db, userId, groupId, n), 6);
}

// ---------- descripción de perfil (debajo del apodo, en Club) ----------
const BLURB_KEY = (groupId: string, n: number) => `blurbs2:${groupId}:${n}`;

/** Una frase corta e irónica por persona, sobre TODO su historial (se rehace sola tras cada rajada). */
export async function blurbs(db: Db, groupId: string): Promise<Record<string, string>> {
  const r = await db.query<any>(`SELECT payload FROM ai_outputs WHERE group_id=$1 AND key LIKE $2 AND payload ? 'byUser' ORDER BY created_at DESC LIMIT 1`, [groupId, `blurbs2:${groupId}:%`]);
  return r[0]?.payload?.byUser ?? {};
}

async function inventBlurbs(db: Db, userId: string, groupId: string, n: number) {
  const rows = await db.query<any>(
    `SELECT u.id, u.display_name, avg(r.rating)::float AS mean, coalesce(stddev_pop(r.rating),0)::float AS sd, count(r.cycle_id)::int AS n,
            (SELECT count(*) FROM cycles c2 WHERE c2.group_id=$1 AND c2.picker_id=u.id AND c2.status='revealed')::int AS trajo,
            (array_agg(a.title || ' de ' || a.artist || ': ' || r.rating || ' — ' || left(coalesce(r.body,''),450) ORDER BY c.ordinal DESC))[1:14] AS historial,
            (array_agg(DISTINCT g) FILTER (WHERE g IS NOT NULL))[1:12] AS generos
       FROM memberships m JOIN users u ON u.id=m.user_id
       LEFT JOIN (reviews r JOIN cycles c ON c.id=r.cycle_id AND c.group_id=$1 AND c.status='revealed' JOIN albums a ON a.id=c.album_id LEFT JOIN LATERAL unnest(a.genres) g ON true)
              ON r.user_id=u.id AND r.submitted_at IS NOT NULL AND r.late=false
      WHERE m.group_id=$1 AND m.status='active'
      GROUP BY u.id, u.display_name`, [groupId]);
  if (rows.filter((r: any) => r.n > 0).length < 2) return;
  const nk = await nicks(db, groupId);
  const out = await callOpenAI(db, userId, groupId, "blurbs", {
    system: `Eres El Rajao, el melómano irónico de este club de discos. Para cada persona escribe UNA frase de perfil MUY corta: entre 18 y 38 caracteres contando espacios (que quepa en dos líneas de celular), completa, sin puntos suspensivos, irónica y con cariño, como la diría un amigo del grupo. Habla de su gusto y su forma de puntuar o reseñar según TODO su historial, no de un solo disco. Copia el humor y las palabras del grupo (mira cómo escriben en sus reseñas y sus apodos). Ejemplos del largo y tono: "Un 10 le cuesta un riñón.", "Vive en 1958 y no piensa volver.", "Guitarra limpia o nada.", "Notario del promedio.", "Llora con boleros, lo niega con salsa.". Sin repetir su apodo, nada ofensivo de verdad, nada sobre el cuerpo ni la vida privada. Todas distintas. Devuelve JSON {"perfiles":[{"nombre":string,"frase":string}]}.`,
    user: JSON.stringify(rows.map((r: any) => ({ nombre: r.display_name, apodo: nk[r.id]?.text ?? null, promedio: r.mean ? Math.round(r.mean * 10) / 10 : null, variacion: Math.round(Number(r.sd) * 10) / 10, reseñas: r.n, trajo: r.trajo, generos_que_escuchó: (r.generos ?? []).filter(Boolean), historial: (r.historial ?? []).filter(Boolean) }))),
    maxOut: 400,
  }, 40_000);
  const byUser: Record<string, string> = {};
  for (const x of Array.isArray(out?.perfiles) ? out.perfiles : []) {
    const r = rows.find((y: any) => y.display_name === String(x?.nombre ?? "").trim());
    const t = plain(String(x?.frase ?? "")).replace(/^["«]|["»]$/g, "").replace(/…$/, ".").trim();
    // Nunca se recorta a mitad: si se pasó de largo, no se muestra (queda la anterior o nada).
    if (r && t && t.length <= 46) byUser[r.id] = t;
  }
  if (!Object.keys(byUser).length) throw new Error("sin frases");
  await db.query(`INSERT INTO ai_outputs (key, group_id, payload) VALUES ($1,$2,$3) ON CONFLICT (key) DO UPDATE SET payload=$3, created_at=now()`, [BLURB_KEY(groupId, n), groupId, JSON.stringify({ byUser })]);
}

export async function blurbsInBackground(db: Db, userId: string, groupId: string): Promise<void> {
  if (!aiEnabled()) return;
  const n = await revealedCount(db, groupId);
  if (n < 1) return;
  await aiInBackground(db, groupId, BLURB_KEY(groupId, n), () => inventBlurbs(db, userId, groupId, n), 6);
}

// ---------- resumen de cada reseña (para la revelación) ----------
const RSUM_KEY = (cycleId: string) => `revsum1:${cycleId}`;

/** El resumen de lo que pensó cada uno, escrito por El Rajao (2 o 3 frases, fiel a la reseña). */
export async function reviewSummaries(db: Db, cycleId: string): Promise<Record<string, string>> {
  const r = await db.query<any>(`SELECT payload FROM ai_outputs WHERE key=$1`, [RSUM_KEY(cycleId)]);
  return r[0]?.payload?.byUser ?? {};
}

async function writeSummaries(db: Db, userId: string, cycleId: string) {
  const c = (await db.query<any>(`SELECT c.group_id, a.title, a.artist FROM cycles c JOIN albums a ON a.id=c.album_id WHERE c.id=$1 AND c.status='revealed'`, [cycleId]))[0];
  if (!c) return;
  const rows = await db.query<any>(
    `SELECT u.id, u.display_name, r.rating, r.body, r.top FROM reviews r JOIN users u ON u.id=r.user_id
      WHERE r.cycle_id=$1 AND r.submitted_at IS NOT NULL AND r.late=false AND char_length(btrim(r.body)) > 0`, [cycleId]);
  if (!rows.length) return;
  const out = await callOpenAI(db, userId, c.group_id, "revsum", {
    system: `Resumes reseñas de un club de discos para mostrarlas en una historia del celular. Para cada persona escribe un resumen de 2 o 3 frases (entre 150 y 280 caracteres) de lo que pensó del disco: qué le gustó, qué no y por qué puso esa nota, usando sus mismas ideas y algunas de sus palabras. En tercera persona, natural, sin inventar nada que no diga la reseña, sin calificar a la persona y sin repetir la nota. Que se entienda solo, con frases completas (nunca cortes a mitad). JSON {"resumenes":[{"nombre":string,"resumen":string}]}.`,
    user: JSON.stringify({ disco: c.title, artista: c.artist, reseñas: rows.map((r: any) => ({ nombre: r.display_name, nota: Number(r.rating), top: Array.isArray(r.top) ? r.top : [], texto: String(r.body ?? "").slice(0, 5000) })) }),
    maxOut: 900,
  }, 45_000);
  const byUser: Record<string, string> = {};
  for (const x of Array.isArray(out?.resumenes) ? out.resumenes : []) {
    const r = rows.find((y: any) => y.display_name === String(x?.nombre ?? "").trim());
    const t = plain(String(x?.resumen ?? "")).replace(/\s+/g, " ").trim();
    if (r && t.length > 20) byUser[r.id] = t.length > 340 ? t.slice(0, 340).replace(/[^.!?…]*$/, "").trim() || t.slice(0, 337) + "…" : t;
  }
  if (!Object.keys(byUser).length) throw new Error("sin resúmenes");
  await db.query(`INSERT INTO ai_outputs (key, group_id, payload) VALUES ($1,$2,$3) ON CONFLICT (key) DO UPDATE SET payload=$3, created_at=now()`, [RSUM_KEY(cycleId), c.group_id, JSON.stringify({ byUser })]);
}

export async function reviewSummariesInBackground(db: Db, userId: string, groupId: string, cycleId: string): Promise<void> {
  if (!aiEnabled()) return;
  await aiInBackground(db, groupId, RSUM_KEY(cycleId), () => writeSummaries(db, userId, cycleId), 4);
}
