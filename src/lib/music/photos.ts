import "server-only";
import { getDb } from "../db";

/**
 * Fotos reales para la ficha (nunca generadas): Wikimedia Commons (vía los artículos de Wikipedia),
 * Deezer (foto del artista) y Discogs (contraportadas, vinilo, insertos) si hay DISCOGS_TOKEN.
 * Cada foto lleva su fuente y crédito. Todo se cachea 30 días.
 */
export interface Photo { id: string; url: string; caption: string; credit: string; source: "Wikimedia" | "Deezer" | "Discogs"; width?: number; height?: number }

const TTL = 30 * 86_400_000;
const UA = () => process.env.MB_USER_AGENT ?? "musica/0.1";

async function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const db = await getDb();
  const c = await db.query<any>(`SELECT payload, fetched_at FROM metadata_cache WHERE key=$1`, [key]);
  if (c[0] && Date.now() - new Date(c[0].fetched_at).getTime() < TTL) return c[0].payload as T;
  try {
    const v = await fn();
    await db.query(`INSERT INTO metadata_cache (key, payload) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET payload=$2, fetched_at=now()`, [key, JSON.stringify(v)]);
    return v;
  } catch (err) {
    if (c[0]?.payload) return c[0].payload as T;
    throw err;
  }
}
const strip = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim();
const SKIP = /(logo|icon|flag|symbol|commons-|wiki|disambig|stub|signature|question|edit-clear|padlock|portal|sound|audio|\.svg$|\.ogg$|\.oga$|\.mid$)/i;

/** Fotos de Wikimedia Commons usadas en un artículo de Wikipedia. */
export async function wikiPhotos(lang: string, pageTitle: string, max = 6): Promise<Photo[]> {
  return cached(`wikiphotos:${lang}:${pageTitle}`, async () => {
    const api = (params: Record<string, string>) => {
      const u = new URL(`https://${lang}.wikipedia.org/w/api.php`);
      for (const [k, v] of Object.entries({ format: "json", formatversion: "2", origin: "*", ...params })) u.searchParams.set(k, v);
      return fetch(u, { headers: { "User-Agent": UA() }, signal: AbortSignal.timeout(8000) }).then((r) => r.json());
    };
    const list = await api({ action: "query", prop: "images", titles: pageTitle, imlimit: "40", redirects: "1" });
    const files: string[] = (list?.query?.pages?.[0]?.images ?? []).map((i: any) => i.title).filter((t: string) => /\.(jpe?g|png|webp)$/i.test(t) && !SKIP.test(t)).slice(0, 15);
    if (!files.length) return [];
    const info = await api({ action: "query", prop: "imageinfo", titles: files.join("|"), iiprop: "url|extmetadata|size", iiurlwidth: "1200" });
    const out: Photo[] = [];
    for (const p of info?.query?.pages ?? []) {
      const ii = p?.imageinfo?.[0];
      if (!ii?.thumburl || (ii.width && ii.width < 400)) continue;
      const md = ii.extmetadata ?? {};
      const desc = strip(md.ImageDescription?.value ?? "") || p.title.replace(/^(File|Archivo):/, "").replace(/\.[a-z]+$/i, "").replace(/_/g, " ");
      const author = strip(md.Artist?.value ?? "") || "Autor en Wikimedia Commons";
      const lic = strip(md.LicenseShortName?.value ?? "");
      out.push({ id: `wm:${p.title}`, url: ii.thumburl, caption: desc.slice(0, 240), credit: `${author.slice(0, 80)}${lic ? `, ${lic}` : ""}, vía Wikimedia Commons`, source: "Wikimedia", width: ii.thumbwidth, height: ii.thumbheight });
      if (out.length >= max) break;
    }
    return out;
  }).catch(() => []);
}

/** Foto principal de un artista en Deezer (también sirve para los artistas relacionados). */
export async function artistPhoto(name: string): Promise<Photo | null> {
  const q = name.trim();
  if (!q) return null;
  return cached(`dzartist:${q.toLowerCase()}`, async () => {
    const r = await fetch(`https://api.deezer.com/search/artist?q=${encodeURIComponent(q)}&limit=3`, { signal: AbortSignal.timeout(6000) }).then((x) => x.json());
    const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
    const a = (r?.data ?? []).find((x: any) => norm(x.name) === norm(q)) ?? null;
    if (!a?.picture_xl || /\/artist\/\/|images\/artist\/\//.test(a.picture_xl)) return null;
    return { id: `dz:${a.id}`, url: a.picture_xl, caption: a.name, credit: "Foto de Deezer", source: "Deezer" } as Photo;
  }).catch(() => null);
}

/** Discogs: imágenes del lanzamiento (portada, contraportada, vinilo, inserto) y créditos. Requiere DISCOGS_TOKEN. */
export async function discogsRelease(title: string, artist: string): Promise<{ photos: Photo[]; credits: { role: string; name: string }[]; country: string | null; year: number | null; notes: string | null } | null> {
  const token = process.env.DISCOGS_TOKEN;
  if (!token) return null;
  return cached(`discogs:${artist.toLowerCase()}:${title.toLowerCase()}`, async () => {
    const h = { Authorization: `Discogs token=${token}`, "User-Agent": UA() };
    const s = await fetch(`https://api.discogs.com/database/search?type=master&artist=${encodeURIComponent(artist)}&release_title=${encodeURIComponent(title)}&per_page=3`, { headers: h, signal: AbortSignal.timeout(8000) }).then((r) => r.json());
    let hit = s?.results?.[0];
    if (!hit) {
      const r2 = await fetch(`https://api.discogs.com/database/search?type=release&artist=${encodeURIComponent(artist)}&release_title=${encodeURIComponent(title)}&per_page=3`, { headers: h, signal: AbortSignal.timeout(8000) }).then((r) => r.json());
      hit = r2?.results?.[0];
    }
    if (!hit) return null;
    const masterId = hit.master_id || (hit.type === "master" ? hit.id : null);
    const master = masterId ? await fetch(`https://api.discogs.com/masters/${masterId}`, { headers: h, signal: AbortSignal.timeout(8000) }).then((r) => r.json()) : null;
    const relId = master?.main_release ?? (hit.type === "release" ? hit.id : null);
    if (!relId) return null;
    const rel = await fetch(`https://api.discogs.com/releases/${relId}`, { headers: h, signal: AbortSignal.timeout(8000) }).then((r) => r.json());
    const photos: Photo[] = (rel?.images ?? []).slice(0, 8).map((im: any, i: number) => ({
      id: `dg:${relId}:${i}`, url: im.uri, caption: im.type === "primary" ? "Portada original" : "Imagen del lanzamiento original (contraportada, vinilo o inserto)", credit: "Imagen de Discogs", source: "Discogs" as const, width: im.width, height: im.height,
    }));
    const credits = (rel?.extraartists ?? []).slice(0, 30).map((x: any) => ({ role: String(x.role ?? ""), name: String(x.name ?? "").replace(/\s\(\d+\)$/, "") })).filter((c: any) => c.role && c.name);
    return { photos, credits, country: rel?.country ?? null, year: rel?.year ?? null, notes: typeof rel?.notes === "string" ? rel.notes.slice(0, 3000) : null };
  }).catch(() => null);
}
