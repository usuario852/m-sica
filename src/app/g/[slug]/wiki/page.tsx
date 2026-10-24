import Link from "next/link";
import { after } from "next/server";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { asKind, cleanTerm, getWiki, wikiInBackground, wikiKey, type WikiKind } from "@/lib/ai/wiki";
import { aiFailure } from "@/lib/ai/oido";
import { aiEnabled } from "@/lib/ai/budget";
import AutoRefresh from "@/components/AutoRefresh";
import Rajao from "@/components/rx/Rajao";
import Brand from "@/components/rx/Brand";
import { Ic } from "@/components/rx/Ic";
import { ytmSearch } from "@/lib/links";

export const metadata = { title: "El Rajao cuenta" };
export const maxDuration = 300;

const KIND_LABEL: Record<WikiKind, string> = { banda: "Artista", persona: "Persona", genero: "Género", sello: "Sello", estudio: "Estudio", lugar: "Lugar", disco: "Disco", otro: "Tema" };

/** La página de un término dentro de la app (como un artículo de Wikipedia), armada por El Rajao. */
export default async function Wiki({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug } = await params;
  const q = await searchParams;
  const { user, ctx } = await requireGroup(slug);
  const term = cleanTerm(q.q ?? "");
  if (term.length < 2) notFound();
  const kind = asKind(q.k);
  const db = await getDb();
  const albumId = q.a && /^[0-9a-f-]{36}$/i.test(q.a) ? q.a : null;
  const album = albumId ? (await db.query<any>(`SELECT id, title, artist FROM albums WHERE id=$1 AND group_id=$2`, [albumId, ctx.groupId]))[0] ?? null : null;
  const art = await getWiki(db, ctx.groupId, kind, term);
  if (!art && aiEnabled()) after(() => wikiInBackground(db, user.id, ctx.groupId, kind, term, { album: album?.title, artist: album?.artist }).catch(() => {}));
  const fail = !art ? await aiFailure(db, wikiKey(kind, term)) : null;
  const back = album ? `/g/${slug}/album/${album.id}${q.from ? `?from=${encodeURIComponent(q.from)}` : ""}` : `/g/${slug}`;
  const here = (name: string, k: string) => `/g/${slug}/wiki?q=${encodeURIComponent(name)}&k=${k}${album ? `&a=${album.id}` : ""}`;
  const canListen = ["banda", "persona", "genero", "disco"].includes(kind);
  return (
    <main className="rx-main push">
      <div className="topbar">
        <Link className="back press" href={back}><Ic.back />{album ? "Ficha" : "Volver"}</Link>
        <span className="rpill">{KIND_LABEL[kind]}</span>
      </div>
      <header className="wk-hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {art?.photo ? <img src={art.photo} alt="" referrerPolicy="no-referrer" /> : null}
        <h1 className="ttlA disp">{term}</h1>
        {album && <p className="sub">Desde la ficha de {album.title}</p>}
      </header>
      {!art ? (
        fail ? <p className="sub">{fail}</p> : aiEnabled() ? (
          <div className="cons glass"><Rajao face="pensando" label="#E5D79B" /><div><small>El Rajao está buscando</small><p>Leyendo entrevistas, prensa y archivos sobre {term}…</p></div><AutoRefresh every={5000} max={40} /></div>
        ) : <p className="sub">El Rajao no está conectado.</p>
      ) : (
        <>
          <p className="f-lead">{art.summary}</p>
          {art.facts.length > 0 && <dl className="f-grid">{art.facts.map((f) => <div key={f.k}><dt>{f.k}</dt><dd>{f.v}</dd></div>)}</dl>}
          {canListen && <a className="wk-play press" style={{ marginTop: 14 }} href={ytmSearch(term)} target="_blank" rel="noopener noreferrer"><Brand k="ytm" size={18} />Escuchar en YouTube Music</a>}
          {art.sections.map((s) => (
            <section key={s.title} className="sec">
              <h2 className="disp">{s.title}</h2>
              <p>{s.text}</p>
              {s.sources.length > 0 && <p className="wk-cites">{s.sources.map((x) => <a key={x.url} href={x.url} target="_blank" rel="noopener noreferrer"><Brand url={x.url} size={14} label={x.title} /></a>)}</p>}
            </section>
          ))}
          {art.related.length > 0 && (
            <section className="sec">
              <h2 className="disp">Relacionado</h2>
              <div className="wk-rel">{art.related.map((r) => (
                <Link key={r.name} className="glass press" href={here(r.name, r.kind)}>
                  <span className="eyebrow">{KIND_LABEL[r.kind]}</span><b>{r.name}</b>{r.why && <small>{r.why}</small>}
                </Link>))}</div>
            </section>
          )}
          {art.sources.length > 0 && (
            <section className="sec">
              <h2 className="disp">Fuentes</h2>
              <ul className="f-src">{art.sources.map((s) => <li key={s.url}><a className="srcl" href={s.url} target="_blank" rel="noopener noreferrer"><Brand url={s.url} size={16} label={s.title} />{s.title}</a></li>)}</ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}
