import QRCode from "qrcode";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { Cover, Flash, albumVars } from "@/components/ui";
import { updateAlbumLinkAction } from "@/app/actions";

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
  const qr = a.ytm_url ? await QRCode.toString(a.ytm_url, { type: "svg", margin: 1, width: 180 }) : null;
  const tracks: { n: number; title: string; lengthMs?: number | null }[] = a.tracklist ?? [];
  return (
    <main className="main">
      <div className="stack">
        <Link className="link-more" href={`/g/${slug}`}>← Volver al inicio</Link>
        <Flash e={q.e} m={q.m} />
        <section className="stage" style={albumVars(a.palette)}>
          <div className="hero">
            <div className="cover-wrap"><Cover url={a.cover_url} title={a.title} /></div>
            <div className="hero-info">
              <p className="eyebrow">Ficha del álbum</p>
              <h1 className="hero-title">{a.title}</h1>
              <p style={{ fontSize: "1.2rem", fontWeight: 600 }}>{a.artist}</p>
              <dl className="stack-s" style={{ margin: 0 }}>
                {[["Fecha", a.release_date], ["País", a.country], ["Sello", a.label], ["Géneros", a.genres?.join(" · ")], ["Edición", a.edition], ["Origen de los datos", a.source === "musicbrainz" ? "MusicBrainz (revisado a mano)" : "Ingreso manual"]].filter(([, v]) => v).map(([k, v]) => (
                  <div key={k as string} className="row" style={{ alignItems: "baseline" }}><dt className="muted small" style={{ minWidth: 120 }}>{k}</dt><dd style={{ margin: 0 }}>{v}</dd></div>
                ))}
              </dl>
              {a.context && <p>{a.context}</p>}
              <div className="cta">
                {a.ytm_url && <a className="btn" href={a.ytm_url} target="_blank" rel="noopener noreferrer"><img src="/ytm-icon.png" alt="" width={22} height={22} style={{ borderRadius: "50%" }} />Abrir en YouTube Music</a>}
                {(a.alt_links ?? []).map((l: any) => <a key={l.url} className="btn ghost" href={l.url} target="_blank" rel="noopener noreferrer">{l.label}</a>)}
              </div>
              {a.ytm_url && a.ytm_kind !== "album" && <p className="small muted">Atención: este enlace está marcado como «{a.ytm_kind}», no como álbum confirmado.</p>}
            </div>
          </div>
        </section>
        <div className="row" style={{ alignItems: "flex-start", gap: 24 }}>
          {tracks.length > 0 && (
            <section className="card stack-s" style={{ flex: "2 1 320px" }}>
              <h2>Canciones</h2>
              <ol className="tracks">
                {tracks.map((t) => (
                  <li key={t.n} className="num">{t.title}{t.lengthMs ? <span className="muted small"> · {Math.floor(t.lengthMs / 60000)}:{String(Math.floor((t.lengthMs % 60000) / 1000)).padStart(2, "0")}</span> : null}</li>
                ))}
              </ol>
            </section>
          )}
          {qr && (
            <section className="card stack-s" style={{ flex: "1 1 220px" }}>
              <h3>QR del enlace</h3>
              <div style={{ background: "#fff", padding: 8, borderRadius: 12, width: "fit-content" }} role="img" aria-label="Código QR que abre el enlace de YouTube Music" dangerouslySetInnerHTML={{ __html: qr }} />
              <p className="hint">Generado en el servidor, sin servicios externos.</p>
            </section>
          )}
        </div>
        {canEdit && (
          <form action={updateAlbumLinkAction.bind(null, slug, a.id)} className="card stack">
            <h2>Corregir enlaces</h2>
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
        )}
      </div>
    </main>
  );
}
