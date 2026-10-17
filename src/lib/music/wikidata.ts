import "server-only";
import { getDb } from "../db";

/**
 * Wikidata: datos estructurados y verificables del disco (fecha, sello, productores, dónde se grabó, géneros,
 * premios) y del artista (a quién reconoce como influencia y a quién influyó). Se cachea 30 días.
 */
export interface WikidataInfo {
  albumId: string | null;
  artistId: string | null;
  publicado: string | null;
  sello: string[];
  productores: string[];
  grabado: string[];
  generos: string[];
  premios: string[];
  influidoPor: string[];
  influyoA: string[];
}

const TTL = 30 * 86_400_000;
const UA = () => process.env.MB_USER_AGENT ?? "musica/0.1 (club privado)";

async function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const db = await getDb();
  const c = await db.query<any>(`SELECT payload, fetched_at FROM metadata_cache WHERE key=$1`, [key]);
  if (c[0] && Date.now() - new Date(c[0].fetched_at).getTime() < TTL) return c[0].payload as T;
  const v = await fn();
  await db.query(`INSERT INTO metadata_cache (key, payload) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET payload=$2, fetched_at=now()`, [key, JSON.stringify(v)]);
  return v;
}

async function qidFor(lang: string, title: string): Promise<string | null> {
  const u = new URL(`https://${lang}.wikipedia.org/w/api.php`);
  for (const [k, v] of Object.entries({ action: "query", prop: "pageprops", ppprop: "wikibase_item", titles: title, redirects: "1", format: "json", formatversion: "2", origin: "*" })) u.searchParams.set(k, v);
  const j = await fetch(u, { headers: { "User-Agent": UA() }, signal: AbortSignal.timeout(7000) }).then((r) => r.json()).catch(() => null);
  const q = j?.query?.pages?.[0]?.pageprops?.wikibase_item;
  return typeof q === "string" && /^Q\d+$/.test(q) ? q : null;
}

async function sparql(query: string): Promise<any[]> {
  const u = new URL("https://query.wikidata.org/sparql");
  u.searchParams.set("format", "json"); u.searchParams.set("query", query);
  const j = await fetch(u, { headers: { "User-Agent": UA(), Accept: "application/sparql-results+json" }, signal: AbortSignal.timeout(12000) }).then((r) => r.json()).catch(() => null);
  return j?.results?.bindings ?? [];
}

const label = (b: any, k: string) => { const v = String(b?.[k]?.value ?? ""); return /^Q\d+$/.test(v) || /wikidata\.org\/\.well-known/.test(v) ? "" : v; };
const uniq = (xs: string[], n = 8) => [...new Set(xs.filter(Boolean))].slice(0, n);

/** Busca el disco (y su artista) en Wikidata a partir de las páginas de Wikipedia ya encontradas. */
export async function wikidataInfo(sources: { lang: string; title: string; kind: "album" | "artist" }[]): Promise<WikidataInfo | null> {
  const album = sources.find((s) => s.kind === "album");
  const artist = sources.find((s) => s.kind === "artist");
  if (!album && !artist) return null;
  return cached(`wikidata:${album ? `${album.lang}:${album.title}` : ""}|${artist ? `${artist.lang}:${artist.title}` : ""}`, async () => {
    const albumId = album ? await qidFor(album.lang, album.title) : null;
    let artistId = artist ? await qidFor(artist.lang, artist.title) : null;
    const out: WikidataInfo = { albumId, artistId, publicado: null, sello: [], productores: [], grabado: [], generos: [], premios: [], influidoPor: [], influyoA: [] };
    if (albumId) {
      const rows = await sparql(`SELECT ?p ?v ?vLabel WHERE { VALUES ?p { wdt:P577 wdt:P264 wdt:P162 wdt:P483 wdt:P136 wdt:P166 wdt:P175 } wd:${albumId} ?p ?v . SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en". } } LIMIT 80`);
      const of = (pid: string) => rows.filter((r) => String(r.p?.value ?? "").endsWith(`/${pid}`));
      const date = of("P577").map((r) => String(r.v?.value ?? "")).sort()[0];
      out.publicado = date ? date.slice(0, 10) : null;
      out.sello = uniq(of("P264").map((r) => label(r, "vLabel")), 3);
      out.productores = uniq(of("P162").map((r) => label(r, "vLabel")), 5);
      out.grabado = uniq(of("P483").map((r) => label(r, "vLabel")), 3);
      out.generos = uniq(of("P136").map((r) => label(r, "vLabel")), 5);
      out.premios = uniq(of("P166").map((r) => label(r, "vLabel")), 6);
      if (!artistId) { const perf = of("P175")[0]?.v?.value; const m = /Q\d+$/.exec(String(perf ?? "")); artistId = m ? m[0] : null; out.artistId = artistId; }
    }
    if (artistId) {
      const rows = await sparql(`SELECT ?x ?xLabel ?dir WHERE { { wd:${artistId} wdt:P737 ?x . BIND("by" AS ?dir) } UNION { ?x wdt:P737 wd:${artistId} . BIND("to" AS ?dir) } SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en". } } LIMIT 60`);
      out.influidoPor = uniq(rows.filter((r) => r.dir?.value === "by").map((r) => label(r, "xLabel")), 10);
      out.influyoA = uniq(rows.filter((r) => r.dir?.value === "to").map((r) => label(r, "xLabel")), 10);
    }
    return out;
  }).catch(() => null);
}
