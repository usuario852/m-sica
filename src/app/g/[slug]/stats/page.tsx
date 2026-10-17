import Link from "next/link";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { groupStats } from "@/lib/domain/archive";

export const metadata = { title: "Las notas" };
const fmt = (n: number) => n.toFixed(1);

export default async function Stats({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { user, ctx } = await requireGroup(slug);
  const db = await getDb();
  const s = await groupStats(db, user.id, ctx.groupId);
  const last = (await db.query<any>(`SELECT c.id, a.title, a.artist, a.cover_url FROM cycles c JOIN albums a ON a.id=c.album_id WHERE c.group_id=$1 AND c.status='revealed' ORDER BY c.revealed_at DESC LIMIT 1`, [ctx.groupId]))[0];
  const lastRows = last ? await db.query<any>(`SELECT u.display_name, u.avatar_color, r.rating, r.fav_track, r.top FROM reviews r JOIN users u ON u.id=r.user_id WHERE r.cycle_id=$1 AND r.submitted_at IS NOT NULL ORDER BY r.rating DESC`, [last.id]) : [];
  const f1 = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));
  const ranked = [...s.perMember].filter((m) => m.mean !== null).sort((a, b) => (b.mean as number) - (a.mean as number));
  const unrated = s.perMember.filter((m) => m.mean === null);
  const maxGenre = Math.max(1, ...s.genres.map((g) => g.count));
  const note = (i: number, n: number) => (n < 2 ? "" : i === 0 ? "La nota más generosa" : i === n - 1 ? "La más exigente" : "");
  return (
    <div className="ground-page grain">
      <main className="main stack" style={{ maxWidth: 760, paddingTop: "calc(16px + env(safe-area-inset-top))" }} data-slug={slug}>
        <Link className="link-more" href={`/g/${slug}/archive`}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ marginRight: 8 }}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>Archivo
        </Link>
        <h1 className="display-m">Las notas</h1>
        {s.albums === 0 ? (
          <p className="muted" style={{ fontSize: "1.1rem" }}>Esto se arma con los álbumes ya revelados. Vuelve después de la primera revelación.</p>
        ) : (
          <>
            {last && (
              <section className="stack" aria-labelledby="last-h">
                <div className="row" style={{ flexWrap: "nowrap" }}>
                  {last.cover_url /* eslint-disable-next-line @next/next/no-img-element */ ? <img src={last.cover_url} alt="" width={72} height={72} style={{ width: 72, height: 72, borderRadius: 16, objectFit: "cover" }} referrerPolicy="no-referrer" /> : null}
                  <div><h2 id="last-h" style={{ fontSize: "1.5rem" }}>El último: {last.title}</h2><p className="small muted">{last.artist}</p></div>
                </div>
                {lastRows.map((r: any) => (
                  <div key={r.display_name} className="stack-s">
                    <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
                      <strong style={{ fontSize: "1.4rem", letterSpacing: "-0.02em" }}>{r.display_name}</strong>
                      <span className="big-num" style={{ fontSize: "2.6rem" }}>{f1(Number(r.rating))}</span>
                    </div>
                    <div className="bar-track"><span style={{ width: `${Number(r.rating) * 10}%`, background: r.avatar_color }} /></div>
                    {Array.isArray(r.top) && r.top.length > 0 ? <p className="small muted">Su top: {r.top.slice(0, 3).map((t: string, i: number) => `${i + 1}. ${t}`).join("  ")}</p> : r.fav_track ? <p className="small muted">Su tema: {r.fav_track}</p> : null}
                  </div>
                ))}
                <Link className="link-more" href={`/g/${slug}/archive/${last.id}`}>Leer lo que escribió cada uno</Link>
              </section>
            )}
            <h2 style={{ marginTop: 22, paddingTop: 18, borderTop: "2px solid var(--fg)" }}>En toda la historia</h2>
            <p className="muted" style={{ fontSize: "1.05rem" }}>{s.albums} {s.albums === 1 ? "álbum revelado" : "álbumes revelados"}, {s.reviews} notas. Media del grupo: {s.meanOfMeans !== null ? fmt(s.meanOfMeans) : "sin datos"}. Cuánto suele poner cada uno:</p>
            <div className="stack" style={{ gap: 18 }}>
              {ranked.map((m, i) => (
                <div key={m.userId} className="stack-s">
                  <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
                    <strong style={{ fontSize: "1.5rem", letterSpacing: "-0.02em" }}>{m.name}</strong>
                    <span className="big-num" style={{ fontSize: "1.8rem" }}>{fmt(m.mean as number)}</span>
                  </div>
                  <div className="bar-track" style={{ height: 12 }}><span style={{ width: `${(m.mean as number) * 10}%`, background: m.color }} /></div>
                  <p className="small muted">{[note(i, ranked.length), `${m.given} ${m.given === 1 ? "nota" : "notas"}`, `trajo ${m.picked}`].filter(Boolean).join(". ")}</p>
                </div>
              ))}
              {unrated.length > 0 && <p className="small muted">Sin notas todavía: {unrated.map((m) => m.name).join(", ")}.</p>}
            </div>

            <section className="stack" aria-labelledby="cp" style={{ marginTop: 18, paddingTop: 18, borderTop: "2px solid var(--fg)" }}>
              <h2 id="cp">Quién coincide con quién</h2>
              <p className="small muted">Una estimación simple: 100 menos la distancia media entre sus notas, con al menos 3 álbumes en común. No es una probabilidad.</p>
              {s.compat.length === 0 ? <p>Faltan álbumes en común para calcularlo.</p> : s.compat.map((c) => (
                <div key={c.a + c.b} className="row"><span className="grow" style={{ fontWeight: 600 }}>{c.a} y {c.b}</span><span className="small muted num">{c.shared} en común</span><strong className="big-num" style={{ fontSize: "1.6rem" }}>{c.score}</strong></div>
              ))}
            </section>
            {s.genres.length > 0 && (
              <section className="stack-s" aria-labelledby="gn" style={{ marginTop: 18 }}>
                <h2 id="gn">Lo que más escuchan</h2>
                {s.genres.map((g) => (
                  <div key={g.genre} className="row" style={{ flexWrap: "nowrap" }}><span style={{ width: 130, flex: "none" }}>{g.genre}</span><div className="bar-track grow" style={{ height: 12 }}><span style={{ width: `${(g.count / maxGenre) * 100}%`, background: "var(--fg)" }} /></div><span className="num small">{g.count}</span></div>
                ))}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
