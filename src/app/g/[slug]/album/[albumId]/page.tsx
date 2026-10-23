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
import type { PlayTrack } from "@/components/TrackPlayer";
import Songs from "@/components/rx/Songs";
import PendingButton from "@/components/PendingButton";
import CoverAlternatives from "@/components/CoverAlternatives";
import UploadAlbumCover from "@/components/UploadAlbumCover";
import ConnectionAtlas from "@/components/ConnectionAtlas";
import ResearchShelf from "@/components/ResearchShelf";
import CoverMorph from "@/components/CoverMorph";
import { countryName } from "@/lib/countries";
import { aiEnabled } from "@/lib/ai/budget";
import { getResearch, getSourceLinks, researchAlbum } from "@/lib/ai/research";
import { getStory, captionLine, STORY_VERSION, aiInBackground, aiFailure, albumStory } from "@/lib/ai/oido";
import AutoRefresh from "@/components/AutoRefresh";
import { normKey } from "@/lib/domain/cycles";
import { after } from "next/server";
import { findAlbum, getAlbum } from "@/lib/music/deezer";

export const metadata = { title: "Ficha del álbum" };
export const maxDuration = 90;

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
  const stored: { n: number; title: string; lengthMs?: number | null }[] = a.tracklist ?? [];
  // Muestras de 30 s: del álbum de Deezer guardado o, si se eligió a mano, buscando el mismo disco.
  let dz = null;
  try { dz = a.deezer_id ? await getAlbum(a.deezer_id) : a.is_fixture ? null : await findAlbum(a.title, a.artist); } catch { dz = null; }
  // Si lo encontramos buscando, se guarda para la próxima (y la lista de temas si faltaba). Nunca pisa datos existentes.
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
  const names = ficha && story ? [...(story.influidoPor ?? []), ...(story.influyoA ?? [])].slice(0, 12) : [];
  const photos = await Promise.all(names.map((nm) => artistPhoto(nm).catch(() => null)));
  const photoOf = (nm: string) => photos[names.indexOf(nm)]?.url ?? null;
  const minutes = tracks.reduce((acc, t) => acc + (t.lengthMs ?? 0), 0) / 60000;
  const selfTitled = normKey(a.title) === normKey(a.artist);
  const year = a.release_date?.slice(0, 4) ?? null;
  const country = countryName(a.country);
  const oldStory = !!story && story.v !== STORY_VERSION;
  if (ai && ficha && !a.is_fixture) {
    if (!research) after(() => aiInBackground(db, ctx.groupId, `webresearch:${a.id}`, () => researchAlbum(db, user.id, a.id)));
    else if (!story || oldStory) after(() => aiInBackground(db, ctx.groupId, `story:${a.id}`, () => albumStory(db, user.id, a.id, { force: oldStory })));
  }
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
  const sec: [string, string][] = [["canciones", "Canciones"]];
  if (story?.resumen || story?.queEs) sec.push(["resumen", "Resumen"]);
  if (story?.comoSeCreo) sec.push(["grabacion", "Cómo se grabó"]);
  if (story?.banda || story?.miembros?.length || story?.creditos?.length) sec.push(["banda", "La banda"]);
  if (story?.lineaTiempo?.length || story?.contexto) sec.push(["tiempo", "Su momento"]);
  sec.push(["datos", "Datos"]);
  if (quotes.length) sec.push(["citas", "Lo que dijeron"]);
  if (story?.influidoPor?.length || research?.connections?.length) sec.push(["influencias", "De dónde viene"]);
  if (story?.influencia || story?.influyoA?.length) sec.push(["legado", "Lo que dejó"]);
  if (videos.length) sec.push(["videos", "Videos"]);
  if (revealed && (story?.recepcion || findings.some((f) => f.kind === "recepcion"))) sec.push(["critica", "La crítica"]);
  sec.push(["fuentes", "Fuentes"]);
  const wd = story?.datos;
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
          {fromCycle ? <Link className="back press" href={`/g/${slug}/archive/${fromCycle}`}><Ic.back />El club</Link> : <Link className="back press" href={`/g/${slug}`}><Ic.back />Semana</Link>}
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
        {(a.genres ?? []).length > 0 && <div className="gchips">{(a.genres as string[]).slice(0, 4).map((g) => <span key={g} className="gchip">{g}</span>)}</div>}
        {revealed && cyc && (
          <nav className="seg2" aria-label="Vista del disco">
            <Link href={`/g/${slug}/archive/${cyc.id}`}>El club</Link>
            <Link href={`/g/${slug}/album/${a.id}${fromCycle ? `?from=${fromCycle}` : ""}`} aria-current="page">Ficha técnica</Link>
          </nav>
        )}
        <div className="duo" style={{ marginTop: 14 }}><Listen title={a.title} artist={a.artist} ytm={a.ytm_url ?? null} /><a className="glass press" href="#canciones"><Ic.list /><span><b>Canciones</b><small>{tracks.length ? `${tracks.length} temas` : "lista"}</small></span></a></div>

        <nav className="toc" aria-label="Secciones de la ficha">{sec.map(([k, t]) => <a key={k} href={`#${k}`}>{t}</a>)}</nav>

        <section id="canciones" className="sec">
          <h2 className="disp">Canciones</h2>
          {tracks.length > 0 ? <>
            <p className="h3" style={{ marginTop: 0 }}>{tracks.length} temas{minutes > 1 ? ` · ${Math.round(minutes)} min` : ""} · toca un tema para escuchar deslizando</p>
            <Songs tracks={tracks} title={a.title} artist={a.artist} cover={a.cover_url} cycleId={cyc?.status === "listening" ? cyc.id : null} topMax={Math.min(5, Math.max(1, Math.floor(tracks.length / 3)))} />
          </> : <p className="muted">No encontré la lista de temas de este disco. {canEdit ? "Puedes corregir el enlace en Herramientas, al final." : ""}</p>}
        </section>

        {!story && (
          <section className="sec">
            {ai && ficha ? (storyFail ? <p className="muted">{storyFail} El Rajao lo vuelve a intentar solo en un rato.</p> : <div className="cons glass"><Rajao face="pensando" label={labelColor(a.palette, pk?.avatar_color ?? "#3A5BFF")} /><div><small>El Rajao está investigando</small><p>Reúne fuentes del sello, entrevistas y prensa, y arma la ficha completa. Aparece aquí sola.</p></div><AutoRefresh /></div>)
              : <p className="muted">{ficha ? "Cuando El Rajao esté conectado, aquí aparece la ficha completa con fotos y fuentes." : "La ficha se arma cuando el disco entra a la semana."}</p>}
          </section>
        )}

        {story && (story.resumen || story.queEs) && (
          <section id="resumen" className="sec">
            <h2 className="disp">Resumen</h2>
            {story.titular && story.titular !== a.title && <p className="f-kicker">{story.titular}</p>}
            {story.resumen && <p className="f-lead">{story.resumen}</p>}
            {story.queEs && story.queEs !== story.resumen && <p>{story.queEs}</p>}
            {heroPhoto && <MagPhoto p={heroPhoto} />}
            {story.dato && <blockquote className="f-pull">{story.dato}</blockquote>}
          </section>
        )}
        {story?.comoSeCreo && (
          <section id="grabacion" className="sec">
            <h2 className="disp">Cómo se grabó</h2>
            <p>{story.comoSeCreo}</p>
            {inlinePhotos[0] && <MagPhoto p={inlinePhotos[0]} />}
          </section>
        )}
        {story && (story.banda || story.miembros?.length || story.creditos.length > 0) && (
          <section id="banda" className="sec">
            <h2 className="disp">La banda</h2>
            {story.banda && <p>{story.banda}</p>}
            {(story.miembros?.length ?? 0) > 0 && <dl className="f-grid">{story.miembros!.map((m, i) => <div key={i}><dt>{m.rol || "Integrante"}</dt><dd>{m.nombre}</dd></div>)}</dl>}
            {story.creditos.length > 0 && <><h3 className="h3">Quién hizo qué</h3><dl className="f-grid">{story.creditos.map((c, i) => <div key={i}><dt>{c.role}</dt><dd>{c.name}</dd></div>)}</dl></>}
          </section>
        )}
        {story && (story.lineaTiempo.length > 0 || story.contexto) && (
          <section id="tiempo" className="sec">
            <h2 className="disp">Su momento</h2>
            {story.contexto && <p>{story.contexto}</p>}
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
            {quotes.map((c, i) => <figure key={i} className="f-quote"><blockquote>“{c.text}”</blockquote><figcaption>{c.who} · <a href={c.sourceUrl} target="_blank" rel="noopener noreferrer">{c.sourceTitle}</a></figcaption></figure>)}
          </section>
        )}
        {story && (story.influidoPor.length > 0 || (research?.connections?.length ?? 0) > 0) && (
          <section id="influencias" className="sec">
            <h2 className="disp">De dónde viene</h2>
            {story.influidoPor.length > 0 && <div className="mag-people">{story.influidoPor.map((x) => <ArtistChip key={x} name={x} photo={photoOf(x)} />)}</div>}
            <ConnectionAtlas artist={a.artist} album={a.title} connections={research?.connections ?? []} />
          </section>
        )}
        {story && (story.influencia || story.influyoA.length > 0) && (
          <section id="legado" className="sec">
            <h2 className="disp">Lo que dejó</h2>
            {story.influencia && <p>{story.influencia}</p>}
            {story.influyoA.length > 0 && <div className="mag-people">{story.influyoA.map((x) => <ArtistChip key={x} name={x} photo={photoOf(x)} />)}</div>}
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
        {revealed && (story?.recepcion || findings.some((f) => f.kind === "recepcion")) && (
          <section id="critica" className="sec">
            <h2 className="disp">La crítica</h2>
            {story?.recepcion && <p>{story.recepcion}</p>}
          </section>
        )}
        {findings.length > 0 && (
          <section className="sec">
            <h2 className="disp">Más hallazgos</h2>
            <ResearchShelf findings={findings} />
            {revealed && research?.disputes?.length ? research.disputes.map((d, i) => <details className="glass" key={i} style={{ padding: "12px 14px", marginTop: 8 }}><summary style={{ fontWeight: 700 }}>{d.topic}: versiones distintas</summary><p>{d.first.claim} <a href={d.first.sourceUrl} target="_blank" rel="noopener noreferrer">{d.first.sourceTitle} ↗</a></p><p>{d.second.claim} <a href={d.second.sourceUrl} target="_blank" rel="noopener noreferrer">{d.second.sourceTitle} ↗</a></p><p className="muted">{d.explanation}</p></details>) : null}
            {!revealed && <p className="src">La crítica y las opiniones externas aparecen después de la rajada.</p>}
          </section>
        )}
        {revealed && clubConnections.length > 0 && (
          <section className="sec">
            <h2 className="disp">Ya pasaron por el club</h2>
            <div className="mag-people">{clubConnections.map((o) => <Link key={o.id} href={`/g/${slug}/album/${o.id}`} className="mag-artist"><span style={{ width: 44, height: 44, flexShrink: 0, overflow: "hidden", borderRadius: 8 }}><Cover url={o.cover_url} title={o.title} /></span><span>{o.title}<small style={{ display: "block", opacity: .75 }}>{o.artist}</small></span></Link>)}</div>
          </section>
        )}
        <section id="fuentes" className="sec">
          <h2 className="disp">Fuentes</h2>
          {story?.fuentes?.length ? <ul className="f-src">{story.fuentes.slice(0, 18).map((f, i) => <li key={f.url + i}><a href={f.url} target="_blank" rel="noopener noreferrer">{f.title}</a></li>)}</ul> : <p className="muted">Todavía no hay fuentes.</p>}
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
