import "server-only";
import type { Db } from "../db";
import { getDb } from "../db";
import { aiEnabled } from "../ai/budget";
import { callOpenAI, aiInBackground } from "../ai/oido";
import { plain, fixText } from "../text";

/**
 * Lo que enriquece la ficha técnica, con fuentes reales:
 * - Quién toca qué (Discogs: créditos del disco y de cada canción).
 * - La historia de cada canción (Genius: la descripción del tema; El Rajao la resume en español, nunca letras).
 * - Qué escuchar después (Last.fm: otros discos del artista y de artistas parecidos).
 * Todo se arma en segundo plano y se guarda en ai_outputs (`extras1:<albumId>`); las respuestas de las APIs, 30 días en caché.
 */
export interface Credit { role: string; names: string[] }
export interface TrackCredits { title: string; credits: Credit[] }
export interface SongStory { title: string; text: string; url: string }
export interface NextAlbum { title: string; artist: string; image: string | null; url: string; why: "artista" | "parecido" }
export interface Extras { credits: Credit[]; perTrack: TrackCredits[]; discogsUrl: string | null; songs: SongStory[]; next: NextAlbum[]; createdAt: string }

const TTL = 30 * 86_400_000;
const UA = () => process.env.MB_USER_AGENT ?? "musica/0.1";
const KEY = (albumId: string) => `extras1:${albumId}`;
const n = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\(.*?\)|\[.*?\]/g, "").replace(/[^a-z0-9]/g, "");

async function cachedJson(key: string, url: string, headers: Record<string, string> = {}): Promise<any> {
  const db = await getDb();
  const c = await db.query<any>(`SELECT payload, fetched_at FROM metadata_cache WHERE key=$1`, [key]);
  if (c[0] && Date.now() - new Date(c[0].fetched_at).getTime() < TTL) return c[0].payload;
  const r = await fetch(url, { headers: { "User-Agent": UA(), Accept: "application/json", ...headers }, signal: AbortSignal.timeout(9000) });
  if (!r.ok) throw new Error(`${r.status}`);
  const j = await r.json();
  await db.query(`INSERT INTO metadata_cache (key, payload) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET payload=$2, fetched_at=now()`, [key, JSON.stringify(j)]);
  return j;
}

export async function getExtras(db: Db, albumId: string): Promise<Extras | null> {
  const r = await db.query<any>(`SELECT payload FROM ai_outputs WHERE key=$1`, [KEY(albumId)]);
  return r[0]?.payload ?? null;
}

// ---------- Discogs ----------
const ROLE_ES: [RegExp, string][] = [
  [/^producer$/i, "Producción"], [/^co-producer$/i, "Coproducción"], [/^executive producer$/i, "Producción ejecutiva"],
  [/^(recorded by|recording engineer|engineer)$/i, "Grabación"], [/^mixed by$/i, "Mezcla"], [/^mastered by$/i, "Masterización"],
  [/^(written-by|written by|songwriter|composed by|music by|lyrics by)$/i, "Composición"], [/^arranged by$/i, "Arreglos"],
  [/vocals|voice/i, "Voz"], [/backing vocals/i, "Coros"], [/^guitar|guitar$/i, "Guitarra"], [/bass/i, "Bajo"], [/drums/i, "Batería"],
  [/percussion|congas|bongos|timbales|güiro|maracas/i, "Percusión"], [/piano/i, "Piano"], [/keyboards|synth|organ/i, "Teclados"],
  [/trumpet/i, "Trompeta"], [/trombone/i, "Trombón"], [/saxophone|sax/i, "Saxo"], [/violin|strings/i, "Cuerdas"], [/^tres$/i, "Tres"],
  [/laúd|laud/i, "Laúd"], [/cello/i, "Chelo"], [/flute/i, "Flauta"], [/photography|photo/i, "Fotografía"], [/design|artwork|art direction/i, "Arte"],
];
function roleEs(raw: string): string | null {
  const r = raw.replace(/\[.*?\]/g, "").trim();
  for (const [re, es] of ROLE_ES) if (re.test(r)) return es;
  return r.length <= 28 ? r : null;
}
function groupCredits(list: { role: string; name: string }[]): Credit[] {
  const m = new Map<string, Set<string>>();
  for (const c of list) {
    for (const part of c.role.split(",")) {
      const es = roleEs(part); if (!es) continue;
      const name = fixText(c.name.replace(/\s*\(\d+\)$/, "").trim());
      if (!m.has(es)) m.set(es, new Set());
      m.get(es)!.add(name);
    }
  }
  const order = ["Producción", "Coproducción", "Composición", "Arreglos", "Voz", "Coros", "Guitarra", "Bajo", "Batería", "Percusión", "Piano", "Teclados", "Tres", "Laúd", "Trompeta", "Trombón", "Saxo", "Cuerdas", "Grabación", "Mezcla", "Masterización"];
  return [...m.entries()].map(([role, names]) => ({ role, names: [...names].slice(0, 8) }))
    .sort((a, b) => (order.indexOf(a.role) + 1 || 99) - (order.indexOf(b.role) + 1 || 99)).slice(0, 18);
}

async function discogs(title: string, artist: string) {
  const token = process.env.DISCOGS_TOKEN; if (!token) return null;
  const auth = { Authorization: `Discogs token=${token}` };
  const q = new URLSearchParams({ type: "master", artist, release_title: title, per_page: "5" });
  const s = await cachedJson(`dg:s:${n(artist)}:${n(title)}`, `https://api.discogs.com/database/search?${q}`, auth);
  const hit = (s?.results ?? []).find((x: any) => n(String(x.title ?? "")).includes(n(title))) ?? s?.results?.[0];
  if (!hit?.master_id && !hit?.id) return null;
  const master = await cachedJson(`dg:m:${hit.master_id ?? hit.id}`, `https://api.discogs.com/masters/${hit.master_id ?? hit.id}`, auth);
  const relId = master?.main_release; if (!relId) return null;
  const rel = await cachedJson(`dg:r:${relId}`, `https://api.discogs.com/releases/${relId}`, auth);
  const general = (rel?.extraartists ?? []).filter((c: any) => !c.tracks).map((c: any) => ({ role: String(c.role ?? ""), name: String(c.name ?? "") }));
  const tracks: { position: string; title: string; extraartists?: any[] }[] = (rel?.tracklist ?? []).filter((t: any) => t.type_ !== "heading");
  const perTrack: TrackCredits[] = tracks.map((t) => {
    const own = (t.extraartists ?? []).map((c: any) => ({ role: String(c.role ?? ""), name: String(c.name ?? "") }));
    // créditos generales que dicen a qué temas aplican («A1, B2» o «1 to 3»)
    const shared = (rel?.extraartists ?? []).filter((c: any) => c.tracks && String(c.tracks).split(/,\s*/).some((p: string) => p.trim() === t.position || inRange(p, t.position))).map((c: any) => ({ role: String(c.role ?? ""), name: String(c.name ?? "") }));
    return { title: fixText(t.title), credits: groupCredits([...own, ...shared]) };
  }).filter((t) => t.credits.length);
  return { credits: groupCredits(general), perTrack, url: rel?.uri ? String(rel.uri) : null };
}
function inRange(spec: string, pos: string): boolean {
  const m = spec.match(/^\s*([A-Z]?)(\d+)\s+to\s+([A-Z]?)(\d+)\s*$/i); const p = pos.match(/^([A-Z]?)(\d+)$/i);
  if (!m || !p) return false;
  if ((m[1] || p[1]) && m[1].toUpperCase() !== p[1].toUpperCase()) return false;
  return Number(p[2]) >= Number(m[2]) && Number(p[2]) <= Number(m[4]);
}

// ---------- Genius ----------
async function geniusStories(title: string, artist: string, tracks: string[]): Promise<{ title: string; about: string; url: string }[]> {
  const token = process.env.GENIUS_TOKEN; if (!token) return [];
  const auth = { Authorization: `Bearer ${token}` };
  const out: { title: string; about: string; url: string }[] = [];
  for (const t of tracks.slice(0, 16)) {
    try {
      const s = await cachedJson(`gn:s:${n(artist)}:${n(t)}`, `https://api.genius.com/search?q=${encodeURIComponent(`${artist} ${t}`)}`, auth);
      const hit = (s?.response?.hits ?? []).map((h: any) => h.result).find((r: any) => n(r?.primary_artist?.name ?? "").includes(n(artist).slice(0, 6)) && n(r?.title ?? "").startsWith(n(t).slice(0, 8)));
      if (!hit?.id) continue;
      const song = await cachedJson(`gn:song:${hit.id}`, `https://api.genius.com/songs/${hit.id}?text_format=plain`, auth);
      const about = String(song?.response?.song?.description?.plain ?? "").trim();
      if (about.length > 40 && about !== "?") out.push({ title: t, about: about.slice(0, 1600), url: String(hit.url ?? "") });
    } catch { /* un tema sin datos no frena al resto */ }
  }
  return out;
}

// ---------- Last.fm ----------
async function lastfmNext(title: string, artist: string): Promise<NextAlbum[]> {
  const key = process.env.LASTFM_API_KEY; if (!key) return [];
  const api = (params: Record<string, string>) => {
    const u = new URL("https://ws.audioscrobbler.com/2.0/");
    for (const [k, v] of Object.entries({ format: "json", api_key: key, autocorrect: "1", ...params })) u.searchParams.set(k, v);
    return cachedJson(`lf:${params.method}:${n(params.artist ?? "")}:${params.limit ?? ""}`, u.toString());
  };
  const img = (a: any) => { const im = (a?.image ?? []).find((x: any) => x.size === "extralarge")?.["#text"] || (a?.image ?? []).slice(-1)[0]?.["#text"]; return im && !/2a96cbd8b46e442fc41c2b86b821562f/.test(im) ? im : null; };
  const out: NextAlbum[] = [];
  try {
    const own = await api({ method: "artist.gettopalbums", artist, limit: "6" });
    for (const a of own?.topalbums?.album ?? []) {
      if (n(a.name) === n(title) || /(\(|deluxe|remaster|live|greatest|best of|collection)/i.test(a.name)) continue;
      out.push({ title: fixText(a.name), artist: fixText(a.artist?.name ?? artist), image: img(a), url: a.url, why: "artista" });
      if (out.length >= 3) break;
    }
  } catch { /* sigue con los parecidos */ }
  try {
    const sim = await api({ method: "artist.getsimilar", artist, limit: "8" });
    for (const s of (sim?.similarartists?.artist ?? []).slice(0, 6)) {
      try {
        const top = await api({ method: "artist.gettopalbums", artist: s.name, limit: "3" });
        const a = (top?.topalbums?.album ?? []).find((x: any) => !/(\(|deluxe|remaster|live|greatest|best of|collection)/i.test(x.name));
        if (a) out.push({ title: fixText(a.name), artist: fixText(s.name), image: img(a), url: a.url, why: "parecido" });
      } catch { /* siguiente */ }
      if (out.length >= 9) break;
    }
  } catch { /* sin parecidos */ }
  return out;
}

// ---------- todo junto ----------
async function buildExtras(db: Db, userId: string, albumId: string): Promise<void> {
  const a = (await db.query<any>(`SELECT id, group_id, title, artist, tracklist FROM albums WHERE id=$1`, [albumId]))[0];
  if (!a) return;
  const tracks: string[] = (Array.isArray(a.tracklist) ? a.tracklist : []).map((t: any) => String(t.title ?? "")).filter(Boolean);
  const [dg, gn, next] = await Promise.all([
    discogs(a.title, a.artist).catch(() => null),
    geniusStories(a.title, a.artist, tracks).catch(() => []),
    lastfmNext(a.title, a.artist).catch(() => []),
  ]);
  let songs: SongStory[] = [];
  if (gn.length && aiEnabled()) {
    try {
      const out = await callOpenAI(db, userId, a.group_id, "songstories", {
        system: `Resume en español, en 2 o 3 frases cada una, la historia de estas canciones a partir SOLO del texto de Genius que te doy: cómo nació, de qué habla, algún dato de su grabación. Nunca copies letras ni inventes nada que no esté en el texto. Si el texto no aporta nada concreto, omite la canción. Texto plano. Devuelve JSON {"canciones":[{"titulo":string,"historia":string}]}.`,
        user: JSON.stringify({ disco: a.title, artista: a.artist, canciones: gn.map((g) => ({ titulo: g.title, texto: g.about })) }),
        maxOut: 1400,
      }, 45_000);
      for (const c of Array.isArray(out?.canciones) ? out.canciones : []) {
        const g = gn.find((x) => n(x.title) === n(String(c?.titulo ?? "")));
        const text = plain(String(c?.historia ?? "")).slice(0, 600);
        if (g && text.length > 30) songs.push({ title: g.title, text, url: g.url });
      }
    } catch { songs = []; }
  }
  const res: Extras = { credits: dg?.credits ?? [], perTrack: dg?.perTrack ?? [], discogsUrl: dg?.url ?? null, songs, next, createdAt: new Date().toISOString() };
  if (!res.credits.length && !res.perTrack.length && !res.songs.length && !res.next.length) throw new Error("sin datos");
  await db.query(`INSERT INTO ai_outputs (key, group_id, payload) VALUES ($1,$2,$3) ON CONFLICT (key) DO UPDATE SET payload=$3, created_at=now()`, [KEY(albumId), a.group_id, JSON.stringify(res)]);
}

export async function extrasInBackground(db: Db, userId: string, groupId: string, albumId: string): Promise<void> {
  await aiInBackground(db, groupId, KEY(albumId), () => buildExtras(db, userId, albumId), 8);
}
