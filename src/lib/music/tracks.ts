import "server-only";
import { after } from "next/server";
import type { Db } from "../db";
import { findAlbum, getAlbum } from "./deezer";
import type { PlayTrack } from "@/components/TrackPlayer";

/**
 * Lista de temas con muestras de 30 s: del álbum de Deezer guardado o, si se eligió a mano, buscando el mismo disco.
 * Si lo encuentra buscando, lo guarda para la próxima (y la lista si faltaba). Nunca pisa datos existentes.
 */
export async function loadTracks(db: Db, a: { id: string; title: string; artist: string; deezer_id?: string | null; is_fixture?: boolean; tracklist?: any }): Promise<{ tracks: PlayTrack[]; minutes: number }> {
  const stored: { n: number; title: string; lengthMs?: number | null }[] = Array.isArray(a.tracklist) ? a.tracklist : [];
  let dz = null;
  try { dz = a.deezer_id ? await getAlbum(a.deezer_id) : a.is_fixture ? null : await findAlbum(a.title, a.artist); } catch { dz = null; }
  if (dz && !a.deezer_id) {
    const found = dz;
    after(async () => {
      try {
        await db.query(`UPDATE albums SET deezer_id=$2 WHERE id=$1 AND deezer_id IS NULL`, [a.id, String(found.id)]);
        if (!stored.length && found.tracks.length) await db.query(`UPDATE albums SET tracklist=$2 WHERE id=$1 AND jsonb_array_length(tracklist)=0`, [a.id, JSON.stringify(found.tracks.map((t) => ({ n: t.n, title: t.title, lengthMs: t.lengthMs })))]);
      } catch { /* no es crítico */ }
    });
  }
  const tracks: PlayTrack[] = (dz?.tracks?.length ? dz.tracks : stored.map((t) => ({ n: t.n, title: t.title, lengthMs: t.lengthMs ?? null, preview: null }))) as PlayTrack[];
  const minutes = tracks.reduce((acc, t) => acc + (t.lengthMs ?? 0), 0) / 60000;
  return { tracks, minutes };
}

/** «14 temas · 52 min» */
export function tracksLine(n: number, minutes: number): string {
  return [n ? `${n} ${n === 1 ? "tema" : "temas"}` : null, minutes > 1 ? `${Math.round(minutes)} min` : null].filter(Boolean).join(" · ");
}
