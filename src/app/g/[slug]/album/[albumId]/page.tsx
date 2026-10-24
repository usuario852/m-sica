import { visibleCycleSql } from "@/lib/domain/visibility";
import QRCode from "qrcode";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { canReadRevealedCycle } from "@/lib/domain/groups";
import { Cover } from "@/components/ui";
import { schemeVars } from "@/lib/scheme";
import Recolor from "@/components/rx/Recolor";
import { RxCover } from "@/components/rx/Bits";
import Listen from "@/components/rx/Listen";
import Rajao from "@/components/rx/Rajao";
import { labelColor } from "@/lib/scheme";
import { Ic } from "@/components/rx/Ic";
import { albumStoryResetAction, addAlbumSourceAction, refreshAlbumResearchAction, updateAlbumLinkAction, updateAlbumCoverAction } from "@/app/actions";
import { artistPhoto } from "@/lib/music/photos";
import type { StoryPhoto } from "@/lib/ai/oido";
import PendingButton from "@/components/PendingButton";
import CoverAlternatives from "@/components/CoverAlternatives";
import UploadAlbumCover from "@/components/UploadAlbumCover";
import CoverMorph from "@/components/CoverMorph";
import { countryName } from "@/lib/countries";
import { aiEnabled } from "@/lib/ai/budget";
import { getResearch, getSourceLinks, researchAlbum, researchStale } from "@/lib/ai/research";
import { getStory, captionLine, STORY_VERSION, aiInBackground, aiFailure, albumStory } from "@/lib/ai/oido";
import AutoRefresh from "@/components/AutoRefresh";
import { normKey } from "@/lib/domain/cycles";
import { after } from "next/server";
import { loadTracks, tracksLine } from "@/lib/music/tracks";
import { extrasInBackground, extrasStale, getExtras } from "@/lib/music/extras";
import Linked, { prepTerms, type LinkTerm } from "@/components/rx/Linked";
import Brand from "@/components/rx/Brand";
import Facts, { type FactItem, type Topic } from "@/components/rx/Facts";
import WikiLayer, { type WikiEntry } from "@/components/rx/WikiLayer";
import InfluenceMap, { type MapData, type MapNode } from "@/components/rx/InfluenceMap";
import { wikiInBackground } from "@/lib/ai/wiki";
import { ytmSearch } from "@/lib/links";
import { criticsInBackground, getCritics } from "@/lib/ai/critics";

export const metadata = { title: "Ficha del álbum" };
export const maxDuration = 300;

export default async function AlbumPage({ params, searchParams }: { params: Promise<{ slug: string; albumId: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug, albumId } = await params;
  const q = await searchParams;
  const { user, ctx } = await requireGroup(slug);
  if (!/^[0-9a-f-]{36}$/i.test(albumId)) notFound();
  const db = await getDb();
  const a = (await db.query<any>(`SELECT * FROM albums WHERE id=$1 AND group_id=$2`, [albumId, ctx.groupId]))[0];
  if (!a) notFound();
  const cyc = (await db.query<any>(`SELECT id, picker_id, status FROM cycles WHERE album_id=$1 AND group_id=$2 ORDER BY starts_at DESC LIMIT 1`, [albumId, ctx.groupId]))[0];
  if (cyc?.status === "revealed" && !(await canReadRevealedCycle(db,ctx.groupId,user.id,cyc.id))) notFound();
  const revealed = cyc?.status === "revealed";
  const fromCycle = q.from && /^[0-9a-f-]{36}$/i.test(q.from) && q.from === cyc?.id ? q.from : null;
  // Actualizacion de portada faltante en segundo plano, sin sobrescribir datos.
  if (!a.cover_url && !a.is_fixture) after(async () => {
    try { const { repairMissingCover } = await import("@/lib/music/covers"); await repairMissingCover(ctx.groupId, a.id); }
    catch { /* La ficha funciona incluso sin imagen. */ }
  });
  const canEdit = ctx.role === "owner" || cyc?.picker_id === user.id;
  const pk = cyc ? (await db.query<any>(`SELECT display_name, avatar_color FROM users WHERE id=$1`, [cyc.picker_id]))[0] : null;
  const qr = a.ytm_url ? await QRCode.toString(a.ytm_url, { type: "svg", margin: 1, width: 180 }) : null;
  const { tracks, minutes } = await loadTracks(db, a);
  // La ficha completa se ve desde que el disco entra a la semana. Antes de revelar solo se oculta la crítica.
  const ficha = revealed || cyc?.status === "listening";
  const story = ficha ? await getStory(db, a.id) : null;
  const research = ficha ? await getResearch(db, a.id) : null;
  const sourceLinks = ficha && ctx.role === "owner" ? await getSourceLinks(db, a.id) : [];
  // Conexiones dentro del propio grupo: solamente discos ya revelados, sin mezclar clubes.
  const connectedArtists = [a.artist, ...(research?.connections ?? []).map((c) => c.artist)]
    .map((s: string) => s.trim().toLowerCase()).filter(Boolean).slice(0, 11);
  const clubConnections = revealed ? await db.query<{ id: string; title: string; artist: string; cover_url: string | null }>(
    `SELECT a.id, a.title, a.artist, a.cover_url FROM albums a
       WHERE a.group_id=$1 AND a.id<>$2 AND lower(a.artist) = ANY($3::text[])
         AND EXISTS (SELECT 1 FROM cycles c WHERE c.group_id=$1 AND c.album_id=a.id AND ${visibleCycleSql("c", "$4")})
       ORDER BY a.title LIMIT 8`, [ctx.groupId, a.id, connectedArtists, user.id],
  ) : [];
  const ai = aiEnabled();
  const heroPhoto = story?.fotos?.[0] ?? null;
  const inlinePhotos = story?.fotos?.slice(1) ?? [];
  // Árbol de influencias: quién lo influyó, a quién influyó, quién suena parecido y con quién trabajó.
  const uniq = (xs: string[], not: string[] = []) => { const seen = new Set(not.map((x) => x.toLowerCase())); seen.add(String(a.artist).toLowerCase()); return xs.map((x) => x.trim()).filter((x) => x && !seen.has(x.toLowerCase()) && (seen.add(x.toLowerCase()), true)); };
  const conns = research?.connections ?? [];
  const mFrom = ficha ? uniq([...(story?.influidoPor ?? []), ...conns.filter((c) => c.kind === "influencia_recibida").map((c) => c.artist)]).slice(0, 10) : [];
  const mTo = ficha ? uniq([...(story?.influyoA ?? []), ...conns.filter((c) => c.kind === "influencia_ejercida").map((c) => c.artist)], mFrom).slice(0, 10) : [];
  const extrasEarly = ficha ? await getExtras(db, a.id) : null;
  const mLike = ficha ? uniq([...conns.filter((c) => c.kind === "afinidad").map((c) => c.artist), ...(extrasEarly?.next ?? []).filter((x) => x.why === "parecido").map((x) => x.artist)], [...mFrom, ...mTo]).slice(0, 10) : [];
  const mWith = ficha ? uniq(conns.filter((c) => c.kind === "produccion" || c.kind === "colaboracion").map((c) => c.artist), [...mFrom, ...mTo, ...mLike]).slice(0, 8) : [];
  const names = [...mFrom, ...mTo, ...mLike, ...mWith].slice(0, 24);
  const photos = await Promise.all(names.map((nm) => artistPhoto(nm).catch(() => null)));
  const photoOf = (nm: string) => photos[names.indexOf(nm)]?.url ?? null;
  const selfTitled = normKey(a.title) === normKey(a.artist);
  const year = a.release_date?.slice(0, 4) ?? null;
  const country = countryName(a.country);
  const oldStory = !!story && story.v !== STORY_VERSION;
  if (ai && ficha && !a.is_fixture) {
    if (!research || await researchStale(db, a.id)) after(() => aiInBackground(db, ctx.groupId, `webresearch:${a.id}`, () => researchAlbum(db, user.id, a.id), 6));
    else if (!story || oldStory) after(() => aiInBackground(db, ctx.groupId, `story:${a.id}`, () => albumStory(db, user.id, a.id, { force: oldStory })));
  }
  const extras = extrasEarly;
  if (ficha && !a.is_fixture && (!extras || await extrasStale(db, a.id))) after(() => extrasInBackground(db, user.id, ctx.groupId, a.id));
  // Lo que más se toca (el artista y su género) se deja buscado de antemano, así «Ver más» abre al toque.
  if (ai && ficha && !a.is_fixture && research?.v === 3) after(async () => {
    await wikiInBackground(db, user.id, ctx.groupId, "banda", a.artist, { album: a.title, artist: a.artist }).catch(() => {});
    const g0 = (research.genres?.[0]?.name ?? (a.genres ?? [])[0]) as string | undefined;
    if (g0) await wikiInBackground(db, user.id, ctx.groupId, "genero", g0, { album: a.title, artist: a.artist }).catch(() => {});
  });
  // La crítica externa: solo después de la rajada.
  const critics = revealed ? await getCritics(db, a.id) : null;
  if (revealed && !critics && !a.is_fixture) after(() => criticsInBackground(db, user.id, ctx.groupId, a.id));
  const storyFail = !story && ai ? (await aiFailure(db, research ? `story:${a.id}` : `webresearch:${a.id}`)) : null;
  const facts = [
    year && { k: "Año", v: year },
    tracks.length > 0 && { k: "Temas", v: String(tracks.length) },
    minutes > 1 && { k: "Minutos", v: String(Math.round(minutes)) },
    country && { k: "País", v: country },
  ].filter(Boolean) as { k: string; v: string }[];
  const kicker = ["La ficha", ...(a.genres ?? []).slice(0, 1)].join(" · ");
  let n = 0;
  const num = () => String(++n).padStart(2, "0");
  const findings = (research?.findings ?? story?.investigacion ?? []).filter((f) => revealed || f.kind !== "recepcion");
  const quotes = research?.quotes ?? [];
  const videos = research?.videos ?? [];
  const ytId = (u: string) => { try { const x = new URL(u); return x.hostname.includes("youtu.be") ? x.pathname.slice(1) : x.searchParams.get("v"); } catch { return null; } };
  const VKIND: Record<string, string> = { clip: "Videoclip", en_vivo: "En vivo", entrevista: "Entrevista", documental: "Documental" };
  const sec: [string, string][] = [];
  if (story?.resumen || story?.queEs) sec.push(["resumen", "Resumen"]);
  // Datos curiosos: lo de todas las fuentes en un solo lugar, sin repetidos ni obviedades (como la lista de temas).
  const nrm = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 3);
  const similar = (a: string, b: string) => { const A = new Set(nrm(a)), B = new Set(nrm(b)); if (!A.size || !B.size) return false; let k = 0; for (const w of A) if (B.has(w)) k++; return k / Math.min(A.size, B.size) >= 0.5; };
  const trackSet = tracks.map((t) => t.title.toLowerCase()).filter((t) => t.length > 2);
  const obvious = (t: string) => /\b(incluye|contiene|consta de|tiene)\s+(\d+|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince)\s+(canciones|temas|pistas)|tracklist|lista de (canciones|temas)|^(el (álbum|disco)|\S+) (fue )?(lanzado|publicado|editado) el \d+ de \w+ de \d{4}[^,;]*\.?$/i.test(t.trim()) || trackSet.filter((x) => t.toLowerCase().includes(x)).length >= 4;
  const topicOf = (t: string): Topic => /portada|cubierta|fotograf|arte del disco|dise[nñ]o gr[aá]fico|artwork/i.test(t) ? "portada"
    : /grab|estudio|produc|mezcl|mastering|ingenier|sesi[oó]n/i.test(t) ? "grabacion"
    : /canci[oó]n|tema |sencillo|single|letra/i.test(t) ? "canciones"
    : /cr[ií]tica|rese[nñ]a|calificaci|puntuaci|premio|nominad|lista de (los )?mejores|ranking/i.test(t) ? "critica" : "contexto";
  const KIND: Record<string, Topic> = { grabacion: "grabacion", canciones: "canciones", recepcion: "critica", contexto: "contexto", influencias: "contexto", portada: "portada", otros: "contexto" };
  const factItems: FactItem[] = [];
  const pushFact = (x: FactItem) => { if (!x.text || obvious(x.text) || (x.topic === "critica" && !revealed)) return; const j = factItems.findIndex((y) => similar(y.text, x.text)); if (j < 0) factItems.push(x); else if (x.text.length > factItems[j].text.length * 1.3) factItems[j] = x; };
  // Primero la investigación nueva (trae detalle y varias fuentes por dato), después lo de Wikipedia/Genius.
  for (const x of findings) pushFact({ text: x.fact, topic: KIND[x.kind] ?? topicOf(x.fact), url: x.sourceUrl, source: x.sourceTitle, detail: x.detail, more: x.more });
  for (const x of extras?.facts ?? []) pushFact({ text: x.text, topic: topicOf(x.text), url: x.sourceUrl, source: x.sourceTitle });
  // Foto chica en el dato solo si de verdad corresponde: la portada para los de portada, o una foto cuyo pie comparte nombres con el dato.
  const pics = [...(extras?.gallery ?? []).map((g) => ({ url: g.url, cap: g.caption })), ...(story?.fotos ?? []).map((p) => ({ url: p.url, cap: p.caption }))];
  const used = new Set<string>();
  for (const x of factItems) {
    if (x.topic === "portada" && a.cover_url) { x.photo = a.cover_url; continue; }
    const W = new Set(nrm(x.text).filter((w) => w.length > 4));
    let best: { url: string; k: number } | null = null;
    for (const p of pics) { if (used.has(p.url)) continue; const k = nrm(p.cap).filter((w) => W.has(w)).length; if (k >= 2 && (!best || k > best.k)) best = { url: p.url, k }; }
    if (best) { x.photo = best.url; used.add(best.url); }
  }
  if (factItems.length) sec.push(["curiosidades", "Datos curiosos"]);
  if (extras?.gallery?.length) sec.push(["fotos", "Fotos"]);
  if (story?.comoSeCreo) sec.push(["grabacion", "Cómo se grabó"]);
  if (story?.banda || story?.miembros?.length || story?.creditos?.length) sec.push(["banda", "La banda"]);
  if (extras?.credits.length || extras?.perTrack.length) sec.push(["toca", "Quién toca qué"]);
  if (extras?.songs.length) sec.push(["historias", "Cada canción"]);
  if (story?.lineaTiempo?.length || story?.contexto) sec.push(["tiempo", "Su momento"]);
  sec.push(["datos", "Datos"]);
  if (quotes.length) sec.push(["citas", "Lo que dijeron"]);
  if (names.length || story?.influencia) sec.push(["conexiones", "Influencias"]);
  if (videos.length) sec.push(["videos", "Videos"]);
  if (revealed && (critics?.reviews.length || story?.recepcion || findings.some((f) => f.kind === "recepcion"))) sec.push(["critica", "La crítica"]);
  if (extras?.artist) sec.push(["artista", "El artista"]);
  if (extras?.next.length) sec.push(["despues", "Escuchar después"]);
  sec.push(["fuentes", "Fuentes"]);
  const wd = story?.datos;
  // ---------- Glosario: tocar una palabra subrayada abre una hoja con lo que sabemos (como Wikipedia) ----------
  const wikiMore = (name: string, k: string) => `/g/${slug}/wiki?q=${encodeURIComponent(name)}&k=${k}&a=${a.id}${fromCycle ? `&from=${fromCycle}` : ""}`;
  const KL: Record<string, string> = { persona: "Persona", banda: "Artista", sello: "Sello", estudio: "Estudio", lugar: "Lugar", genero: "Género", disco: "Disco", otro: "Tema" };
  const entries: WikiEntry[] = [];
  const eIdx = new Map<string, string>();
  const addE = (k: string, title: string, e: Partial<WikiEntry> = {}, idHint?: string): string => {
    const key = title.toLowerCase().trim();
    const prev = eIdx.get(key);
    if (prev) {
      const p = entries.find((x) => x.id === prev)!;
      if (!p.about && e.about) p.about = e.about; if (!p.photo && e.photo) p.photo = e.photo;
      if (!p.meta && e.meta) p.meta = e.meta; if (!p.src && e.src) p.src = e.src; if (!p.refs?.length && e.refs?.length) p.refs = e.refs;
      return prev;
    }
    const id = idHint ?? `e${entries.length}`;
    entries.push({ id, title, kind: KL[k] ?? "Tema", about: e.about ?? null, meta: e.meta ?? null, photo: e.photo ?? null, refs: e.refs ?? [], src: e.src ?? null, listen: ["banda", "persona", "genero", "disco"].includes(k) ? ytmSearch(title) : null, more: wikiMore(title, k) });
    eIdx.set(key, id);
    return id;
  };
  const ra = research?.artist;
  const artistId = addE("banda", a.artist, {
    about: ra?.about ?? extras?.artist?.antes ?? story?.banda ?? null, meta: ra?.origin || null, photo: extras?.artist?.photo ?? null,
    refs: (ra?.members ?? []).map((m) => m.name).slice(0, 8), src: ra?.sourceUrl ? { url: ra.sourceUrl, title: ra.sourceTitle ?? "" } : extras?.artist?.wikiUrl ? { url: extras.artist.wikiUrl, title: "Wikipedia" } : null,
  }, "artist");
  for (const m of ra?.members ?? []) addE("persona", m.name, { meta: m.role || null });
  const gnorm = (x: string) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z]/g, "");
  const rgenres = research?.genres ?? [];
  const genreIds: string[] = [];
  for (const g of [...new Set([...(a.genres ?? []) as string[], ...rgenres.map((x) => x.name)])].slice(0, 8)) {
    const m = rgenres.find((x) => gnorm(x.name) === gnorm(g) || gnorm(x.name).includes(gnorm(g)) || gnorm(g).includes(gnorm(x.name)));
    const sg = story?.genero && gnorm(story.genero.nombre) === gnorm(g) ? story.genero.explicacion : null;
    genreIds.push(addE("genero", g, { about: m?.about ?? sg, meta: m?.origin || null, refs: m?.refs ?? [] }));
  }
  for (const gl of research?.glossary ?? []) addE(gl.kind, gl.term, { about: gl.about, src: gl.sourceUrl ? { url: gl.sourceUrl, title: gl.sourceTitle ?? "" } : null });
  const CK: Record<string, string> = { influencia_recibida: "Lo influyó", influencia_ejercida: "Influido por este disco o artista", produccion: "Producción", colaboracion: "Colaboración", afinidad: "Suena parecido" };
  for (const c of conns) addE("banda", c.artist, { about: c.detail, meta: CK[c.kind] ?? null, photo: photoOf(c.artist), src: { url: c.sourceUrl, title: c.sourceTitle } });
  for (const nm of names) addE("banda", nm, { photo: photoOf(nm), meta: mFrom.includes(nm) ? "Lo influyó" : mTo.includes(nm) ? "Recibió su influencia" : mLike.includes(nm) ? "Suena parecido" : "Trabajaron juntos" });
  for (const c of extras?.credits ?? []) for (const nm of c.names) addE("persona", nm, { meta: `${c.role} en este disco` });
  for (const m of story?.miembros ?? []) addE("persona", m.nombre, { meta: m.rol || null });
  for (const x of wd?.sello ?? []) addE("sello", x, {});
  for (const x of wd?.grabado ?? []) addE("estudio", x, {});
  for (const x of wd?.productores ?? []) addE("persona", x, { meta: "Producción" });
  const node = (nm: string): MapNode => ({ name: nm, photo: photoOf(nm), wiki: eIdx.get(nm.toLowerCase()) ?? addE("banda", nm) });
  const mapData: MapData = { center: { name: a.artist, photo: extras?.artist?.photo ?? null, wiki: artistId }, from: mFrom.map(node), to: mTo.map(node), like: mLike.map(node), with: mWith.map(node) };
  const W = (title: string) => { const id = eIdx.get(title.toLowerCase().trim()); return id ? `#w:${id}` : null; };
  // Palabras enlazadas (como Wikipedia): primero el glosario (abre la hoja), después canciones, discos y secciones.
  const T: LinkTerm[] = entries.filter((e) => e.id !== "artist" || !selfTitled).map((e) => ({ term: e.title, href: `#w:${e.id}` }));
  (extras?.songs ?? []).forEach((x, i) => T.push({ term: x.title, href: `#song-${i}` }));
  for (const t of tracks) if (!T.some((x) => x.term === t.title)) T.push({ term: t.title, href: `/g/${slug}/songs/${a.id}${fromCycle ? `?from=${fromCycle}` : ""}` });
  for (const c of extras?.credits ?? []) for (const nm of c.names) T.push({ term: nm, href: "#toca" });
  for (const m of story?.miembros ?? []) T.push({ term: m.nombre, href: "#banda" });
  for (const x of story?.influidoPor ?? []) T.push({ term: x, href: "#influencias" });
  for (const x of story?.influyoA ?? []) T.push({ term: x, href: "#legado" });
  for (const d of extras?.artist?.disco ?? []) if (!d.isThis) T.push({ term: d.title, href: "#artista" });
  if (!selfTitled) T.push({ term: a.artist, href: "#artista" });
  const terms = prepTerms(T.filter((t) => t.term.toLowerCase() !== a.title.toLowerCase()));
  const L = ({ t, self }: { t: string; self?: string }) => <Linked text={t} terms={terms} self={self} />;
  const dataRows = [
    ["Salió", wd?.publicado ? fmtDate(wd.publicado) : year],
    ["Sello", wd?.sello?.length ? wd.sello.join(", ") : a.label],
    ["País", country],
    ["Producción", wd?.productores?.join(", ")],
    ["Se grabó en", wd?.grabado?.join(", ")],
    ["Temas", tracks.length ? String(tracks.length) : null],
    ["Duración", minutes > 1 ? `${Math.round(minutes)} min` : null],
    ["Géneros", (wd?.generos?.length ? wd.generos : a.genres ?? []).join(", ")],
  ].filter((r) => r[1]) as [string, string][];
  return (
    <div className="rx-scope" style={schemeVars(a.palette, pk?.avatar_color ?? "#3A5BFF")}>
      <Recolor palette={a.palette} fallback={pk?.avatar_color ?? "#3A5BFF"} />
    <main className="rx-main push rx-form">
      <article className="ficha">
        <div className="topbar">
          {fromCycle ? <Link className="back press" href={`/g/${slug}/archive/${fromCycle}`}><Ic.back />Archivo</Link> : <Link className="back press" href={`/g/${slug}`}><Ic.back />Semana</Link>}
          <span className="rpill">{revealed ? "revelado" : "en escucha"}</span>
        </div>
        {(q.e || q.m) && <div className={`rflash ${q.e ? "err" : ""}`} role={q.e ? "alert" : "status"}>{q.e ?? q.m}</div>}
        <header className="alb-head">
          <div className="cvw"><RxCover url={a.cover_url} title={a.title} priority /></div>
          <div>
            <h1 className="disp">{a.title}</h1>
            <p className="art">{selfTitled ? "Disco homónimo" : a.artist}</p>
            <p className="mt">{[year, pk ? (cyc?.picker_id === user.id ? "lo trajiste tú" : `la eligió ${pk.display_name}`) : null].filter(Boolean).join(" · ")}</p>
          </div>
        </header>
        {genreIds.length > 0 && <div className="gchips">{genreIds.slice(0, 5).map((id) => { const e = entries.find((x) => x.id === id)!; return <a key={id} href={`#w:${id}`} className="gchip press">{e.title}{e.about ? <Ic.chev /> : null}</a>; })}</div>}
        {revealed && cyc && (
          <nav className="seg2" aria-label="Vista del disco">
            <Link href={`/g/${slug}/archive/${cyc.id}`}>El club</Link>
            <Link href={`/g/${slug}/songs/${a.id}?from=${cyc.id}`}>Canciones</Link>
            <Link href={`/g/${slug}/album/${a.id}?from=${cyc.id}`} aria-current="page">Ficha técnica</Link>
          </nav>
        )}
        {!revealed && <div className="duo" style={{ marginTop: 14 }}><Listen title={a.title} artist={a.artist} ytm={a.ytm_url ?? null} /><Link className="glass press" href={`/g/${slug}/songs/${a.id}`}><Ic.list /><span><b>Canciones</b><small>{tracksLine(tracks.length, minutes) || "lista"}</small></span></Link></div>}

        <nav className="toc" aria-label="Secciones de la ficha">{sec.map(([k, t]) => <a key={k} href={`#${k}`}>{t}</a>)}</nav>

        {!story && (
          <section className="sec">
            {ai && ficha ? (storyFail ? <p className="muted">{storyFail}</p> : <div className="cons glass"><Rajao face="pensando" label={labelColor(a.palette, pk?.avatar_color ?? "#3A5BFF")} /><div><small>El Rajao está investigando</small><p>Armando la ficha…</p></div><AutoRefresh /></div>)
              : <p className="muted">{ficha ? "Ficha en camino." : "Aparece cuando el disco entra a la semana."}</p>}
          </section>
        )}

        {story && (story.resumen || story.queEs) && (
          <section id="resumen" className="sec">
            <h2 className="disp">Resumen</h2>
            {story.titular && story.titular !== a.title && <p className="f-kicker">{story.titular}</p>}
            {story.resumen && <p className="f-lead"><L t={story.resumen} /></p>}
            {story.queEs && story.queEs !== story.resumen && <p><L t={story.queEs} /></p>}
            {heroPhoto && <MagPhoto p={heroPhoto} />}
            {story.dato && <blockquote className="f-pull">{story.dato}</blockquote>}
          </section>
        )}
        {factItems.length > 0 && (
          <section id="curiosidades" className="sec">
            <h2 className="disp">Datos curiosos</h2>
            <Facts items={factItems} />
            {revealed && research?.disputes?.length ? research.disputes.map((d, i) => <details className="fx-disp glass" key={i}><summary>{d.topic}: dos versiones</summary><p>{d.first.claim} <a className="srcl" href={d.first.sourceUrl} target="_blank" rel="noopener noreferrer"><Brand url={d.first.sourceUrl} size={14} />{d.first.sourceTitle}</a></p><p>{d.second.claim} <a className="srcl" href={d.second.sourceUrl} target="_blank" rel="noopener noreferrer"><Brand url={d.second.sourceUrl} size={14} />{d.second.sourceTitle}</a></p><p className="sub">{d.explanation}</p></details>) : null}
          </section>
        )}
        {extras?.gallery && extras.gallery.length > 0 && (
          <section id="fotos" className="sec">
            <h2 className="disp">Fotos</h2>
            <div className="f-gal">{extras.gallery.map((g, i) => (
              <figure key={i} className="f-ph">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={g.url} alt={g.caption} loading="lazy" referrerPolicy="no-referrer" />
                <figcaption>{g.caption}<small>{g.credit}</small></figcaption>
              </figure>))}</div>
          </section>
        )}
        {story?.comoSeCreo && (
          <section id="grabacion" className="sec">
            <h2 className="disp">Cómo se grabó</h2>
            <p><L t={story.comoSeCreo} /></p>
            {inlinePhotos[0] && <MagPhoto p={inlinePhotos[0]} />}
          </section>
        )}
        {story && (story.banda || story.miembros?.length || story.creditos.length > 0) && (
          <section id="banda" className="sec">
            <h2 className="disp">La banda</h2>
            {story.banda && <p><L t={story.banda} self="#banda" /></p>}
            {(story.miembros?.length ?? 0) > 0 && <dl className="f-grid">{story.miembros!.map((m, i) => <div key={i}><dt>{m.rol || "Integrante"}</dt><dd>{m.nombre}</dd></div>)}</dl>}
            {story.creditos.length > 0 && <><h3 className="h3">Quién hizo qué</h3><dl className="f-grid">{story.creditos.map((c, i) => <div key={i}><dt>{c.role}</dt><dd>{c.name}</dd></div>)}</dl></>}
          </section>
        )}
        {extras && (extras.credits.length > 0 || extras.perTrack.length > 0) && (
          <section id="toca" className="sec">
            <h2 className="disp">Quién toca qué</h2>
            {extras.credits.length > 0 && <dl className="f-grid">{extras.credits.map((c) => <div key={c.role}><dt>{c.role}</dt><dd>{c.names.join(", ")}</dd></div>)}</dl>}
            {extras.perTrack.length > 0 && <>
              <h3 className="h3">Canción por canción</h3>
              <div className="f-tracks">{extras.perTrack.map((t, i) => (
                <details key={i} className="f-trk"><summary><span className="num">{i + 1}</span><b>{t.title}</b><Ic.down /></summary>
                  <dl className="f-grid">{t.credits.map((c) => <div key={c.role}><dt>{c.role}</dt><dd>{c.names.join(", ")}</dd></div>)}</dl>
                </details>))}</div>
            </>}
            {extras.discogsUrl && <p className="src"><a className="srcl" href={extras.discogsUrl} target="_blank" rel="noopener noreferrer"><Brand k="discogs" size={14} />Discogs</a></p>}
          </section>
        )}
        {extras && extras.songs.length > 0 && (
          <section id="historias" className="sec">
            <h2 className="disp">Cada canción</h2>
            <ol className="f-songs">{extras.songs.map((x, i) => <li key={x.title} id={`song-${i}`}><b>{x.title}</b><p><L t={x.text} self={`#song-${i}`} /></p>{x.url && <a className="src srcl" href={x.url} target="_blank" rel="noopener noreferrer"><Brand url={x.url} size={14} />Genius</a>}</li>)}</ol>
          </section>
        )}
        {story && (story.lineaTiempo.length > 0 || story.contexto) && (
          <section id="tiempo" className="sec">
            <h2 className="disp">Su momento</h2>
            {story.contexto && <p><L t={story.contexto} /></p>}
            {story.lineaTiempo.length > 0 && <ol className="f-time">{story.lineaTiempo.map((x, i) => <li key={i}><b className="disp">{x.year}</b><span>{x.text}</span></li>)}</ol>}
            {inlinePhotos[1] && <MagPhoto p={inlinePhotos[1]} />}
          </section>
        )}
        <section id="datos" className="sec">
          <h2 className="disp">Datos</h2>
          <dl className="f-grid">{dataRows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          {(wd?.premios?.length ?? 0) > 0 && <><h3 className="h3">Premios</h3><ul className="f-list">{wd!.premios.map((x) => <li key={x}>{x}</li>)}</ul></>}
          {story?.genero && <><h3 className="h3">El género: {story.genero.nombre}</h3><p>{story.genero.explicacion}</p></>}
        </section>
        {quotes.length > 0 && (
          <section id="citas" className="sec">
            <h2 className="disp">Lo que dijeron</h2>
            {quotes.map((c, i) => <figure key={i} className="f-quote"><blockquote>“{c.text}”</blockquote><figcaption>{c.who} · <a className="srcl" href={c.sourceUrl} target="_blank" rel="noopener noreferrer"><Brand url={c.sourceUrl} size={14} label={c.sourceTitle} />{c.sourceTitle}</a></figcaption></figure>)}
          </section>
        )}
        {(names.length > 0 || story?.influencia) && (
          <section id="conexiones" className="sec">
            <h2 className="disp">Influencias</h2>
            {story?.influencia && <p><L t={story.influencia} /></p>}
            {names.length > 0 && <InfluenceMap data={mapData} />}
          </section>
        )}
        {videos.length > 0 && (
          <section id="videos" className="sec">
            <h2 className="disp">Videos</h2>
            <div className="f-videos">{videos.map((v) => { const id = ytId(v.url); return (
              <a key={v.url} className="f-video press" href={v.url} target="_blank" rel="noopener noreferrer">
                <span className="f-thumb">{id ? <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" referrerPolicy="no-referrer" /> : null}<i><Ic.play /></i></span>
                <span><small>{VKIND[v.kind] ?? "Video"}</small><b>{v.title}</b></span>
              </a>); })}</div>
          </section>
        )}
        {revealed && (critics?.reviews.length || story?.recepcion || findings.some((f) => f.kind === "recepcion")) && (
          <section id="critica" className="sec">
            <h2 className="disp">La crítica</h2>
            {critics?.consensus ? <p className="f-lead">{critics.consensus}</p> : story?.recepcion ? <p>{story.recepcion}</p> : null}
            {critics && critics.reviews.length > 0 && (
              <div className="f-crit">{critics.reviews.map((r) => (
                <a key={r.url} className="f-cr glass press" href={r.url} target="_blank" rel="noopener noreferrer">
                  <span className="f-cr-h"><Brand url={r.url} size={28} label={r.outlet} /><b>{r.outlet}</b>{r.score && <span className="disp num">{r.score}</span>}</span>
                  <p>{r.summary}</p>
                </a>))}</div>
            )}
          </section>
        )}
        {revealed && clubConnections.length > 0 && (
          <section className="sec">
            <h2 className="disp">Ya pasaron por el club</h2>
            <div className="mag-people">{clubConnections.map((o) => <Link key={o.id} href={`/g/${slug}/album/${o.id}`} className="mag-artist"><span style={{ width: 44, height: 44, flexShrink: 0, overflow: "hidden", borderRadius: 8 }}><Cover url={o.cover_url} title={o.title} /></span><span>{o.title}<small style={{ display: "block", opacity: .75 }}>{o.artist}</small></span></Link>)}</div>
          </section>
        )}
        {extras?.artist && (
          <section id="artista" className="sec">
            <h2 className="disp">El artista</h2>
            <a className="f-art press" href="#w:artist">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {extras.artist.photo && <img src={extras.artist.photo} alt={extras.artist.name} loading="lazy" referrerPolicy="no-referrer" />}
              <span><b className="disp">{extras.artist.name}</b>{ra?.origin && <small>{ra.origin}</small>}</span>
            </a>
            {ra?.about && <p><L t={ra.about} self="#w:artist" /></p>}
            {(ra?.members?.length ?? 0) > 0 && <dl className="f-grid">{ra!.members.map((m) => <div key={m.name}><dt>{m.role || "Integrante"}</dt><dd>{W(m.name) ? <a className="wl" href={W(m.name)!}>{m.name}</a> : m.name}</dd></div>)}</dl>}
            {extras.artist.antes && <><h3 className="h3">Antes de este disco</h3><p><L t={extras.artist.antes} self="#artista" /></p></>}
            {extras.artist.despues && <><h3 className="h3">Después</h3><p><L t={extras.artist.despues} self="#artista" /></p></>}
            {extras.artist.disco.length > 1 && <>
              <h3 className="h3">Discografía</h3>
              <div className="f-next">{extras.artist.disco.map((d) => (
                <a key={d.url} className={`f-nx press ${d.isThis ? "this" : ""}`} href={ytmSearch(d.title, extras.artist!.name)} target="_blank" rel="noopener noreferrer">
                  <span className="f-nx-cv">{d.cover ? <img src={d.cover} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <i>{d.title.charAt(0)}</i>}</span>
                  <small>{d.isThis ? "Este disco" : d.year ?? ""}</small><b>{d.title}</b>
                </a>))}</div>
            </>}
            {extras.artist.wikiUrl && <p className="src"><a className="srcl" href={extras.artist.wikiUrl} target="_blank" rel="noopener noreferrer"><Brand k="wikipedia" size={14} />Wikipedia</a></p>}
          </section>
        )}
        {extras && extras.next.length > 0 && (
          <section id="despues" className="sec">
            <h2 className="disp">Escuchar después</h2>
            <div className="f-next">{extras.next.map((x) => (
              <a key={x.url} className="f-nx press" href={ytmSearch(x.title, x.artist)} target="_blank" rel="noopener noreferrer">
                <span className="f-nx-cv">{x.image ? <img src={x.image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <i>{x.title.charAt(0)}</i>}</span>
                <small>{x.why === "artista" ? `Más de ${x.artist}` : "Si te gustó esto"}</small>
                <b>{x.title}</b><span>{x.artist}</span>
              </a>))}</div>
            
          </section>
        )}
        <section id="fuentes" className="sec">
          <h2 className="disp">Fuentes</h2>
          {story?.fuentes?.length ? <ul className="f-src">{story.fuentes.slice(0, 18).map((f, i) => <li key={f.url + i}><a className="srcl" href={f.url} target="_blank" rel="noopener noreferrer"><Brand url={f.url} size={16} label={f.title} />{f.title}</a></li>)}</ul> : <p className="muted">Todavía no hay fuentes.</p>}
          {story && <form action={albumStoryResetAction.bind(null, slug, a.id)} style={{ marginTop: 10 }}><PendingButton pendingText="Rehaciendo" className="lnk">Rehacer la ficha</PendingButton></form>}
        </section>

        {(canEdit || ctx.role === "owner") && (
          <details className="glass" style={{ padding: "14px 16px", marginTop: 26 }}>
            <summary style={{ fontWeight: 800, cursor: "pointer" }}>Herramientas del disco</summary>
            {canEdit && (
              <div style={{ display: "grid", gap: 16, marginTop: 12 }}>
                {a.ytm_url && <a className="lnk" href={a.ytm_url} target="_blank" rel="noopener noreferrer">Abrir en YouTube Music ↗</a>}
                {qr && <details><summary className="lnk" style={{ cursor: "pointer" }}>Abrir en otro celular (QR)</summary><div style={{ background: "#fff", padding: 8, borderRadius: 12, width: "fit-content", marginTop: 10 }} role="img" aria-label="Código QR del enlace de YouTube Music" dangerouslySetInnerHTML={{ __html: qr }} /></details>}
                <form action={updateAlbumCoverAction.bind(null, slug, a.id)} style={{ display: "grid", gap: 8 }}>
                  <input type="hidden" name="back" value={`/g/${slug}/album/${a.id}`} />
                  <label htmlFor="cov-url">Portada (enlace directo a la imagen)</label>
                  <input id="cov-url" name="coverUrl" type="url" placeholder="https://ejemplo.com/portada.jpg" defaultValue={a.cover_url ?? ""} required />
                  <button className="btn2 press" type="submit">Guardar portada</button>
                </form>
                <CoverAlternatives slug={slug} albumId={a.id} />
                <UploadAlbumCover slug={slug} albumId={a.id} />
                <form action={updateAlbumLinkAction.bind(null, slug, a.id)} style={{ display: "grid", gap: 8 }}>
                  <label htmlFor="ytmUrl">Enlace de YouTube Music</label><input id="ytmUrl" name="ytmUrl" type="url" defaultValue={a.ytm_url ?? ""} />
                  <label style={{ display: "flex", gap: 8, alignItems: "center", color: "var(--ink)" }}><input id="ytmConfirmed" name="ytmConfirmed" type="checkbox" style={{ width: 22, height: 22 }} />Confirmo que abre el álbum correcto</label>
                  {[0, 1].map((i) => <div key={i} style={{ display: "flex", gap: 8 }}><input aria-label={`Nombre del enlace ${i + 1}`} name={`altLabel${i + 1}`} type="text" placeholder="Nombre" defaultValue={a.alt_links?.[i]?.label ?? ""} style={{ width: "34%" }} /><input aria-label={`Enlace ${i + 1}`} name={`altUrl${i + 1}`} type="url" placeholder="https://" defaultValue={a.alt_links?.[i]?.url ?? ""} style={{ flex: 1 }} /></div>)}
                  <button className="btn2 press" type="submit">Guardar enlaces</button>
                </form>
              </div>
            )}
            {ctx.role === "owner" && ficha && (
              <div style={{ display: "grid", gap: 8, marginTop: 18 }}>
                <form action={addAlbumSourceAction.bind(null, slug, a.id)} style={{ display: "grid", gap: 8 }}>
                  <label htmlFor="researchLink">Aportar una fuente para que El Rajao investigue</label>
                  <input id="researchLink" name="sourceUrl" type="url" inputMode="url" placeholder="https://sello.com/artista/disco" maxLength={600} required />
                  <PendingButton pendingText="Guardando" className="btn2 press">Agregar fuente</PendingButton>
                </form>
                {sourceLinks.map((url) => <a key={url} className="src" href={url} target="_blank" rel="noopener noreferrer">{url}</a>)}
                {ai && <form action={refreshAlbumResearchAction.bind(null, slug, a.id)}><PendingButton className="lnk" pendingText="Preparando">Buscar nuevas fuentes</PendingButton></form>}
              </div>
            )}
          </details>
        )}
      </article>
      <WikiLayer entries={entries} />
    </main>
    </div>
  );
}

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
function fmtDate(iso: string) { const [y, m, d] = iso.split("-").map(Number); return m && d ? `${d} de ${MONTHS[m - 1]} de ${y}` : String(y); }

function MagPhoto({ p }: { p: StoryPhoto }) {
  return (
    <figure className="mag-photo">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={p.url} alt={p.caption} loading="lazy" referrerPolicy="no-referrer" />
      <figcaption>{captionLine(p.caption, p.credit)}</figcaption>
    </figure>
  );
}

function ArtistChip({ name, photo }: { name: string; photo: string | null }) {
  return (
    <span className="mag-artist">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {photo ? <img src={photo} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className="mag-artist-ph" aria-hidden="true">{name.charAt(0)}</span>}
      <span>{name}</span>
    </span>
  );
}
