import "server-only";
import { getDb } from "../db";

/**
 * Fuentes para la ficha del álbum: el artículo del disco en Wikipedia (inglés y español) y, si existe,
 * el del artista. Se guardan en caché 30 días. Oído solo puede escribir a partir de estos textos.
 */
const TTL = 30 * 86_400_000;
const UA = () => process.env.MB_USER_AGENT ?? "musica/0.1";

async function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const db = await getDb();
  const c = await db.query<any>(`SELECT payload, fetched_at FROM metadata_cache WHERE key=$1`, [key]);
  if (c[0] && Date.now() - new Date(c[0].fetched_at).getTime() < TTL) return c[0].payload as T;
  const v = await fn();
  await db.query(`INSERT INTO metadata_cache (key, payload) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET payload=$2, fetched_at=now()`, [key, JSON.stringify(v)]);
  return v;
}

async function api(lang: string, params: Record<string, string>) {
  const u = new URL(`https://${lang}.wikipedia.org/w/api.php`);
  for (const [k, v] of Object.entries({ format: "json", formatversion: "2", origin: "*", ...params })) u.searchParams.set(k, v);
  const r = await fetch(u, { headers: { "User-Agent": UA() }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Wikipedia ${r.status}`);
  return r.json();
}

export interface Source { lang: string; title: string; url: string; text: string; kind: "album" | "artist" }

const stripBrackets = (s: string) => s.replace(/\(.*?\)|\[.*?\]/g, " ").replace(/\s+/g, " ").trim();
const norm = (s: string) => stripBrackets(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

async function findPage(lang: string, query: string, mustInclude: string, kind: "album" | "artist"): Promise<Source | null> {
  const s = await api(lang, { action: "query", list: "search", srsearch: query, srlimit: "5" });
  const hits: any[] = s?.query?.search ?? [];
  const want = norm(mustInclude);
  const hit = hits.find((h) => {
    const nh = norm(h.title);
    return nh.includes(want) || (want.length >= 4 && nh.length >= 4 && want.includes(nh));
  });
  if (!hit) return null;
  const e = await api(lang, { action: "query", prop: "extracts", explaintext: "1", exchars: kind === "album" ? "14000" : "6000", titles: hit.title, redirects: "1" });
  const page = e?.query?.pages?.[0];
  const text = String(page?.extract ?? "").trim();
  if (text.length < 200) return null;
  return { lang, title: page.title, url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, "_"))}`, text, kind };
}

export async function albumSources(title: string, artist: string): Promise<Source[]> {
  const cleanTitle = stripBrackets(title) || title;
  return cached(`wiki:${norm(artist)}:${norm(title)}`, async () => {
    const out: Source[] = [];
    for (const [lang, word] of [["en", "album"], ["es", "álbum"]] as const) {
      try {
        const p = await findPage(lang, `"${cleanTitle}" ${artist} ${word}`, cleanTitle, "album");
        if (p && norm(p.text).includes(norm(artist).split(" ")[0])) out.push(p);
      } catch { /* sin esa fuente */ }
    }
    try {
      const a = await findPage("en", `${artist} band musician`, artist, "artist");
      if (a) out.push(a);
    } catch { /* sin artista */ }
    return out;
  });
}
