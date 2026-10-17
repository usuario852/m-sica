import "server-only";
import type { Db } from "../db";
import { aiConfig, aiEnabled, reserve, release, settle } from "./budget";
import { DomainError, invalid } from "../domain/errors";
import { requireMember } from "../domain/groups";
import { getRevealedReviews, getRevealPayload } from "../domain/reveal";
import { ensureOpenCycle, pastAlbums, repeatReason } from "../domain/cycles";
import { searchAlbums } from "../music/deezer";
import { plain } from "../text";

/**
 * Oído: la IA del grupo (ChatGPT por la API de OpenAI; la clave solo vive en OPENAI_API_KEY del servidor).
 * Reglas: nunca inventa citas (cada cita se comprueba contra el texto de la reseña), nunca inventa álbumes
 * (cada recomendación se busca en Deezer y se descarta si no existe), solo lee reseñas ya reveladas del propio grupo,
 * y reserva presupuesto antes de cada llamada.
 */

interface Call { system: string; user: string; maxOut: number }

export async function callOpenAI(db: Db, userId: string, groupId: string, fn: string, c: Call, timeoutMs = 45_000): Promise<any> {
  if (!aiEnabled()) throw new DomainError("AI_OFF", "Oído todavía no está conectado: falta la clave en el servidor.");
  const cfg = aiConfig();
  const estIn = Math.ceil((c.system.length + c.user.length) / 3.5);
  const r = await reserve(db, cfg, { userId, groupId, fn, estInputTokens: estIn, estMaxOutputTokens: c.maxOut });
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: JSON.stringify({
        model: cfg.model,
        messages: [{ role: "system", content: c.system }, { role: "user", content: c.user }],
        response_format: { type: "json_object" },
        max_completion_tokens: c.maxOut,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const j = await res.json().catch(() => null);
    if (!res.ok || !j) {
      await release(db, r.id);
      throw new DomainError("AI_FAIL", res.status === 401 ? "La clave de OpenAI no es válida. Revísala en Vercel." : "Oído no pudo responder ahora. Prueba en un rato.");
    }
    await settle(db, cfg, r.id, { input: j.usage?.prompt_tokens ?? estIn, output: j.usage?.completion_tokens ?? c.maxOut });
    const text = j.choices?.[0]?.message?.content ?? "{}";
    try { return JSON.parse(text); } catch { return {}; }
  } catch (e) {
    if (e instanceof DomainError) throw e;
    await release(db, r.id);
    throw new DomainError("AI_FAIL", "Oído no pudo responder ahora. Prueba en un rato.");
  }
}

export const VOICE = "Escribe en texto plano, sin markdown ni asteriscos. Eres Oído, el asistente de un club privado de cuatro amigos en Lima que escucha un álbum por semana y lo puntúa del 1 al 10. Hablas en español de Perú, directo y con humor ligero, sin exagerar ni vender. Nunca inventas datos: si algo no está en lo que te doy, dices que no lo sabes.";

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

// ---------- 1. resumen de una revelación ----------
export interface SummaryOut { text: string; cites: { name: string; rating: number; quote: string }[]; createdAt: string }

export async function getSummary(db: Db, cycleId: string): Promise<SummaryOut | null> {
  const r = await db.query<any>(`SELECT payload FROM ai_outputs WHERE key=$1`, [`sum:${cycleId}`]);
  return r[0]?.payload ?? null;
}

export async function summarize(db: Db, userId: string, cycleId: string): Promise<SummaryOut> {
  const cached = await getSummary(db, cycleId);
  if (cached) return cached;
  const payload = await getRevealPayload(db, userId, cycleId); // lanza si no está revelado o no eres del grupo
  const full = await getRevealedReviews(db, userId, cycleId);
  const g = await db.query<any>(`SELECT group_id FROM cycles WHERE id=$1`, [cycleId]);
  const reviews = full.reviews.map((x: any) => ({ name: x.display_name, rating: Number(x.rating), body: String(x.body).slice(0, 2500) }));
  if (reviews.length === 0) throw invalid("No hay reseñas que resumir.");
  const out = await callOpenAI(db, userId, g[0].group_id, "summary", {
    system: `${VOICE} Resume lo que dijo el grupo sobre un álbum. Devuelve JSON {"summary": string, "cites": [{"name": string, "quote": string}]}. "summary": 2 a 4 frases, nombra a las personas, di en qué coincidieron y qué los dividió. "cites": hasta 3 citas que sean copia EXACTA, palabra por palabra, de un trozo de la reseña de esa persona (máx. 160 caracteres). Si no puedes copiar exacto, no pongas la cita.`,
    user: JSON.stringify({ album: `${payload.album.title} de ${payload.album.artist}`, trajo: payload.picker?.name ?? null, media: payload.stats.mean, reseñas: reviews }),
    maxOut: 500,
  });
  // Verificación: cada cita debe estar literalmente en la reseña de esa persona; si no, se descarta.
  const cites = (Array.isArray(out.cites) ? out.cites : [])
    .map((c: any) => ({ name: String(c?.name ?? ""), quote: norm(String(c?.quote ?? "")) }))
    .map((c: any) => {
      const rv = reviews.find((x: any) => x.name === c.name);
      return rv && c.quote.length >= 8 && norm(rv.body).includes(c.quote) ? { name: rv.name, rating: rv.rating, quote: c.quote } : null;
    })
    .filter(Boolean)
    .slice(0, 3);
  const result: SummaryOut = { text: plain(String(out.summary ?? "")).slice(0, 900), cites, createdAt: new Date().toISOString() };
  if (!result.text) throw new DomainError("AI_FAIL", "Oído no pudo resumir esta vez.");
  await db.query(`INSERT INTO ai_outputs (key, group_id, payload) VALUES ($1,$2,$3) ON CONFLICT (key) DO NOTHING`, [`sum:${cycleId}`, g[0].group_id, JSON.stringify(result)]);
  return result;
}

// ---------- contexto del archivo (solo revelado) ----------
async function archiveContext(db: Db, groupId: string) {
  const rows = await db.query<any>(
    `SELECT c.ordinal, a.title, a.artist, a.release_date, a.genres, p.display_name AS picker, u.display_name AS name, r.rating, left(r.body, 280) AS body
       FROM cycles c JOIN albums a ON a.id=c.album_id JOIN users p ON p.id=c.picker_id
       JOIN reviews r ON r.cycle_id=c.id AND r.submitted_at IS NOT NULL JOIN users u ON u.id=r.user_id
      WHERE c.group_id=$1 AND c.status='revealed' ORDER BY c.ordinal DESC LIMIT 160`,
    [groupId],
  );
  const albums = new Map<number, any>();
  for (const r of rows) {
    if (!albums.has(r.ordinal)) albums.set(r.ordinal, { ciclo: r.ordinal, album: r.title, artista: r.artist, año: r.release_date?.slice(0, 4) ?? null, generos: r.genres ?? [], trajo: r.picker, notas: [] as any[] });
    albums.get(r.ordinal).notas.push({ quien: r.name, nota: Number(r.rating), dijo: r.body });
  }
  return [...albums.values()];
}

// ---------- 2. pregúntale ----------
export interface ChatMsg { role: "user" | "assistant"; text: string; albums?: string[]; at: string }

export async function chatHistory(db: Db, userId: string, groupId: string): Promise<ChatMsg[]> {
  const r = await db.query<any>(`SELECT role, content, created_at FROM ai_chat WHERE group_id=$1 AND user_id=$2 ORDER BY created_at DESC, id DESC LIMIT 20`, [groupId, userId]);
  return r.reverse().map((x: any) => ({ role: x.role, text: x.content.text, albums: x.content.albums, at: new Date(x.created_at).toISOString() }));
}

export async function ask(db: Db, userId: string, groupId: string, question: string): Promise<void> {
  await requireMember(db, userId, groupId);
  const q = question.trim().slice(0, 300);
  if (q.length < 3) throw invalid("Escribe una pregunta.");
  const arch = await archiveContext(db, groupId);
  const hist = (await chatHistory(db, userId, groupId)).slice(-6).map((m) => ({ role: m.role, text: m.text.slice(0, 400) }));
  const out = await callOpenAI(db, userId, groupId, "chat", {
    system: `${VOICE} Respondes preguntas sobre el archivo del club usando SOLO los datos que te doy (álbumes ya revelados, notas y lo que escribió cada uno). Devuelve JSON {"answer": string, "albums": string[]}. "answer": máximo 4 frases. "albums": títulos exactos del archivo que mencionas. Si la pregunta no es de música o del club, dilo amablemente. Si no hay datos suficientes, dilo.`,
    user: JSON.stringify({ archivo: arch, conversacion_previa: hist, pregunta: q }),
    maxOut: 400,
  });
  const titles = new Set(arch.map((a: any) => a.album));
  const albums = (Array.isArray(out.albums) ? out.albums : []).map(String).filter((t: string) => titles.has(t)).slice(0, 6);
  const answer = String(out.answer ?? "").slice(0, 1200) || "No tengo una respuesta con los datos del archivo.";
  await db.tx(async (t) => {
    await t.query(`INSERT INTO ai_chat (group_id, user_id, role, content) VALUES ($1,$2,'user',$3)`, [groupId, userId, JSON.stringify({ text: q })]);
    await t.query(`INSERT INTO ai_chat (group_id, user_id, role, content) VALUES ($1,$2,'assistant',$3)`, [groupId, userId, JSON.stringify({ text: answer, albums })]);
  });
}

// ---------- 3. para tu turno ----------
export interface Rec { title: string; artist: string; year: string | null; why: string; cover: string | null; deezerId: number; kind: "familiar" | "explorar" }

export async function getRecs(db: Db, userId: string, groupId: string): Promise<{ recs: Rec[]; createdAt: string } | null> {
  const r = await db.query<any>(`SELECT payload FROM ai_outputs WHERE key=$1`, [`rec:${groupId}:${userId}`]);
  return r[0]?.payload ?? null;
}

export async function recommend(db: Db, userId: string, groupId: string): Promise<void> {
  await requireMember(db, userId, groupId);
  const arch = await archiveContext(db, groupId);
  const past = await pastAlbums(db, groupId);
  const cycle = await ensureOpenCycle(db, groupId);
  const out = await callOpenAI(db, userId, groupId, "recs", {
    system: `${VOICE} Propón 6 álbumes reales para que una persona del club los traiga. Mezcla: 4 cercanos a lo que al grupo le gustó y 2 para explorar algo distinto. Nada que ya esté en el archivo ni de un artista escuchado en los últimos 8 ciclos. Devuelve JSON {"recs": [{"title": string, "artist": string, "year": string, "kind": "familiar"|"explorar", "why": string}]}. "why": una frase que cite datos concretos del archivo (notas, quién, géneros). Solo álbumes que existan de verdad.`,
    user: JSON.stringify({ archivo: arch, ciclo_actual: cycle.ordinal }),
    maxOut: 700,
  });
  const cand = (Array.isArray(out.recs) ? out.recs : []).slice(0, 8);
  const recs: Rec[] = [];
  for (const c of cand) {
    const title = String(c?.title ?? "").trim(), artist = String(c?.artist ?? "").trim();
    if (!title || !artist || repeatReason(past, cycle.ordinal, title, artist)) continue;
    // Comprobación de existencia: debe aparecer en Deezer con el mismo artista.
    try {
      const hits = await searchAlbums(`${artist} ${title}`);
      const n = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
      const h = hits.find((x) => n(x.artist) === n(artist) && (n(x.title).includes(n(title)) || n(title).includes(n(x.title))));
      if (!h) continue;
      recs.push({ title: h.title, artist: h.artist, year: String(c?.year ?? "").slice(0, 4) || null, why: String(c?.why ?? "").slice(0, 240), cover: h.cover, deezerId: h.id, kind: c?.kind === "explorar" ? "explorar" : "familiar" });
    } catch { /* sin Deezer no se muestra */ }
    if (recs.length >= 4) break;
  }
  await db.query(
    `INSERT INTO ai_outputs (key, group_id, payload) VALUES ($1,$2,$3) ON CONFLICT (key) DO UPDATE SET payload=$3, created_at=now()`,
    [`rec:${groupId}:${userId}`, groupId, JSON.stringify({ recs, createdAt: new Date().toISOString() })],
  );
}

// ---------- 4. la historia del disco (ficha) ----------
export interface Story {
  queEs: string; comoSeCreo: string; contexto: string; influencia: string;
  influidoPor: string[]; influyoA: string[];
  genero: { nombre: string; explicacion: string } | null;
  fuentes: { title: string; url: string }[];
  createdAt: string;
}

export async function getStory(db: Db, albumId: string): Promise<Story | null> {
  const r = await db.query<any>(`SELECT payload FROM ai_outputs WHERE key=$1`, [`story:${albumId}`]);
  return r[0]?.payload ?? null;
}

export async function albumStory(db: Db, userId: string, albumId: string): Promise<Story> {
  const cachedStory = await getStory(db, albumId);
  if (cachedStory) return cachedStory;
  const a = (await db.query<any>(`SELECT id, group_id, title, artist, release_date, genres FROM albums WHERE id=$1`, [albumId]))[0];
  if (!a) throw invalid("Álbum no encontrado.");
  await requireMember(db, userId, a.group_id);
  const { albumSources } = await import("../music/wikipedia");
  const sources = await albumSources(a.title, a.artist);
  if (sources.length === 0) throw new DomainError("NO_SOURCES", "No encontré fuentes confiables sobre este disco, así que Oído prefiere no inventar. Puedes contarlo tú en la ficha.");
  const out = await callOpenAI(db, userId, a.group_id, "story", {
    system: `${VOICE} Escribe la ficha de un álbum SOLO con lo que dicen las fuentes que te paso (artículos de Wikipedia). Si un dato no está en las fuentes, no lo pongas. Devuelve JSON {"que_es": string, "como_se_creo": string, "contexto": string, "influencia": string, "influido_por": string[], "influyo_a": string[], "genero": {"nombre": string, "explicacion": string}}. Cada texto de 1 a 3 frases, en español. "influido_por" y "influyo_a": nombres de artistas que las fuentes mencionan explícitamente como influencia del disco o del artista, y como influidos por él; lista vacía si no hay. Si una sección no tiene datos, devuelve "".`,
    user: JSON.stringify({ album: a.title, artista: a.artist, año: a.release_date?.slice(0, 4) ?? null, fuentes: sources.map((s) => ({ titulo: s.title, tipo: s.kind, texto: s.text.slice(0, s.kind === "album" ? 9000 : 4000) })) }),
    maxOut: 900,
  });
  // Los artistas tienen que aparecer, tal cual, en el texto de alguna fuente.
  const all = sources.map((s) => s.text.toLowerCase()).join("\n");
  const keep = (xs: any) => (Array.isArray(xs) ? xs : []).map((x: any) => String(x).trim()).filter((x: string) => x.length > 1 && all.includes(x.toLowerCase())).slice(0, 8);
  const t = (x: any) => String(x ?? "").trim().slice(0, 600);
  const story: Story = {
    queEs: t(out.que_es), comoSeCreo: t(out.como_se_creo), contexto: t(out.contexto), influencia: t(out.influencia),
    influidoPor: keep(out.influido_por), influyoA: keep(out.influyo_a),
    genero: out.genero?.nombre ? { nombre: t(out.genero.nombre).slice(0, 60), explicacion: t(out.genero.explicacion) } : null,
    fuentes: sources.map((s) => ({ title: `${s.title} (Wikipedia${s.lang === "es" ? " en español" : ""})`, url: s.url })),
    createdAt: new Date().toISOString(),
  };
  if (!story.queEs && !story.comoSeCreo) throw new DomainError("AI_FAIL", "Oído no pudo armar la historia esta vez.");
  await db.query(`INSERT INTO ai_outputs (key, group_id, payload) VALUES ($1,$2,$3) ON CONFLICT (key) DO NOTHING`, [`story:${albumId}`, a.group_id, JSON.stringify(story)]);
  return story;
}
