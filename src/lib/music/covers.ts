import "server-only";
import { searchAlbums } from "./deezer";
import { getAlbumByReleaseGroup, searchReleaseGroups } from "./musicbrainz";
import { getDb } from "../db";

/** Portadas asociadas a una identidad de lanzamiento, no imágenes encontradas al azar. */
export interface CoverCandidate {
  url: string;
  source: "MusicBrainz / Cover Art Archive" | "Deezer";
  title: string;
  artist: string;
  releaseDate: string | null;
  mbid?: string;
}
const key = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\(.*?\)|\[.*?\]/g, "").replace(/[^a-z0-9]/g, "");
const exact = (title: string, artist: string, hitTitle: string, hitArtist: string) =>
  key(title) === key(hitTitle) && key(artist) === key(hitArtist);

/** API oficial del Cover Art Archive; no asumir que existe la imagen sin verificar el índice. */
async function confirmedFront(mbid: string): Promise<string | null> {
  const db = await getDb();
  const cacheKey = `coverart:rg:${mbid}`;
  const [cached] = await db.query<{ payload: { url: string | null }; fetched_at: string }>(
    `SELECT payload,fetched_at FROM metadata_cache WHERE key=$1`, [cacheKey],
  );
  if (cached && Date.now() - new Date(cached.fetched_at).getTime() < 14 * 86_400_000) return cached.payload.url;
  const res = await fetch(`https://coverartarchive.org/release-group/${mbid}`, {
    headers: { Accept: "application/json" }, signal: AbortSignal.timeout(9000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Cover Art Archive ${res.status}`);
  const data: any = await res.json();
  const entry = (data.images ?? []).find((x: any) => x.front) ?? data.images?.[0];
  const found = entry?.thumbnails?.["500"] ?? entry?.thumbnails?.["1200"] ?? entry?.image ?? null;
  const url = typeof found === "string" && found.startsWith("https://") ? found : null;
  await db.query(`INSERT INTO metadata_cache (key,payload) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET payload=$2,fetched_at=now()`, [cacheKey, JSON.stringify({ url })]);
  return url;
}

/**
 * Busca primero ediciones originales en MusicBrainz y después Deezer.
 * No crea una imagen de una edición incorrecta cuando el título es ambiguo.
 */
export async function coverCandidates(title: string, artist: string): Promise<CoverCandidate[]> {
  if (!title.trim() || !artist.trim()) return [];
  const out: CoverCandidate[] = [];
  try {
    const q = `releasegroup:"${title.replace(/"/g, "").slice(0, 80)}" AND artist:"${artist.replace(/"/g, "").slice(0, 80)}"`;
    const groups = await searchReleaseGroups(q);
    for (const h of groups.filter((g) => exact(title, artist, g.title, g.artist)).slice(0, 2)) {
      const url = await confirmedFront(h.mbid).catch(() => null);
      if (url) out.push({ url, source: "MusicBrainz / Cover Art Archive", title: h.title, artist: h.artist, releaseDate: h.firstRelease, mbid: h.mbid });
    }
  } catch { /* fallback: Deezer */ }
  try {
    const hits = await searchAlbums(`${artist} ${title}`);
    for (const h of hits.filter((x) => x.cover && exact(title, artist, x.title, x.artist)).slice(0, 3)) {
      if (h.cover) out.push({ url: h.cover, source: "Deezer", title: h.title, artist: h.artist, releaseDate: null });
    }
  } catch { /* la elección manual siempre está disponible */ }
  return out.filter((x, i) => out.findIndex((y) => y.url === x.url) === i).slice(0, 5);
}

/** Fuente alternativa para el importador si Deezer no identifica el álbum o no ofrece portada. */
export async function findOriginalCover(title: string, artist: string) {
  const mb = (await coverCandidates(title, artist))[0];
  if (!mb) return null;
  let release = null;
  if (mb.mbid) release = await getAlbumByReleaseGroup(mb.mbid).catch(() => null);
  return {
    cover: mb.url,
    mbid: mb.mbid ?? null,
    releaseDate: release?.releaseDate ?? mb.releaseDate ?? null,
    label: release?.label ?? null,
    genres: release?.genres ?? [],
    tracks: release?.tracklist ?? [],
  };
}

/** Repara portadas faltantes al visitar un album; nunca modifica una portada ya elegida. */
export async function repairMissingCover(groupId: string, albumId: string): Promise<boolean> {
  const db = await getDb();
  const [album] = await db.query<{ title: string; artist: string; cover_url: string | null }>(
    `SELECT title,artist,cover_url FROM albums WHERE id=$1 AND group_id=$2`, [albumId, groupId]);
  if (!album || album.cover_url) return false;
  const cacheKey = `cover:attempt:${albumId}`;
  const [prior] = await db.query<{ fetched_at: Date }>(`SELECT fetched_at FROM metadata_cache WHERE key=$1`, [cacheKey]);
  if (prior && Date.now() - new Date(prior.fetched_at).getTime() < 2 * 86_400_000) return false;
  // Limitar consultas externas repetidas cuando ninguna fuente tiene portada.
  await db.query(`INSERT INTO metadata_cache(key,payload) VALUES ($1,'{}')
    ON CONFLICT (key) DO UPDATE SET fetched_at=now()`, [cacheKey]);
  const hit = (await coverCandidates(album.title, album.artist))[0];
  if (!hit?.url) return false;
  const { paletteFromUrl } = await import("../palette");
  const palette = await paletteFromUrl(hit.url).catch(() => null);
  const rows = await db.query<{ id: string }>(`UPDATE albums SET cover_url=$3, palette=COALESCE(palette,$4::jsonb)
    WHERE id=$1 AND group_id=$2 AND (cover_url IS NULL OR cover_url='') RETURNING id`,
    [albumId, groupId, hit.url, palette ? JSON.stringify(palette) : null]);
  return !!rows[0];
}
