import QRCode from "qrcode";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { Cover, Flash } from "@/components/ui";
import { screenVars, screenColor } from "@/lib/albumTheme";
import ScreenTint from "@/components/ScreenTint";
import { personVars } from "@/lib/people";
import { albumStoryResetAction, updateAlbumLinkAction, updateAlbumCoverAction } from "@/app/actions";
import { artistPhoto } from "@/lib/music/photos";
import type { StoryPhoto } from "@/lib/ai/oido";
import TrackPlayer, { type PlayTrack } from "@/components/TrackPlayer";
import PendingButton from "@/components/PendingButton";
import FichaTabs from "@/components/FichaTabs";
import CoverMorph from "@/components/CoverMorph";
import { ServiceIcon } from "@/components/StreamingDock";
import { countryName } from "@/lib/countries";
import { aiEnabled } from "@/lib/ai/budget";
import { getStory, captionLine, STORY_VERSION, aiInBackground, aiFailure, albumStory } from "@/lib/ai/oido";
import AutoRefresh from "@/components/AutoRefresh";
import { normKey } from "@/lib/domain/cycles";
import { after } from "next/server";
import { findAlbum, getAlbum } from "@/lib/music/deezer";
import ShareAlbum from "@/components/ShareAlbum";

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
  const cyc = (await db.query<any>(`SELECT id, picker_id, status FROM cycles WHERE album_id=$1`, [albumId]))[0];
  const canEdit = ctx.role === "owner" || cyc?.picker_id === user.id;
  const pk = cyc ? (await db.query<any>(`SELECT display_name, avatar_color FROM users WHERE id=$1`, [cyc.picker_id]))[0] : null;
  const qr = a.ytm_url ? await QRCode.toString(a.ytm_url, { type: "svg", margin: 1, width: 180 }) : null;
  const stored: { n: number; title: string; lengthMs?: number | null }[] = a.tracklist ?? [];
  // Muestras de 30 s: del álbum de Deezer guardado o, si se eligió a mano, buscando el mismo disco.
  let dz = null;
  try { dz = a.deezer_id ? await getAlbum(a.deezer_id) : a.is_fixture ? null : await findAlbum(a.title, a.artist); } catch { dz = null; }
  const tracks: PlayTrack[] = (dz?.tracks?.length ? dz.tracks : stored.map((t) => ({ n: t.n, title: t.title, lengthMs: t.lengthMs ?? null, preview: null }))) as PlayTrack[];
  const story = await getStory(db, a.id);
  const ai = aiEnabled();
  const heroPhoto = story?.fotos?.[0] ?? null;
  const inlinePhotos = story?.fotos?.slice(1) ?? [];
  const names = story ? [...(story.influidoPor ?? []), ...(story.influyoA ?? [])].slice(0, 12) : [];
  const photos = await Promise.all(names.map((nm) => artistPhoto(nm).catch(() => null)));
  const photoOf = (nm: string) => photos[names.indexOf(nm)]?.url ?? null;
  const minutes = tracks.reduce((acc, t) => acc + (t.lengthMs ?? 0), 0) / 60000;
  const selfTitled = normKey(a.title) === normKey(a.artist);
  const year = a.release_date?.slice(0, 4) ?? null;
  const country = countryName(a.country);
  const oldStory = !!story && story.v !== STORY_VERSION;
  if (ai && !a.is_fixture && (!story || oldStory)) after(() => aiInBackground(db, ctx.groupId, `story:${a.id}`, () => albumStory(db, user.id, a.id, { force: oldStory })));
  const storyFail = !story && ai ? await aiFailure(db, `story:${a.id}`) : null;
  const facts = [
    year && { k: "Año", v: year },
    tracks.length > 0 && { k: "Temas", v: String(tracks.length) },
    minutes > 1 && { k: "Minutos", v: String(Math.round(minutes)) },
    country && { k: "País", v: country },
  ].filter(Boolean) as { k: string; v: string }[];
  const kicker = ["La ficha", ...(a.genres ?? []).slice(0, 1)].join(" · ");
  let n = 0;
  const num = () => String(++n).padStart(2, "0");
  const storyWords = story
    ? [story.entradilla, story.queEs, story.comoSeCreo, story.contexto, story.influencia, story.recepcion].filter(Boolean).join(" ").split(/\s+/).filter(Boolean).length
    : 0;
  const readMin = Math.max(1, Math.ceil(storyWords / 160));

  return (
    <div className="ground ground-page grain" style={screenVars(a.palette, pk?.avatar_color ?? "#3A5BFF")}>
      <ScreenTint color={screenColor(a.palette, pk?.avatar_color ?? "#3A5BFF")} />
      <header className="mag-bar">
        <Link className="mag-bar-btn" href={`/g/${slug}`} aria-label="Volver al inicio">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </Link>
        <span className="mag-bar-title">{a.title}</span>
        {a.ytm_url ? (
          <a className="mag-bar-btn solid" href={a.ytm_url} target="_blank" rel="noopener noreferrer" aria-label="Escuchar en YouTube Music">
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>
          </a>
        ) : <span style={{ width: 44 }} />}
      </header>
    <main className="main mag-main">
      <article className="stack" style={{ maxWidth: 760, margin: "0 auto", gap: 14 }}>
        <Flash e={q.e} m={q.m} />
        <header className="lp-head rise">
          <CoverMorph name={`cover-${a.id}`}><span className="lp-cover"><Cover url={a.cover_url} title={a.title} priority /></span></CoverMorph>
          <span className="lp-meta">
            <h1 className="lp-title">{a.title}</h1>
            <span>{selfTitled ? "Disco homónimo" : a.artist}{year ? ` · ${year}` : ""}{a.label ? ` · ${a.label}` : ""}</span>
            {pk && <span className="mag-picker"><i style={{ background: pk.avatar_color }} aria-hidden="true" />{cyc?.picker_id === user.id ? "Lo trajiste tú" : `Lo trajo ${pk.display_name}`}</span>}
            {facts.length > 0 && (
              <dl className="ficha-mini" style={{ marginTop: 8 }} aria-label="Ficha técnica del disco">
                {facts.map((f) => (
                  <div key={f.k}>
                    <dt>{f.k}</dt>
                    <dd>{f.v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </span>
        </header>
        <FichaTabs initial={q.tab === "historia" ? 1 : 0} labels={["Temas", "La historia"]} panes={[
          <div key="t">
<div className="stack" style={{ gap: 18 }}>
        <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
          {a.ytm_url && (
            <a className="btn big streaming-btn" href={a.ytm_url} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 10, flex: "1 1 220px" }}>
              <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>
              Escuchar en YouTube Music
            </a>
          )}
          {(a.alt_links ?? []).map((l: any) => (
            <a key={l.url} className="btn ghost big streaming-btn" href={l.url} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 8, flex: "1 1 160px" }}>
              <ServiceIcon label={l.label || ""} url={l.url} size={20} />
              {l.label || "Escuchar"}
            </a>
          ))}
        </div>
        {cyc?.status === "listening" && (
          <Link
            href={`/g/${slug}/review`}
            className="btn big"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              background: "linear-gradient(135deg, #3A5BFF 0%, #10b981 100%)",
              color: "#fff",
              fontWeight: 800,
              fontSize: "1.02rem",
              borderRadius: 14,
              boxShadow: "0 4px 16px rgba(58, 91, 255, 0.25)",
              textDecoration: "none",
            }}
          >
            <span aria-hidden="true">✍️</span> Calificar y opinar sobre este disco
          </Link>
        )}
        {cyc?.status === "revealed" && (
          <Link
            href={`/g/${slug}/archive/${cyc.id}`}
            className="btn ghost big"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              fontWeight: 700,
              borderRadius: 14,
              textDecoration: "none",
            }}
          >
            <span aria-hidden="true">🏆</span> Ver cómo lo calificó el Club y las notas
          </Link>
        )}

        <ShareAlbum
          slug={slug}
          albumId={a.id}
          albumTitle={a.title}
          albumArtist={a.artist}
        />

        {a.ytm_url && a.ytm_kind !== "album" && <p className="small">Ojo: este enlace está marcado como «{a.ytm_kind}», no como el álbum confirmado.</p>}
        {a.context && <blockquote className="mag-why"><span>Por qué lo trajo {pk?.display_name ?? "quien lo eligió"}</span>{a.context}</blockquote>}

        {tracks.length > 0 ? (
          <section className="stack-s mag-sec" aria-labelledby="h-tracks">
            <div className="lp-side"><span>{tracks.length} temas{minutes > 1 ? ` · ${Math.round(minutes)} min` : ""}</span><span>{dz ? "Toca para 30 s" : "Sin muestras"}</span></div>
            <TrackPlayer tracks={tracks} />
          </section>
        ) : (
          <div
            className="card"
            style={{
              padding: "16px 20px",
              borderRadius: 16,
              background: "rgba(255, 255, 255, 0.04)",
              border: "1px solid rgba(255, 255, 255, 0.1)",
              display: "flex",
              alignItems: "center",
              gap: 12,
            }}
          >
            <span style={{ fontSize: "1.5rem" }} aria-hidden="true">🎵</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ margin: 0, fontWeight: 700, fontSize: "0.95rem" }}>
                Lista de canciones no disponible en la ficha
              </p>
              <p className="small muted" style={{ margin: "2px 0 0" }}>
                Escucha el álbum completo con los enlaces directos de arriba.
              </p>
            </div>
          </div>
        )}

        {story && story.creditos.length > 0 && (
          <p className="lp-credits">{story.creditos.map((c, i) => <span key={i}>{c.role}: <b>{c.name}</b>{i < story.creditos.length - 1 ? ". " : "."}</span>)}</p>
        )}
        {qr && (
          <details className="panel flat">
            <summary style={{ fontWeight: 700 }}>Abrir en otro celular (QR)</summary>
            <div style={{ background: "#fff", padding: 8, borderRadius: 12, width: "fit-content", marginTop: 10 }} role="img" aria-label="Código QR que abre el enlace de YouTube Music" dangerouslySetInnerHTML={{ __html: qr }} />
          </details>
        )}
        {canEdit && (
          <>
            <details className="panel flat" open={!a.cover_url} style={{ marginTop: 8 }}>
              <summary style={{ fontWeight: 700, cursor: "pointer" }}>
                {a.cover_url ? "Cambiar portada del álbum" : "🖼️ Colocar portada manualmente"}
              </summary>
              <form action={updateAlbumCoverAction.bind(null, slug, a.id)} className="stack-s" style={{ marginTop: 10 }}>
                <input type="hidden" name="back" value={`/g/${slug}/album/${a.id}`} />
                <label htmlFor="cov-url" className="small" style={{ fontWeight: 600 }}>Enlace de la imagen (URL directa)</label>
                <div className="row" style={{ gap: 8 }}>
                  <input id="cov-url" name="coverUrl" type="url" placeholder="https://ejemplo.com/portada.jpg" defaultValue={a.cover_url ?? ""} required style={{ flex: 1 }} />
                  <PendingButton className="btn small" pendingText="Guardando...">Guardar portada</PendingButton>
                </div>
                <p className="small muted" style={{ margin: 0 }}>Pega el link directo a una imagen (JPG, PNG o WebP). La paleta de colores de la pantalla se adaptará automáticamente.</p>
              </form>
            </details>
            <details className="panel flat" style={{ marginTop: 8 }}><summary style={{ fontWeight: 700, cursor: "pointer" }}>Corregir enlaces</summary>
            <form action={updateAlbumLinkAction.bind(null, slug, a.id)} className="stack" style={{ marginTop: 10 }}>
              <div><label htmlFor="ytmUrl">Enlace de YouTube Music</label><input id="ytmUrl" name="ytmUrl" type="url" defaultValue={a.ytm_url ?? ""} /></div>
              <div className="row"><input id="ytmConfirmed" name="ytmConfirmed" type="checkbox" style={{ width: 22, height: 22 }} /><label htmlFor="ytmConfirmed" style={{ margin: 0 }}>Confirmo que abre el álbum correcto</label></div>
              {[0, 1].map((i) => (
                <div key={i} className="row" style={{ alignItems: "end" }}>
                  <div style={{ flex: "1 1 120px" }}><label htmlFor={`altLabel${i + 1}`}>Alternativo {i + 1}</label><input id={`altLabel${i + 1}`} name={`altLabel${i + 1}`} type="text" defaultValue={a.alt_links?.[i]?.label ?? ""} /></div>
                  <div style={{ flex: "3 1 240px" }}><label className="sr" htmlFor={`altUrl${i + 1}`}>URL</label><input id={`altUrl${i + 1}`} name={`altUrl${i + 1}`} type="url" defaultValue={a.alt_links?.[i]?.url ?? ""} /></div>
                </div>
              ))}
              <PendingButton className="btn ghost" pendingText="Guardando...">Guardar enlaces</PendingButton>
            </form>
            </details>
          </>
        )}
</div>
          </div>,
          <div key="h">
<div className="stack mag">
        {heroPhoto ? (
          <figure className="mag-hero rise">
            <div className="mag-hero-img">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={heroPhoto.url} alt={heroPhoto.caption} referrerPolicy="no-referrer" />
            </div>
            <figcaption>{captionLine(heroPhoto.caption, heroPhoto.credit)}</figcaption>
          </figure>
        ) : (
          <div className="mag-hero-cover rise">
            <Cover url={a.cover_url} title={a.title} priority />
          </div>
        )}

        <header className="mag-headline rise d1">
          <div className="row" style={{ alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <p className="mag-kicker" style={{ margin: 0 }}>{kicker}</p>
            {story && storyWords > 0 && (
              <span className="small muted" style={{ display: "inline-flex", alignItems: "center", gap: 4, background: "rgba(255,255,255,0.06)", padding: "2px 8px", borderRadius: 12, fontSize: "0.78rem" }}>
                ⏱️ ~{readMin} min de lectura
              </span>
            )}
          </div>
          <h1 className="mag-title" style={{ marginTop: 6 }}>{story?.titular && story.titular !== a.title ? story.titular : a.title}</h1>
          {story?.entradilla && <p className="mag-dek">{story.entradilla}</p>}
        </header>

        {facts.length > 0 && (
          <dl className="mag-facts rise d3">
            {facts.map((f) => <div key={f.k}><dt>{f.k}</dt><dd>{f.v}</dd></div>)}
          </dl>
        )}

        <section id="historia" className="stack mag-body" aria-label="La historia del disco">
          {!story ? (
            ai ? (
              storyFail ? (
                <div className="mag-empty stack-s"><p className="mag-kicker">La historia del disco</p><p className="mag-empty-t">{storyFail}</p><p className="small">Oído lo vuelve a intentar solo en un rato.</p></div>
              ) : (
                <div className="mag-empty stack-s" aria-live="polite">
                  <p className="mag-kicker">La historia del disco</p>
                  <p className="mag-empty-t"><span className="dots3" aria-hidden="true"><i /><i /><i /></span>Oído la está escribiendo con Wikipedia, Wikidata y Discogs.</p>
                  <p className="small">Tarda alrededor de un minuto; aparece aquí sola.</p>
                  <AutoRefresh />
                </div>
              )
            ) : <p className="mag-empty">Cuando Oído esté conectado, aquí aparece la historia del disco con fotos y fuentes.</p>
          ) : (
            <>
              {story.queEs && <div className="mag-sec"><h2 className="mag-h"><span>{num()}</span>Qué es</h2><p className="mag-lead">{story.queEs}</p></div>}
              {story.dato && <blockquote className="mag-pull"><span aria-hidden="true">“</span>{story.dato}</blockquote>}
              {story.comoSeCreo && <div className="mag-sec"><h2 className="mag-h"><span>{num()}</span>Cómo se hizo</h2><p>{story.comoSeCreo}</p></div>}
              {inlinePhotos[0] && <MagPhoto p={inlinePhotos[0]} />}
              {story.lineaTiempo.length > 0 && (
                <div className="mag-sec"><h2 className="mag-h"><span>{num()}</span>En el tiempo</h2>
                  <ol className="mag-time">{story.lineaTiempo.map((x, i) => <li key={i}><span className="mag-year">{x.year}</span><span>{x.text}</span></li>)}</ol>
                </div>
              )}
              {story.contexto && <div className="mag-sec"><h2 className="mag-h"><span>{num()}</span>Su momento</h2><p>{story.contexto}</p></div>}
              {inlinePhotos[1] && <MagPhoto p={inlinePhotos[1]} />}
              {story.influencia && <div className="mag-sec"><h2 className="mag-h"><span>{num()}</span>Lo que dejó</h2><p>{story.influencia}</p></div>}
              {story.recepcion && <div className="mag-sec"><h2 className="mag-h"><span>{num()}</span>Cómo lo recibieron</h2><p>{story.recepcion}</p></div>}
              {story.datos && (story.datos.premios.length > 0 || story.datos.productores.length > 0 || story.datos.grabado.length > 0 || story.datos.publicado) && (
                <div className="mag-sec"><h2 className="mag-h"><span>{num()}</span>En datos</h2>
                  <dl className="mag-credits">
                    {story.datos.publicado && <div><dt>Salió</dt><dd>{fmtDate(story.datos.publicado)}</dd></div>}
                    {story.datos.sello.length > 0 && <div><dt>Sello</dt><dd>{story.datos.sello.join(", ")}</dd></div>}
                    {story.datos.productores.length > 0 && <div><dt>Producción</dt><dd>{story.datos.productores.join(", ")}</dd></div>}
                    {story.datos.grabado.length > 0 && <div><dt>Se grabó en</dt><dd>{story.datos.grabado.join(", ")}</dd></div>}
                    {story.datos.generos.length > 0 && <div><dt>Géneros</dt><dd>{story.datos.generos.join(", ")}</dd></div>}
                  </dl>
                  {story.datos.premios.length > 0 && <><h3 className="mag-h3" style={{ marginTop: 16 }}>Premios</h3><ul className="mag-awards">{story.datos.premios.map((x) => <li key={x}>{x}</li>)}</ul></>}
                  <p className="mag-note">Datos de Wikidata.</p>
                </div>
              )}
              {(story.influidoPor.length > 0 || story.influyoA.length > 0) && (
                <div className="mag-sec"><h2 className="mag-h"><span>{num()}</span>De dónde viene y a quién marcó</h2>
                  {story.influidoPor.length > 0 && <><h3 className="mag-h3">Lo influyeron</h3><div className="mag-people">{story.influidoPor.map((x) => <ArtistChip key={x} name={x} photo={photoOf(x)} />)}</div></>}
                  {story.influyoA.length > 0 && <><h3 className="mag-h3" style={{ marginTop: 16 }}>Influyó a</h3><div className="mag-people">{story.influyoA.map((x) => <ArtistChip key={x} name={x} photo={photoOf(x)} />)}</div></>}
                  <p className="mag-note">Según Wikidata y las fuentes de la ficha.</p>
                </div>
              )}
              {story.genero && <div className="mag-sec mag-genre"><h2 className="mag-h"><span>{num()}</span>El género</h2><p className="mag-genre-name">{story.genero.nombre}</p><p>{story.genero.explicacion}</p></div>}
              {story.creditos.length > 0 && (
                <div className="mag-sec"><h2 className="mag-h"><span>{num()}</span>Quién hizo qué</h2>
                  <dl className="mag-credits">{story.creditos.map((c, i) => <div key={i}><dt>{c.role}</dt><dd>{c.name}</dd></div>)}</dl>
                </div>
              )}
              {inlinePhotos.length > 2 && (
                <div className="mag-sec"><h2 className="mag-h"><span>{num()}</span>Más fotos</h2>
                  <div className="mag-gallery">{inlinePhotos.slice(2).map((p) => <MagPhoto key={p.id} p={p} />)}</div>
                </div>
              )}
              <footer className="mag-sources">
                <p>Escrito por Oído solo con estas fuentes: {story.fuentes.map((f, i) => <span key={f.url + i}>{i > 0 && ", "}<a href={f.url} target="_blank" rel="noopener noreferrer">{f.title}</a></span>)}. Fotos reales, cada una con su crédito.</p>
                <form action={albumStoryResetAction.bind(null, slug, a.id)}><PendingButton pendingText="Rehaciendo" className="btn ghost small">Rehacer la ficha</PendingButton></form>
              </footer>
            </>
          )}
        </section>

</div>
          </div>,
        ]} />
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
