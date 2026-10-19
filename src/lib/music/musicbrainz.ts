import { getDb } from "../db";

const BASE = "https://musicbrainz.org/ws/2";
const UA = () => process.env.MB_USER_AGENT ?? "musica/0.1 ( configura-MB_USER_AGENT )";
const TTL_MS = 30 * 86_400_000;

// Cola global: MusicBrainz exige <= 1 solicitud por segundo.
let chain: Promise<unknown> = Promise.resolve();
function throttled<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn);
  chain = run.then(() => new Promise((r) => setTimeout(r, 1100)), () => new Promise((r) => setTimeout(r, 1100)));
  return run;
}

async function mb<T>(path: string): Promise<T> {
  const db = await getDb();
  const cached = await db.query<any>(`SELECT payload, fetched_at FROM metadata_cache WHERE key=$1`, [path]);
  if (cached[0] && Date.now() - new Date(cached[0].fetched_at).getTime() < TTL_MS) return cached[0].payload as T;
  const json = await throttled(async () => {
    const res = await fetch(`${BASE}${path}${path.includes("?") ? "&" : "?"}fmt=json`, {
      headers: { "User-Agent": UA(), Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`MusicBrainz respondió ${res.status}`);
    return res.json();
  });
  await db.query(
    `INSERT INTO metadata_cache (key, payload) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET payload=$2, fetched_at=now()`,
    [path, JSON.stringify(json)],
  );
  return json as T;
}

export interface MbHit {
  mbid: string;
  title: string;
  artist: string;
  firstRelease: string | null;
  type: string | null;
}

export async function searchReleaseGroups(query: string): Promise<MbHit[]> {
  const q = query.trim().slice(0, 120);
  if (!q) return [];
  const r = await mb<any>(`/release-group?query=${encodeURIComponent(q)}&limit=8`);
  return (r["release-groups"] ?? [])
    .filter((g: any) => (g["primary-type"] ?? "Album") === "Album")
    .map((g: any) => ({
      mbid: g.id,
      title: g.title,
      artist: (g["artist-credit"] ?? []).map((a: any) => a.name + (a.joinphrase ?? "")).join(""),
      firstRelease: g["first-release-date"] ?? null,
      type: g["primary-type"] ?? null,
    }));
}

const EXTRA_EDITION = /(deluxe|bonus|expanded|anniversary|collector|super|edition|remix|live|demo|sessions|reissue)/i;

/** Elige la edición "normal": oficial, sin palabras de deluxe/bonus, la más antigua. Si no hay, la más antigua oficial. */
export function pickRelease(releases: any[], groupTitle: string): any | null {
  const official = releases.filter((r) => (r.status ?? "Official") === "Official");
  const pool = official.length ? official : releases;
  const clean = pool.filter((r) => !EXTRA_EDITION.test(r.disambiguation ?? "") && (!EXTRA_EDITION.test(r.title ?? "") || (r.title ?? "") === groupTitle));
  const list = clean.length ? clean : pool;
  return [...list].sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"))[0] ?? null;
}

export interface MbAlbum {
  mbid: string;
  title: string;
  artist: string;
  releaseDate: string | null;
  country: string | null;
  label: string | null;
  genres: string[];
  edition: string | null;
  tracklist: { n: number; title: string; lengthMs: number | null }[];
  coverUrl: string;
}

export async function getAlbumByReleaseGroup(mbid: string): Promise<MbAlbum | null> {
  if (!/^[0-9a-f-]{36}$/i.test(mbid)) return null;
  const rg = await mb<any>(`/release-group/${mbid}?inc=artists+genres+releases`);
  const rel = pickRelease(rg.releases ?? [], rg.title);
  let tracklist: MbAlbum["tracklist"] = [];
  let label: string | null = null;
  let country: string | null = null;
  let date: string | null = rg["first-release-date"] ?? null;
  if (rel) {
    const detail = await mb<any>(`/release/${rel.id}?inc=recordings+labels`);
    tracklist = (detail.media ?? []).flatMap((m: any) => m.tracks ?? []).map((t: any, i: number) => ({ n: i + 1, title: t.title, lengthMs: t.length ?? null }));
    label = detail["label-info"]?.[0]?.label?.name ?? null;
    country = detail.country ?? rel.country ?? null;
    date = detail.date || date;
  }
  return {
    mbid,
    title: rg.title,
    artist: (rg["artist-credit"] ?? []).map((a: any) => a.name + (a.joinphrase ?? "")).join(""),
    releaseDate: date,
    country,
    label,
    genres: (rg.genres ?? []).map((g: any) => g.name),
    edition: rel ? `${rel.title}${rel.disambiguation ? ` (${rel.disambiguation})` : ""}${rel.date ? ` · ${rel.date}` : ""}` : null,
    tracklist,
    coverUrl: `https://coverartarchive.org/release-group/${mbid}/front-500`,
  };
}

/** País de origen del artista (código ISO de 2 letras) según MusicBrainz; null si no hay coincidencia clara. */
export async function artistCountry(name: string): Promise<string | null> {
  const q = name.trim().slice(0, 120);
  if (!q) return null;
  const r = await mb<any>(`/artist?query=${encodeURIComponent(`artist:"${q.replace(/"/g, "")}"`)}&limit=3`);
  const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
  const hit = (r.artists ?? []).find((a: any) => norm(a.name ?? "") === norm(q) && (a.score ?? 0) >= 90);
  const code = hit?.country ?? hit?.area?.["iso-3166-1-codes"]?.[0] ?? null;
  return typeof code === "string" && /^[A-Z]{2}$/.test(code) && code !== "XW" ? code : null;
}
