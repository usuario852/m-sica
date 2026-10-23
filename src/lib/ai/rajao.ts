import "server-only";
import type { Db } from "../db";
import { aiEnabled } from "./budget";
import { callOpenAI, getStory, aiInBackground } from "./oido";
import { plain } from "../text";

/**
 * Lo que El Rajao dice por iniciativa propia en Semana: una pista diaria del disco que se está escuchando.
 * Nunca opina del disco ni anticipa notas (aún no es la rajada): solo datos o una forma de escucharlo.
 */
const todayLima = () => new Date(Date.now() - 5 * 3600_000).toISOString().slice(0, 10);
const CLUE_KEY = (cycleId: string, day: string) => `clue:${cycleId}:${day}`;

async function current(db: Db, groupId: string) {
  return (await db.query<any>(
    `SELECT c.id, c.status, a.id AS album_id, a.title, a.artist, a.release_date FROM cycles c JOIN albums a ON a.id=c.album_id
      WHERE c.group_id=$1 AND c.status='listening' ORDER BY c.ordinal DESC LIMIT 1`, [groupId]))[0] ?? null;
}

export async function getClue(db: Db, groupId: string): Promise<string | null> {
  const cur = await current(db, groupId);
  if (!cur) return null;
  const r = await db.query<any>(`SELECT payload FROM ai_outputs WHERE key=$1`, [CLUE_KEY(cur.id, todayLima())]);
  return r[0]?.payload?.text ?? null;
}

async function writeClue(db: Db, userId: string, groupId: string) {
  const cur = await current(db, groupId);
  if (!cur) return;
  const day = todayLima();
  // Las pistas de días anteriores, para no repetirse.
  const prev = await db.query<any>(`SELECT payload->>'text' AS t FROM ai_outputs WHERE key LIKE $1 ORDER BY created_at DESC LIMIT 6`, [`clue:${cur.id}:%`]);
  const story = await getStory(db, cur.album_id);
  const facts = story ? { resumen: story.resumen ?? story.queEs, como_se_creo: story.comoSeCreo, contexto: story.contexto, dato: story.dato, banda: story.banda ?? null, creditos: story.creditos?.slice(0, 8) } : null;
  const out = await callOpenAI(db, userId, groupId, "clue", {
    system: `Eres El Rajao, un melómano irónico. El club está escuchando este disco y todavía no lo puntúa. Escribe la pista del día: un dato curioso y verificable o una forma concreta de escucharlo (qué fijarse, en qué tema). Prohibido opinar si es bueno o malo, citar críticas o notas. Si no tienes datos seguros, da una sugerencia de escucha sin inventar hechos. Máximo 32 palabras, texto plano, con gracia. No repitas las pistas anteriores. Devuelve JSON {"pista": string}.`,
    user: JSON.stringify({ disco: cur.title, artista: cur.artist, año: cur.release_date?.slice(0, 4) ?? null, ficha: facts, pistas_anteriores: prev.map((p: any) => p.t).filter(Boolean) }),
    maxOut: 160,
  }, 25_000);
  const text = plain(String(out?.pista ?? "")).slice(0, 260);
  if (!text) throw new Error("sin pista");
  await db.query(`INSERT INTO ai_outputs (key, group_id, payload) VALUES ($1,$2,$3) ON CONFLICT (key) DO UPDATE SET payload=$3, created_at=now()`, [CLUE_KEY(cur.id, day), groupId, JSON.stringify({ text })]);
}

export async function clueInBackground(db: Db, userId: string, groupId: string): Promise<void> {
  if (!aiEnabled()) return;
  const cur = await current(db, groupId);
  if (!cur) return;
  await aiInBackground(db, groupId, CLUE_KEY(cur.id, todayLima()), () => writeClue(db, userId, groupId), 5);
}

/** Preguntas sugeridas para empezar a conversar, según el momento del club. */
export async function suggestions(db: Db, groupId: string): Promise<string[]> {
  const cur = await current(db, groupId);
  const last = (await db.query<any>(`SELECT a.title FROM cycles c JOIN albums a ON a.id=c.album_id WHERE c.group_id=$1 AND c.status='revealed' ORDER BY c.revealed_at DESC NULLS LAST LIMIT 1`, [groupId]))[0];
  const s: string[] = [];
  if (cur) s.push(`¿Dónde y cómo se grabó ${cur.title}?`, `¿Qué tema de ${cur.title} escucho primero?`, `¿Qué escuchar de ${cur.artist} después de este?`);
  if (last) s.push(`¿Quién la pegó con ${last.title}?`);
  s.push("¿Qué disco del archivo nos dividió más?", "¿Qué canción me pondrías ahora?");
  return s.slice(0, 5);
}
