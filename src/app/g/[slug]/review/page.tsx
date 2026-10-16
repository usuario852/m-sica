import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { ensureOpenCycle } from "@/lib/domain/cycles";
import { getMyReview } from "@/lib/domain/reviews";
import { reviewAction } from "@/app/actions";
import { Cover, Flash } from "@/components/ui";
import QuotePicker from "@/components/QuotePicker";

export const metadata = { title: "Mi reseña" };

export default async function Review({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug } = await params;
  const q = await searchParams;
  const { user, ctx } = await requireGroup(slug);
  const db = await getDb();
  const cycle = await ensureOpenCycle(db, ctx.groupId);
  if (cycle.status !== "listening") redirect(`/g/${slug}`);
  const album = (await db.query<any>(`SELECT * FROM albums WHERE id=$1`, [cycle.album_id]))[0];
  const mine = await getMyReview(db, user.id, cycle.id);
  return (
    <main className="main">
      <div className="stack" style={{ maxWidth: 720 }}>
        <Link className="link-more" href={`/g/${slug}`}>← Volver al inicio</Link>
        <div className="row" style={{ gap: 16, alignItems: "center", flexWrap: "nowrap" }}>
          <div style={{ width: 88, flex: "none" }}><Cover url={album.cover_url} title={album.title} className="cover" /></div>
          <div style={{ minWidth: 0 }}>
            <p className="eyebrow">Mi reseña</p>
            <h1 style={{ fontSize: "1.6rem" }}>{album.title}</h1>
            <p className="muted">{album.artist}</p>
          </div>
        </div>
        <Flash e={q.e} m={q.m} />
        <p className="privacy small">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
          <span>Privada: nadie del grupo, ni el propietario, ve tu texto ni tu nota hasta la revelación. Puedes editarla hasta ese momento.{mine.submitted && <> <strong>Ya enviaste tu reseña.</strong></>}</span>
        </p>
        <form action={reviewAction.bind(null, slug, cycle.id)} className="stack">
          <div className="listen-row">
            <input id="listened" name="listened" type="checkbox" defaultChecked={mine.listened} style={{ width: 26, height: 26 }} />
            <label htmlFor="listened" style={{ margin: 0 }}>Ya escuché el álbum completo</label>
          </div>
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend style={{ fontWeight: 700, marginBottom: 10 }}>Tu nota, de 1 a 10</legend>
            <div className="rating">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <span key={n} style={{ position: "relative", display: "contents" }}>
                  <input type="radio" id={`r${n}`} name="rating" value={n} defaultChecked={mine.rating === n} />
                  <label htmlFor={`r${n}`}>{n}</label>
                </span>
              ))}
            </div>
          </fieldset>
          <QuotePicker defaultBody={mine.body} defaultQuote={mine.quote ?? ""} />
          <div className="actions-bar">
            <button className="btn" type="submit" name="intent" value="submit">{mine.submitted ? "Guardar cambios" : "Enviar reseña"}</button>
            {!mine.submitted && <button className="btn ghost" type="submit" name="intent" value="draft">Guardar borrador</button>}
          </div>
        </form>
      </div>
    </main>
  );
}
