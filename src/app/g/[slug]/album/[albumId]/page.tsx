import QRCode from "qrcode";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { Cover, Flash } from "@/components/ui";
import { screenVars, screenColor } from "@/lib/albumTheme";
import ScreenTint from "@/components/ScreenTint";
import { personVars } from "@/lib/people";
import { albumStoryAction, updateAlbumLinkAction } from "@/app/actions";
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
        <div style={{ width: "min(100%, 420px)", borderRadius: 28, overflow: "hidden", border: "2px solid var(--fg)", boxShadow: "0 22px 44px rgb(0 0 0 / .32)" }}><Cover url={a.cover_url} title={a.title} /></div>
        <div>
          <h1 className="display-m">{a.title}</h1>
          <p className="artist" style={{ marginTop: 8 }}>{a.artist}</p>
          {pk && <p style={{ fontWeight: 600, marginTop: 6 }}>Lo trajo {pk.display_name}.</p>}
        </div>
        <div className="tags">
          {[a.release_date?.slice(0, 4), countryName(a.country), a.label, tracks.length ? `${tracks.length} temas${minutes > 1 ? `, ${Math.round(minutes)} min` : ""}` : null, ...(a.genres ?? []).slice(0, 3)].filter(Boolean).map((v) => <span key={v as string} className="tag">{v}</span>)}
        </div>
        <div className="row">
          {a.ytm_url && <a className="btn big" href={a.ytm_url} target="_blank" rel="noopener noreferrer" style={{ flex: "1 1 220px" }}><img src="/ytm-icon.png" alt="" width={24} height={24} style={{ borderRadius: "50%" }} />Escuchar en YouTube Music</a>}
          {(a.alt_links ?? []).map((l: any) => <a key={l.url} className="btn ghost big" href={l.url} target="_blank" rel="noopener noreferrer" style={{ flex: "1 1 160px" }}>{l.label}</a>)}
        </div>
        {a.ytm_url && a.ytm_kind !== "album" && <p className="small">Ojo: este enlace está marcado como «{a.ytm_kind}», no como el álbum confirmado.</p>}
        <p className="small">Datos: {a.source === "musicbrainz" ? "MusicBrainz, revisados a mano" : a.source === "deezer" ? "Deezer y MusicBrainz" : "ingresados a mano"}.</p>
        <section id="historia" className="stack" aria-labelledby="h-story">
          <h2 id="h-story" className="section-h">La historia</h2>
          {story ? (
            <div className="story rise">
              {story.queEs && <div><h3>Qué es</h3><p>{story.queEs}</p></div>}
              {story.comoSeCreo && <div><h3>Cómo se hizo</h3><p>{story.comoSeCreo}</p></div>}
              {story.contexto && <div><h3>Su momento</h3><p>{story.contexto}</p></div>}
              {story.influencia && <div><h3>Lo que dejó</h3><p>{story.influencia}</p></div>}
              <p className="small">Escrito por Oído solo con estas fuentes: {story.fuentes.map((f, i) => <span key={f.url}>{i > 0 && ", "}<a href={f.url} target="_blank" rel="noopener noreferrer">{f.title}</a></span>)}.</p>
            </div>
          ) : ai ? (
            <form action={albumStoryAction.bind(null, slug, a.id)} className="stack-s">
              <p>Oído lee lo que se ha publicado sobre el disco y te cuenta qué es, cómo se hizo y qué dejó, con las fuentes a la vista.</p>
              <PendingButton pendingText="Oído está leyendo">Contar la historia del disco</PendingButton>
            </form>
          ) : (
            <p>Cuando Oído esté conectado, aquí aparece la historia del disco con sus fuentes.</p>
          )}
          {a.context && <blockquote className="panel flat" style={{ margin: 0 }}><strong>Por qué lo trajo {pk?.display_name ?? "quien lo eligió"}:</strong> {a.context}</blockquote>}
        </section>

        {tracks.length > 0 && (
          <section className="stack-s" aria-labelledby="h-tracks">
            <h2 id="h-tracks" className="section-h">Temas</h2>
            {dz ? <p className="small">Toca un tema para escuchar 30 s. Muestras de Deezer.</p> : <p className="small">No encontré muestras de este disco.</p>}
            <TrackPlayer tracks={tracks} />
          </section>
        )}

        {story && (story.influidoPor.length > 0 || story.influyoA.length > 0) && (
          <section className="stack" aria-labelledby="h-inf">
            <h2 id="h-inf" className="section-h">De dónde viene y a quién marcó</h2>
            {story.influidoPor.length > 0 && <div className="stack-s"><h3>Lo influyeron</h3><div className="people-row">{story.influidoPor.map((x) => <span key={x} className="person-chip">{x}</span>)}</div></div>}
            {story.influyoA.length > 0 && <div className="stack-s"><h3>Influyó a</h3><div className="people-row">{story.influyoA.map((x) => <span key={x} className="person-chip">{x}</span>)}</div></div>}
            <p className="small">Solo artistas que las fuentes nombran.</p>
          </section>
        )}

        {story?.genero && (
          <section className="stack-s" aria-labelledby="h-gen">
            <h2 id="h-gen" className="section-h">El género: {story.genero.nombre}</h2>
            <p style={{ fontSize: "1.1rem", lineHeight: 1.45 }}>{story.genero.explicacion}</p>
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
