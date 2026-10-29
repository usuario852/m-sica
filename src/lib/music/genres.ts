import "server-only";
import type { Db } from "../db";
import { getDb } from "../db";
import { aiEnabled } from "../ai/budget";
import { callOpenAI, aiInBackground } from "../ai/oido";
import { getResearch } from "../ai/research";
import { fixText } from "../text";
import { MAIN_GENRES, mainOf, type MainGenre } from "./genreFamilies";

/**
 * Géneros de cada disco: género(s) principal(es) de una lista fija y subgéneros concretos.
 * Se juntan de varias fuentes (MusicBrainz, Discogs, Last.fm, la investigación web y los del disco)
 * y El Rajao los ordena: quita repetidos, traduce y decide cuál es el principal.
 * Se guarda en ai_outputs (`genres2:<album>`). Sin IA, se usa el mapeo fijo de genreFamilies.
 */
/** Tres niveles: principal (lista fija) › subgénero › sub-subgénero (con su subgénero «padre»). */
export interface AlbumGenres { main: MainGenre[]; sub: string[]; deep?: { name: string; parent: string }[]; sources: string[]; createdAt: string }
const KEY = (albumId: string) => `genres3:${albumId}`;
const OLD = (albumId: string) => `genres2:${albumId}`;
const TTL = 30 * 86_400_000;
const UA = () => process.env.MB_USER_AGENT ?? "musica/0.1 (club privado)";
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

/** Los géneros ordenados de cada disco; `fresh` dice cuáles ya tienen los tres niveles. */
export async function getGenresMap(db: Db, albumIds: string[]): Promise<{ map: Map<string, AlbumGenres>; fresh: Set<string> }> {
  const map = new Map<string, AlbumGenres>(); const fresh = new Set<string>();
  if (!albumIds.length) return { map, fresh };
  const r = await db.query<any>(`SELECT key, payload FROM ai_outputs WHERE key = ANY($1::text[])`, [[...albumIds.map(KEY), ...albumIds.map(OLD)]]);
  for (const x of r.filter((y: any) => String(y.key).startsWith("genres2:"))) map.set(String(x.key).slice(8), x.payload);
  for (const x of r.filter((y: any) => String(y.key).startsWith("genres3:"))) { map.set(String(x.key).slice(8), x.payload); fresh.add(String(x.key).slice(8)); }
  return { map, fresh };
}

/** Sin la versión ordenada todavía: familias a partir de los géneros que trae el disco. */
export function fallbackGenres(raw: string[]): { main: MainGenre[]; sub: string[] } {
  const main = [...new Set(raw.map(mainOf).filter((x): x is MainGenre => !!x))];
  const sub = [...new Set(raw.map((g) => fixText(g).trim()).filter((g) => g && !MAIN_GENRES.some((m) => n(m) === n(g))))];
  // Sin datos no se inventa «Otros»: el disco queda fuera del filtro hasta que se ordenen sus géneros.
  return { main, sub: sub.slice(0, 6) };
}

async function collect(title: string, artist: string, albumId: string, db: Db): Promise<{ from: string; tags: string[] }[]> {
  const out: { from: string; tags: string[] }[] = [];
  await Promise.all([
    (async () => {
      const q = encodeURIComponent(`releasegroup:"${title.replace(/"/g, "")}" AND artist:"${artist.replace(/"/g, "")}"`);
      const s = await cachedJson(`mbg:s:${n(artist)}:${n(title)}`, `https://musicbrainz.org/ws/2/release-group/?query=${q}&fmt=json&limit=3`);
      const rg = (s?.["release-groups"] ?? [])[0];
      if (!rg?.id) return;
      const d = await cachedJson(`mbg:rg:${rg.id}`, `https://musicbrainz.org/ws/2/release-group/${rg.id}?inc=genres+tags+artist-credits&fmt=json`);
      const tags = [...(d?.genres ?? []), ...(d?.tags ?? [])].sort((a: any, b: any) => (b.count ?? 0) - (a.count ?? 0)).map((t: any) => String(t.name));
      if (tags.length) out.push({ from: "MusicBrainz", tags: tags.slice(0, 15) });
    })().catch(() => {}),
    (async () => {
      const token = process.env.DISCOGS_TOKEN; if (!token) return;
      const qs = new URLSearchParams({ type: "master", artist, release_title: title, per_page: "3" });
      const s = await cachedJson(`dg:s:${n(artist)}:${n(title)}`, `https://api.discogs.com/database/search?${qs}`, { Authorization: `Discogs token=${token}` });
      const hit = (s?.results ?? [])[0];
      const tags = [...(hit?.genre ?? []), ...(hit?.style ?? [])].map(String);
      if (tags.length) out.push({ from: "Discogs", tags });
    })().catch(() => {}),
    (async () => {
      const key = process.env.LASTFM_API_KEY; if (!key) return;
      const u = new URL("https://ws.audioscrobbler.com/2.0/");
      for (const [k, v] of Object.entries({ method: "album.gettoptags", artist, album: title, api_key: key, format: "json", autocorrect: "1" })) u.searchParams.set(k, v);
      const j = await cachedJson(`lf:albtags:${n(artist)}:${n(title)}`, u.toString());
      const tags = (j?.toptags?.tag ?? []).filter((t: any) => Number(t.count) >= 10).map((t: any) => String(t.name)).slice(0, 12);
      if (tags.length) out.push({ from: "Last.fm", tags });
    })().catch(() => {}),
  ]);
  const r = await getResearch(db, albumId).catch(() => null);
  if (r?.genres?.length) out.push({ from: "investigación", tags: r.genres.map((g) => g.name) });
  return out;
}

async function build(db: Db, userId: string, albumId: string): Promise<void> {
  const a = (await db.query<any>(`SELECT id, group_id, title, artist, genres, release_date FROM albums WHERE id=$1`, [albumId]))[0];
  if (!a) return;
  const found = await collect(a.title, a.artist, a.id, db);
  const own = (a.genres ?? []) as string[];
  const all = [...own, ...found.flatMap((f) => f.tags)];
  let res: { main: MainGenre[]; sub: string[]; deep?: { name: string; parent: string }[] } = fallbackGenres(all);
  if (aiEnabled() && all.length) {
    const out = await callOpenAI(db, userId, a.group_id, "genres", {
      system: `Ordenas los géneros de un disco. Te paso etiquetas de varias fuentes (pueden tener ruido: años, países, opiniones). Elige 1 o 2 géneros PRINCIPALES SOLO de esta lista: ${MAIN_GENRES.join(", ")}. Luego arma DOS niveles más: "subgeneros" son estilos amplios dentro de un principal (ej.: indie rock, post-punk, rock alternativo, dream pop, salsa, son cubano, bolero, house, trip hop) y "estilos" son variantes más específicas que cuelgan de uno de esos subgéneros (ej.: shoegaze cuelga de indie rock o de dream pop; salsa dura cuelga de salsa; new wave cuelga de post-punk). Usa nombres reconocidos, como se dicen en español (minúscula salvo nombres propios; «rock alternativo», no «alternative rock»), sin años, países, décadas ni adjetivos, sin repetir niveles. Hasta 5 subgéneros y 4 estilos, del más al menos representativo. Si no hay un estilo específico, deja "estilos" vacío. Si las fuentes no coinciden, prefiere MusicBrainz y Discogs. JSON {"principales":[string],"subgeneros":[string],"estilos":[{"nombre":string,"subgenero":string}]}.`,
      user: JSON.stringify({ disco: a.title, artista: a.artist, año: a.release_date?.slice(0, 4) ?? null, del_disco: own, fuentes: found }),
      maxOut: 320,
    }, 30_000).catch(() => null);
    const main = (Array.isArray(out?.principales) ? out.principales : []).map((x: any) => MAIN_GENRES.find((m) => n(m) === n(String(x)))).filter(Boolean) as MainGenre[];
    const sub = (Array.isArray(out?.subgeneros) ? out.subgeneros : []).map((x: any) => fixText(String(x)).replace(/\s+/g, " ").trim().slice(0, 32))
      .filter((x: string) => x.length > 1 && !MAIN_GENRES.some((m) => n(m) === n(x)));
    const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
    const subs = [...new Set<string>(sub.map(cap))].slice(0, 5);
    const deep = (Array.isArray(out?.estilos) ? out.estilos : []).map((x: any) => ({ name: cap(fixText(String(x?.nombre ?? "")).replace(/\s+/g, " ").trim().slice(0, 32)), parent: subs.find((p) => n(p) === n(String(x?.subgenero ?? ""))) ?? "" }))
      .filter((x: { name: string; parent: string }) => x.name.length > 1 && x.parent && !subs.some((p) => n(p) === n(x.name))).slice(0, 4);
    if (main.length) res = { main: [...new Set(main)].slice(0, 2), sub: subs, deep };
  }
  const payload: AlbumGenres = { ...res, sources: found.map((f) => f.from), createdAt: new Date().toISOString() };
  await db.query(`INSERT INTO ai_outputs (key, group_id, payload) VALUES ($1,$2,$3) ON CONFLICT (key) DO UPDATE SET payload=$3, created_at=now()`, [KEY(albumId), a.group_id, JSON.stringify(payload)]);
}

export async function genresInBackground(db: Db, userId: string, groupId: string, albumId: string): Promise<void> {
  await aiInBackground(db, groupId, KEY(albumId), () => build(db, userId, albumId), 4);
}
