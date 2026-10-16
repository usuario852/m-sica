import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { getRevealPayload, getRevealedReviews } from "@/lib/domain/reveal";
import { DomainError } from "@/lib/domain/errors";
import { Avatar, Cover, Flash, albumVars } from "@/components/ui";
import { addReevaluationAction, commentAction, reactAction } from "@/app/actions";

export const metadata = { title: "Álbum revelado" };
const EMOJIS = ["🔥", "❤️", "😮", "🤔", "👎"];

export default async function Detail({ params, searchParams }: { params: Promise<{ slug: string; cycleId: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug, cycleId } = await params;
  const q = await searchParams;
  const { user, ctx } = await requireGroup(slug);
  if (!/^[0-9a-f-]{36}$/i.test(cycleId)) redirect(`/g/${slug}/archive`);
  const db = await getDb();
  const same = await db.query<any>(`SELECT album_id FROM cycles WHERE id=$1 AND group_id=$2`, [cycleId, ctx.groupId]);
  if (!same[0]) redirect(`/g/${slug}/archive`);
  let payload, full;
  try {
    payload = await getRevealPayload(db, user.id, cycleId);
    full = await getRevealedReviews(db, user.id, cycleId);
  } catch (e) {
    if (e instanceof DomainError) redirect(`/g/${slug}?e=${encodeURIComponent("Ese álbum aún no se reveló.")}`);
    throw e;
  }
  const reactionsFor = (uid: string) => full.reactions.filter((r: any) => r.review_user_id === uid);
  return (
    <main className="main">
      <div className="stack">
        <Flash e={q.e} m={q.m} />
        <section className="stage" style={albumVars(payload.album.palette)}>
          <div className="hero">
            <Cover url={payload.album.coverUrl} title={payload.album.title} />
            <div className="hero-info">
              <h1 className="hero-title">{payload.album.title}</h1>
              <p style={{ fontSize: "1.2rem", fontWeight: 600 }}>{payload.album.artist}</p>
              <p className="count num">{payload.stats.mean.toFixed(1)} <span className="muted small">/10 · {payload.stats.votes} votos · dispersión {payload.stats.spread.toFixed(1)}</span></p>
              <p className="muted">{payload.stats.summary}</p>
              <div className="cta">
                <Link className="btn" href={`/g/${slug}/reveal/${cycleId}`}>Ver Four Perspectives</Link>
                <Link className="btn ghost" href={`/g/${slug}/album/${same[0].album_id}`}>Ficha del álbum</Link>
              </div>
            </div>
          </div>
        </section>

        <section className="stack" aria-labelledby="rev">
          <h2 id="rev">Reseñas</h2>
          {full.reviews.map((r: any) => (
            <article key={r.user_id} className="card stack-s">
              <div className="row">
                <Avatar name={r.display_name} color={r.avatar_color} />
                <strong className="grow">{r.display_name}</strong>
                <span className="count num">{r.rating}<span className="muted small">/10</span></span>
              </div>
              <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{r.body}</p>
              <div className="row" role="group" aria-label={`Reacciones a la reseña de ${r.display_name}`}>
                {EMOJIS.map((em) => {
                  const n = reactionsFor(r.user_id).filter((x: any) => x.emoji === em).length;
                  const mine = reactionsFor(r.user_id).some((x: any) => x.emoji === em && x.user_id === user.id);
                  return (
                    <form key={em} action={reactAction.bind(null, slug, cycleId, r.user_id, em)}>
                      <button type="submit" className="btn ghost small" aria-pressed={mine} style={mine ? { borderColor: "var(--accent)" } : undefined}>{em}{n > 0 ? ` ${n}` : ""}</button>
                    </form>
                  );
                })}
              </div>
            </article>
          ))}
        </section>

        <section className="card stack" aria-labelledby="reev">
          <h2 id="reev">Reevaluaciones</h2>
          <p className="muted small">La nota original queda intacta; aquí puedes añadir cómo te suena ahora.</p>
          {full.reevaluations.map((e: any, i: number) => (
            <p key={i}><strong>{e.display_name}</strong> · <span className="num">{e.rating}/10</span>{e.note ? ` — ${e.note}` : ""}</p>
          ))}
          <form action={addReevaluationAction.bind(null, slug, cycleId)} className="row" style={{ alignItems: "end" }}>
            <div style={{ width: 110 }}><label htmlFor="rating">Nota</label><select id="rating" name="rating">{Array.from({ length: 10 }, (_, i) => 10 - i).map((n) => <option key={n}>{n}</option>)}</select></div>
            <div style={{ flex: "1 1 240px" }}><label htmlFor="note">Comentario (opcional)</label><input id="note" name="note" type="text" maxLength={1000} /></div>
            <button className="btn ghost" type="submit">Añadir</button>
          </form>
        </section>

        <section className="card stack" aria-labelledby="com">
          <h2 id="com">Comentarios</h2>
          {full.comments.length === 0 && <p className="muted">Todavía no hay comentarios. La conversación principal sigue en WhatsApp; aquí queda lo que quieras guardar.</p>}
          {full.comments.map((c: any) => <p key={c.id}><strong>{c.display_name}:</strong> {c.body}</p>)}
          <form action={commentAction.bind(null, slug, cycleId)} className="row" style={{ alignItems: "end" }}>
            <div style={{ flex: "1 1 260px" }}><label htmlFor="body">Escribir un comentario</label><input id="body" name="body" type="text" maxLength={1000} required /></div>
            <button className="btn ghost" type="submit">Publicar</button>
          </form>
        </section>
      </div>
    </main>
  );
}
