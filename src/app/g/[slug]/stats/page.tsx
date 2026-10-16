import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { groupStats } from "@/lib/domain/archive";
import { Avatar } from "@/components/ui";

export const metadata = { title: "Estadísticas" };

export default async function Stats({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { user, ctx } = await requireGroup(slug);
  const s = await groupStats(await getDb(), user.id, ctx.groupId);
  const maxGenre = Math.max(1, ...s.genres.map((g) => g.count));
  return (
    <main className="main" data-slug={slug}>
      <div className="stack">
        <h1>Estadísticas</h1>
        {s.albums === 0 ? (
          <div className="card"><h2>Todavía no hay datos</h2><p className="muted" style={{ marginTop: 8 }}>Las estadísticas se calculan solo con álbumes ya revelados. Aparecerán después de la primera revelación.</p></div>
        ) : (
          <>
            <div className="row" style={{ alignItems: "stretch" }}>
              {[["Álbumes revelados", s.albums], ["Reseñas", s.reviews], ["Media del grupo", s.meanOfMeans?.toFixed(1) ?? "—"]].map(([k, v]) => (
                <div key={k as string} className="card" style={{ flex: "1 1 160px" }}><p className="eyebrow">{k}</p><p className="count num" style={{ fontSize: "2.2rem" }}>{v}</p></div>
              ))}
            </div>
            <section className="card" aria-labelledby="pm">
              <h2 id="pm">Por persona</h2>
              <table className="table num" style={{ marginTop: 12 }}>
                <thead><tr><th>Persona</th><th>Reseñas</th><th>Nota media que da</th><th>Álbumes elegidos</th></tr></thead>
                <tbody>{s.perMember.map((m) => <tr key={m.userId}><td><span className="row"><Avatar name={m.name} color={m.color} />{m.name}</span></td><td>{m.given}</td><td>{m.mean?.toFixed(1) ?? "—"}</td><td>{m.picked}</td></tr>)}</tbody>
              </table>
            </section>
            <section className="card stack" aria-labelledby="cp">
              <h2 id="cp">Afinidad entre personas</h2>
              <p className="muted small">Estimación heurística, no calibrada: 100 menos la distancia media entre notas, sobre álbumes revelados en común (mínimo 3). No es una probabilidad.</p>
              {s.compat.length === 0 ? <p className="muted">Aún no hay suficientes álbumes en común para estimarla.</p> : s.compat.map((c) => (
                <div key={c.a + c.b} className="row"><span className="grow">{c.a} y {c.b}</span><span className="muted small num">{c.shared} álbumes</span><strong className="num">{c.score}</strong></div>
              ))}
            </section>
            {s.genres.length > 0 && (
              <section className="card stack-s" aria-labelledby="gn">
                <h2 id="gn">Géneros más escuchados</h2>
                {s.genres.map((g) => (
                  <div key={g.genre} className="row"><span style={{ width: 150 }}>{g.genre}</span><div className="meter grow" style={{ ["--s-fg" as string]: "var(--fg)", ["--s-accent" as string]: "var(--accent)" }}><i style={{ width: `${(g.count / maxGenre) * 100}%` }} /></div><span className="num small">{g.count}</span></div>
                ))}
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
