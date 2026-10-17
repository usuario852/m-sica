import QRCode from "qrcode";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { Cover, Flash } from "@/components/ui";
import { personVars } from "@/lib/people";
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
  const pk = cyc ? (await db.query<any>(`SELECT display_name, avatar_color FROM users WHERE id=$1`, [cyc.picker_id]))[0] : null;
  const qr = a.ytm_url ? await QRCode.toString(a.ytm_url, { type: "svg", margin: 1, width: 180 }) : null;
  const tracks: { n: number; title: string; lengthMs?: number | null }[] = a.tracklist ?? [];
  return (
    <div className={`ground-page grain ${pk ? "ground" : ""}`} style={pk ? personVars(pk.avatar_color) : undefined}>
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
          {[a.release_date, a.country, a.label, ...(a.genres ?? []).slice(0, 3), a.edition].filter(Boolean).map((v: string) => <span key={v} className="tag">{v}</span>)}
        </div>
        {a.context && <p style={{ fontSize: "1.05rem" }}>{a.context}</p>}
        <div className="row">
          {a.ytm_url && <a className="btn big" href={a.ytm_url} target="_blank" rel="noopener noreferrer" style={{ flex: "1 1 220px" }}><img src="/ytm-icon.png" alt="" width={24} height={24} style={{ borderRadius: "50%" }} />Escuchar en YouTube Music</a>}
          {(a.alt_links ?? []).map((l: any) => <a key={l.url} className="btn ghost big" href={l.url} target="_blank" rel="noopener noreferrer" style={{ flex: "1 1 160px" }}>{l.label}</a>)}
        </div>
        {a.ytm_url && a.ytm_kind !== "album" && <p className="small">Ojo: este enlace está marcado como «{a.ytm_kind}», no como el álbum confirmado.</p>}
        <p className="small">Datos: {a.source === "musicbrainz" ? "MusicBrainz, revisados a mano" : a.source === "deezer" ? "Deezer y MusicBrainz" : "ingresados a mano"}.</p>
        <div className="row" style={{ alignItems: "flex-start", gap: 24 }}>
          {tracks.length > 0 && (
            <section className="panel flat stack-s" style={{ flex: "2 1 320px" }}>
              <h2>Temas</h2>
              <ol className="tracks">
                {tracks.map((t) => (
                  <li key={t.n} className="num">{t.title}{t.lengthMs ? <span className="muted small"> · {Math.floor(t.lengthMs / 60000)}:{String(Math.floor((t.lengthMs % 60000) / 1000)).padStart(2, "0")}</span> : null}</li>
                ))}
              </ol>
            </section>
          )}
          {qr && (
            <section className="panel flat stack-s" style={{ flex: "1 1 220px" }}>
              <h3>Abrir en otro celular</h3>
              <div style={{ background: "#fff", padding: 8, borderRadius: 12, width: "fit-content" }} role="img" aria-label="Código QR que abre el enlace de YouTube Music" dangerouslySetInnerHTML={{ __html: qr }} />
              
            </section>
          )}
        </div>
        {canEdit && (
          <form action={updateAlbumLinkAction.bind(null, slug, a.id)} className="panel stack">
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
    </div>
  );
}
