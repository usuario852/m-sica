import QRCode from "qrcode";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { Cover, Flash } from "@/components/ui";
import { screenVars, screenColor } from "@/lib/albumTheme";
import ScreenTint from "@/components/ScreenTint";
import { personVars } from "@/lib/people";
import { albumStoryAction, albumStoryResetAction, updateAlbumLinkAction } from "@/app/actions";
import { artistPhoto } from "@/lib/music/photos";
import type { StoryPhoto } from "@/lib/ai/oido";
import TrackPlayer, { type PlayTrack } from "@/components/TrackPlayer";
import PendingButton from "@/components/PendingButton";
import { countryName } from "@/lib/countries";
import { aiEnabled } from "@/lib/ai/budget";
import { getStory } from "@/lib/ai/oido";
import { findAlbum, getAlbum } from "@/lib/music/deezer";

export const metadata = { title: "Ficha del álbum" };

export default async function AlbumPage({ params, searchParams }: { params: Promise<{ slug: string; albumId: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug, albumId } = await params;
  const q = await searchParams;
  const { user, ctx } = await requireGroup(slug);
  if (!/^[0-9a-f-]{36}$/i.test(albumId)) notFound();
  const db = await getDb();
  const a = (await db.query<any>(`SELECT * FROM albums WHERE id=$1 AND group_id=$2`, [albumId, ctx.groupId]))[0];
  if (!a) notFound();
  const cyc = (await db.query<any>(`SELECT picker_id, status FROM cycles WHERE album_id=$1`, [albumId]))[0];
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
  return (
    <div className="ground ground-page grain" style={screenVars(a.palette, pk?.avatar_color ?? "#3A5BFF")}>
      <ScreenTint color={screenColor(a.palette, pk?.avatar_color ?? "#3A5BFF")} />
    <main className="main">
      <div className="stack" style={{ maxWidth: 820, paddingTop: "env(safe-area-inset-top)" }}>
        <Link className="link-more" href={`/g/${slug}`}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ marginRight: 8 }}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>Volver
        </Link>
        <Flash e={q.e} m={q.m} />
        {heroPhoto ? (
          <figure className="mag-hero rise">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={heroPhoto.url} alt={heroPhoto.caption} referrerPolicy="no-referrer" />
            <figcaption className="small">{heroPhoto.caption}. {heroPhoto.credit}</figcaption>
          </figure>
        ) : null}
        <header className="mag-head">
          <Link href={`/g/${slug}/album/${a.id}`} className="mag-cover" aria-label={`Portada de ${a.title}`}><Cover url={a.cover_url} title={a.title} /></Link>
          <div style={{ minWidth: 0 }}>
            <h1 className="mag-title">{story?.titular || a.title}</h1>
            <p className="artist" style={{ marginTop: 6, fontSize: "1.2rem" }}>{a.title}, de {a.artist}</p>
          </div>
        </header>
        {story?.entradilla && <p className="mag-dek">{story.entradilla}</p>}
        <div className="tags">
          {[a.release_date?.slice(0, 4), countryName(a.country), a.label, tracks.length ? `${tracks.length} temas${minutes > 1 ? `, ${Math.round(minutes)} min` : ""}` : null, ...(a.genres ?? []).slice(0, 3), pk ? `Lo trajo ${pk.display_name}` : null].filter(Boolean).map((v) => <span key={v as string} className="tag">{v}</span>)}
        </div>
        <div className="row">
          {a.ytm_url && <a className="btn big" href={a.ytm_url} target="_blank" rel="noopener noreferrer" style={{ flex: "1 1 220px" }}><img src="/ytm-icon.png" alt="" width={24} height={24} style={{ borderRadius: "50%" }} />Escuchar en YouTube Music</a>}
          {(a.alt_links ?? []).map((l: any) => <a key={l.url} className="btn ghost big" href={l.url} target="_blank" rel="noopener noreferrer" style={{ flex: "1 1 160px" }}>{l.label}</a>)}
        </div>
        {a.ytm_url && a.ytm_kind !== "album" && <p className="small">Ojo: este enlace está marcado como «{a.ytm_kind}», no como el álbum confirmado.</p>}
        {a.context && <blockquote className="panel flat" style={{ margin: 0 }}><strong>Por qué lo trajo {pk?.display_name ?? "quien lo eligió"}:</strong> {a.context}</blockquote>}

        <section id="historia" className="stack mag" aria-label="La historia del disco">
          {!story ? (
            ai ? (
              <form action={albumStoryAction.bind(null, slug, a.id)} className="panel stack-s">
                <h2 style={{ fontSize: "1.6rem" }}>La historia del disco</h2>
                <p>Oído lee lo publicado sobre el disco (Wikipedia, Discogs) y arma la ficha con fotos reales y sus fuentes a la vista.</p>
                <PendingButton pendingText="Oído está leyendo y buscando fotos">Armar la ficha</PendingButton>
              </form>
            ) : <p className="panel flat">Cuando Oído esté conectado, aquí aparece la historia del disco con fotos y fuentes.</p>
          ) : (
            <>
              {story.queEs && <div className="mag-sec"><h2>Qué es</h2><p className="mag-lead">{story.queEs}</p></div>}
              {story.dato && <p className="mag-pull">{story.dato}</p>}
              {story.comoSeCreo && <div className="mag-sec"><h2>Cómo se hizo</h2><p>{story.comoSeCreo}</p></div>}
              {inlinePhotos[0] && <MagPhoto p={inlinePhotos[0]} />}
              {story.lineaTiempo.length > 0 && (
                <div className="mag-sec"><h2>En el tiempo</h2>
                  <ol className="mag-time">{story.lineaTiempo.map((x, i) => <li key={i}><span className="mag-year">{x.year}</span><span>{x.text}</span></li>)}</ol>
                </div>
              )}
              {story.contexto && <div className="mag-sec"><h2>Su momento</h2><p>{story.contexto}</p></div>}
              {inlinePhotos[1] && <MagPhoto p={inlinePhotos[1]} />}
              {story.escucha.length > 0 && (
                <div className="mag-sec"><h2>Para entrarle</h2>
                  <p className="small">Tres temas clave y en qué fijarte. Toca para escuchar 30 s.</p>
                  <TrackPlayer tracks={story.escucha.map((e, i) => { const t = tracks.find((x) => x.title === e.track); return { n: t?.n ?? i + 1, title: `${e.track}: ${e.why}`, lengthMs: null, preview: t?.preview ?? null }; })} />
                </div>
              )}
              {story.influencia && <div className="mag-sec"><h2>Lo que dejó</h2><p>{story.influencia}</p></div>}
              {(story.influidoPor.length > 0 || story.influyoA.length > 0) && (
                <div className="mag-sec"><h2>De dónde viene y a quién marcó</h2>
                  {story.influidoPor.length > 0 && <><h3>Lo influyeron</h3><div className="mag-people">{story.influidoPor.map((x) => <ArtistChip key={x} name={x} photo={photoOf(x)} />)}</div></>}
                  {story.influyoA.length > 0 && <><h3 style={{ marginTop: 14 }}>Influyó a</h3><div className="mag-people">{story.influyoA.map((x) => <ArtistChip key={x} name={x} photo={photoOf(x)} />)}</div></>}
                  <p className="small" style={{ marginTop: 8 }}>Solo artistas que las fuentes nombran.</p>
                </div>
              )}
              {story.genero && <div className="mag-sec"><h2>El género: {story.genero.nombre}</h2><p>{story.genero.explicacion}</p></div>}
              {story.creditos.length > 0 && (
                <div className="mag-sec"><h2>Créditos</h2>
                  <dl className="mag-credits">{story.creditos.map((c, i) => <div key={i}><dt>{c.role}</dt><dd>{c.name}</dd></div>)}</dl>
                </div>
              )}
              {inlinePhotos.length > 2 && (
                <div className="mag-gallery" aria-label="Más fotos">{inlinePhotos.slice(2).map((p) => <MagPhoto key={p.id} p={p} />)}</div>
              )}
              <p className="small">Escrito por Oído solo con estas fuentes: {story.fuentes.map((f, i) => <span key={f.url + i}>{i > 0 && ", "}<a href={f.url} target="_blank" rel="noopener noreferrer">{f.title}</a></span>)}. Fotos reales con su crédito.</p>
              <form action={albumStoryResetAction.bind(null, slug, a.id)}><button className="btn ghost small" type="submit">Rehacer la ficha</button></form>
            </>
          )}
        </section>

        {tracks.length > 0 && (
          <section className="stack-s" aria-labelledby="h-tracks">
            <h2 id="h-tracks" className="section-h">Temas</h2>
            {dz ? <p className="small">Toca un tema para escuchar 30 s. Muestras de Deezer.</p> : <p className="small">No encontré muestras de este disco.</p>}
            <TrackPlayer tracks={tracks} />
          </section>
        )}

        {qr && (
          <details className="panel flat">
            <summary style={{ fontWeight: 700 }}>Abrir en otro celular (QR)</summary>
            <div style={{ background: "#fff", padding: 8, borderRadius: 12, width: "fit-content", marginTop: 10 }} role="img" aria-label="Código QR que abre el enlace de YouTube Music" dangerouslySetInnerHTML={{ __html: qr }} />
          </details>
        )}
        {canEdit && (
          <details className="panel flat"><summary style={{ fontWeight: 700 }}>Corregir enlaces</summary>
          <form action={updateAlbumLinkAction.bind(null, slug, a.id)} className="stack" style={{ marginTop: 10 }}>
                        <div><label htmlFor="ytmUrl">Enlace de YouTube Music</label><input id="ytmUrl" name="ytmUrl" type="url" defaultValue={a.ytm_url ?? ""} /></div>
            <div className="row"><input id="ytmConfirmed" name="ytmConfirmed" type="checkbox" style={{ width: 22, height: 22 }} /><label htmlFor="ytmConfirmed" style={{ margin: 0 }}>Confirmo que abre el álbum correcto</label></div>
            {[0, 1].map((i) => (
              <div key={i} className="row" style={{ alignItems: "end" }}>
                <div style={{ flex: "1 1 120px" }}><label htmlFor={`altLabel${i + 1}`}>Alternativo {i + 1}</label><input id={`altLabel${i + 1}`} name={`altLabel${i + 1}`} type="text" defaultValue={a.alt_links?.[i]?.label ?? ""} /></div>
                <div style={{ flex: "3 1 240px" }}><label className="sr" htmlFor={`altUrl${i + 1}`}>URL</label><input id={`altUrl${i + 1}`} name={`altUrl${i + 1}`} type="url" defaultValue={a.alt_links?.[i]?.url ?? ""} /></div>
              </div>
            ))}
            <button className="btn ghost" type="submit">Guardar enlaces</button>
          </form>
          </details>
        )}
      </div>
    </main>
    </div>
  );
}

function MagPhoto({ p }: { p: StoryPhoto }) {
  return (
    <figure className="mag-photo">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={p.url} alt={p.caption} loading="lazy" referrerPolicy="no-referrer" />
      <figcaption className="small">{p.caption}. <span style={{ opacity: 0.8 }}>{p.credit}</span></figcaption>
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
