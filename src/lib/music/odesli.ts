import "server-only";
import { getDb } from "../db";

/**
 * Odesli (song.link): a partir de un enlace de cualquier plataforma devuelve los equivalentes en las demás.
 * Gratis con límite de uso; se cachea 30 días. Si falla, la app sigue con enlaces manuales.
 */
const TTL = 30 * 86_400_000;

export interface Links { ytm: string | null; spotify: string | null; apple: string | null; deezerId: string | null; title: string | null; artist: string | null }

export async function crossLinks(url: string): Promise<Links | null> {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "https:") return null;
  const db = await getDb();
  const key = `odesli:${u.toString()}`;
  const cached = await db.query<any>(`SELECT payload, fetched_at FROM metadata_cache WHERE key=$1`, [key]);
  let json: any;
  if (cached[0] && Date.now() - new Date(cached[0].fetched_at).getTime() < TTL) json = cached[0].payload;
  else {
    try {
      const res = await fetch(`https://api.song.link/v1-alpha.1/links?userCountry=PE&url=${encodeURIComponent(u.toString())}`, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) return null;
      json = await res.json();
      await db.query(`INSERT INTO metadata_cache (key, payload) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET payload=$2, fetched_at=now()`, [key, JSON.stringify(json)]);
    } catch {
      return null;
    }
  }
  const p = json?.linksByPlatform ?? {};
  const entity = json?.entitiesByUniqueId?.[json?.entityUniqueId] ?? null;
  const dz = p.deezer?.entityUniqueId ? String(p.deezer.entityUniqueId).split("::")[1] ?? null : null;
  return {
    ytm: p.youtubeMusic?.url ?? null,
    spotify: p.spotify?.url ?? null,
    apple: p.appleMusic?.url ?? null,
    deezerId: dz && /^\d+$/.test(dz) ? dz : null,
    title: entity?.title ?? null,
    artist: entity?.artistName ?? null,
  };
}
