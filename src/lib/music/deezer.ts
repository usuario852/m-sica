import "server-only";
import { getDb } from "../db";
import { fixText } from "../text";

/**
 * Deezer (API pública, sin clave): búsqueda rápida, portadas grandes y muestras de 30 s.
 * Según sus pautas, las muestras de 30 s se pueden mostrar en apps de terceros; el audio nunca se guarda.
 * Todo pasa por el servidor con caché para no depender del navegador ni repetir consultas.
 */
const BASE = "https://api.deezer.com";
const TTL_SEARCH = 86_400_000;
const TTL_ALBUM = 30 * 86_400_000;

async function dz<T>(path: string, ttl: number): Promise<T> {
  const db = await getDb();
  const key = `dz:${path}`;
  const cached = await db.query<any>(`SELECT payload, fetched_at FROM metadata_cache WHERE key=$1`, [key]);
  if (cached[0] && Date.now() - new Date(cached[0].fetched_at).getTime() < ttl) return cached[0].payload as T;
  const res = await fetch(`${BASE}${path}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Deezer respondió ${res.status}`);
  const json = await res.json();
  if (json?.error) throw new Error(`Deezer: ${json.error.message ?? "error"}`);
  await db.query(`INSERT INTO metadata_cache (key, payload) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET payload=$2, fetched_at=now()`, [key, JSON.stringify(json)]);
  return json as T;
}

export interface DzHit { id: number; title: string; artist: string; cover: string | null; tracks: number | null; type: string }
export interface DzTrack { n: number; title: string; lengthMs: number | null; preview: string | null; id?: number }
export interface DzAlbum {
  id: number; title: string; artist: string; cover: string | null; releaseDate: string | null; label: string | null;
  genres: string[]; tracks: DzTrack[]; durationMin: number | null; type: string; link: string;
}

const TYPE: Record<string, string> = { album: "Álbum", ep: "EP", single: "Sencillo", compile: "Recopilatorio" };

export async function searchAlbums(query: string): Promise<DzHit[]> {
  const q = query.trim().slice(0, 120);
  if (q.length < 2) return [];
  const r = await dz<any>(`/search/album?q=${encodeURIComponent(q)}&limit=12`, TTL_SEARCH);
  return (r.data ?? []).map((a: any) => ({
    id: a.id,
    title: fixText(a.title),
    artist: fixText(a.artist?.name ?? ""),
    cover: a.cover_xl ?? a.cover_big ?? null,
    tracks: typeof a.nb_tracks === "number" ? a.nb_tracks : null,
    type: TYPE[a.record_type] ?? "Álbum",
  }));
}

export interface DzTrackHit { id: number; title: string; artist: string; cover: string | null }
/** Busca una canción concreta (para poder escuchar 30 s de lo que El Rajao menciona). */
export async function searchTrack(title: string, artist?: string | null): Promise<DzTrackHit | null> {
  const t = title.trim().slice(0, 80);
  if (t.length < 2) return null;
  const q = artist ? `track:"${t}" artist:"${artist.trim().slice(0, 50)}"` : `track:"${t}"`;
  const r = await dz<any>(`/search/track?q=${encodeURIComponent(q)}&limit=5`, TTL_SEARCH);
  const n = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  const h = (r.data ?? []).find((x: any) => x?.preview && (n(x.title).startsWith(n(t)) || n(x.title_short ?? "") === n(t)));
  return h ? { id: h.id, title: fixText(h.title_short ?? h.title), artist: fixText(h.artist?.name ?? ""), cover: h.album?.cover_medium ?? null } : null;
}

export async function getAlbum(id: number | string): Promise<DzAlbum> {
  if (!/^\d{1,15}$/.test(String(id))) throw new Error("id no válido");
  const a = await dz<any>(`/album/${id}`, TTL_ALBUM);
  const tracks: DzTrack[] = (a.tracks?.data ?? []).map((t: any, i: number) => ({
    n: i + 1,
    title: fixText(t.title),
    lengthMs: typeof t.duration === "number" ? t.duration * 1000 : null,
    // El enlace de Deezer vence: se pide fresco al tocar, vía /api/music/preview (redirección).
    preview: typeof t.preview === "string" && t.preview.startsWith("https://") && typeof t.id === "number" ? `/api/music/preview?track=${t.id}` : null,
    id: typeof t.id === "number" ? t.id : undefined,
  }));
  return {
    id: a.id,
    title: fixText(a.title),
    artist: fixText(a.artist?.name ?? ""),
    cover: a.cover_xl ?? a.cover_big ?? null,
    releaseDate: a.release_date ?? null,
    label: a.label ?? null,
    genres: (a.genres?.data ?? []).map((g: any) => g.name).filter(Boolean),
    tracks,
    durationMin: typeof a.duration === "number" ? Math.round(a.duration / 60) : null,
    type: TYPE[a.record_type] ?? "Álbum",
    link: a.link ?? `https://www.deezer.com/album/${a.id}`,
  };
}

/** Busca en Deezer el mismo álbum (por título y artista) para tener muestras de 30 s aunque se haya elegido a mano. */
export async function findAlbum(title: string, artist: string): Promise<DzAlbum | null> {
  const n = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\(.*?\)|\[.*?\]/g, "").replace(/[^a-z0-9]/g, "");
  const hits = await searchAlbums(`${artist} ${title}`);
  let h = hits.find((x) => n(x.artist) === n(artist) && n(x.title) === n(title)) ?? hits.find((x) => n(x.artist) === n(artist) && (n(x.title).includes(n(title)) || n(title).includes(n(x.title))));
  if (!h) {
    // Segundo intento: solo por título, aceptando al artista si coincide en parte (p. ej. «Beach House» vs «Beach House & …»).
    const more = await searchAlbums(title).catch(() => [] as DzHit[]);
    h = more.find((x) => n(x.title) === n(title) && (n(x.artist).includes(n(artist)) || n(artist).includes(n(x.artist))));
  }
  return h ? getAlbum(h.id) : null;
}
