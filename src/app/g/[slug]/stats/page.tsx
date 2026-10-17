import Link from "next/link";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { groupStats } from "@/lib/domain/archive";

export const metadata = { title: "Cómo puntúa cada uno" };
const fmt = (n: number) => n.toFixed(1);

export default async function Stats({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { user, ctx } = await requireGroup(slug);
  const s = await groupStats(await getDb(), user.id, ctx.groupId);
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
        <h1 className="display-m">Cómo puntúa cada uno</h1>
        {s.albums === 0 ? (
          <p className="muted" style={{ fontSize: "1.1rem" }}>Esto se arma con los álbumes ya revelados. Vuelve después de la primera revelación.</p>
        ) : (
          <>
            <p className="muted" style={{ fontSize: "1.05rem" }}>{s.albums} {s.albums === 1 ? "álbum revelado" : "álbumes revelados"}, {s.reviews} notas. Media del grupo: {s.meanOfMeans !== null ? fmt(s.meanOfMeans) : "sin datos"}.</p>
            <div className="stack" style={{ gap: 18 }}>
              {ranked.map((m, i) => (
                <div key={m.userId} className="stack-s">
                  <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
                    <strong style={{ fontSize: "1.5rem", letterSpacing: "-0.02em" }}>{m.name}</strong>
                    <span className="big-num" style={{ fontSize: "2.4rem" }}>{fmt(m.mean as number)}</span>
                  </div>
                  <div className="bar-track"><span style={{ width: `${(m.mean as number) * 10}%`, background: m.color }} /></div>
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
