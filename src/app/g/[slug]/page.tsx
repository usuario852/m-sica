import Link from "next/link";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { ensureOpenCycle } from "@/lib/domain/cycles";
import { progressFor, getMyReview } from "@/lib/domain/reviews";
import { readiness } from "@/lib/domain/reveal";
import { Avatar, Cover, Flash, albumVars } from "@/components/ui";
import Countdown from "@/components/Countdown";
import { fmtLima } from "@/lib/time";
import { exceptionAction, revealAction, revokeExceptionAction, dismissNotificationsAction } from "@/app/actions";

export const metadata = { title: "Inicio" };

export default async function Home({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug } = await params;
  const q = await searchParams;
  const { user, ctx } = await requireGroup(slug);
  const db = await getDb();
  const cycle = await ensureOpenCycle(db, ctx.groupId);
  const album = cycle.album_id ? (await db.query<any>(`SELECT * FROM albums WHERE id=$1`, [cycle.album_id]))[0] : null;
  const picker = (await db.query<any>(`SELECT display_name, avatar_color FROM users WHERE id=$1`, [cycle.picker_id]))[0];
  const isOwner = ctx.role === "owner";
  const isPicker = cycle.picker_id === user.id;
  const listening = cycle.status === "listening";
  const progress = listening ? await progressFor(db, user.id, cycle.id) : null;
  const mine = listening ? await getMyReview(db, user.id, cycle.id) : null;
  const ready = listening && isOwner ? await readiness(db, cycle.id) : null;
  const exceptions = listening && isOwner ? await db.query<any>(`SELECT e.user_id, u.display_name, e.reason FROM cycle_exceptions e JOIN users u ON u.id=e.user_id WHERE e.cycle_id=$1`, [cycle.id]) : [];
  const last = (await db.query<any>(`SELECT c.id, a.title, a.artist FROM cycles c JOIN albums a ON a.id=c.album_id WHERE c.group_id=$1 AND c.status='revealed' ORDER BY c.revealed_at DESC LIMIT 1`, [ctx.groupId]))[0];
  const notes = await db.query<any>(`SELECT id, body, created_at FROM notifications WHERE user_id=$1 AND group_id=$2 AND read_at IS NULL ORDER BY created_at DESC LIMIT 5`, [user.id, ctx.groupId]);
  const pastTarget = new Date(cycle.target_at).getTime() < Date.now();

  return (
    <main className="main">
      <div className="stack">
        <Flash e={q.e} m={q.m} />
        <section className="stage" style={albumVars(album?.palette)} aria-labelledby="hero-title">
          <div className="hero">
            <div className="cover-wrap"><Cover url={album?.cover_url ?? null} title={album?.title ?? "Álbum pendiente"} priority /></div>
            <div className="hero-info">
              <p className="eyebrow">Ciclo {cycle.ordinal} · Elige {isPicker ? "tú" : picker.display_name}</p>
              {album ? (
                <>
                  <h1 id="hero-title" className="hero-title">{album.title}</h1>
                  <p style={{ fontSize: "1.2rem", fontWeight: 600 }}>{album.artist}</p>
                  <p className="muted small">
                    {[album.release_date?.slice(0, 4), album.genres?.slice(0, 3).join(" · ")].filter(Boolean).join(" · ")}
                  </p>
                </>
              ) : (
                <>
                  <h1 id="hero-title" className="hero-title">Falta elegir el álbum</h1>
                  <p className="muted">{isPicker ? "Te toca recomendar esta semana." : `${picker.display_name} todavía no eligió el álbum.`}</p>
                </>
              )}
              <div className="row">
                <Avatar name={picker.display_name} color={picker.avatar_color} />
                <span className="small">Recomienda <strong>{picker.display_name}</strong></span>
              </div>
              <div>
                <p className="eyebrow">Cierra {fmtLima(cycle.target_at, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · Lima</p>
                <Countdown target={new Date(cycle.target_at).toISOString()} />
                {pastTarget && <p className="small muted" style={{ marginTop: 4 }}>La revelación no es automática: ocurre cuando entregan todos y el propietario la autoriza.</p>}
              </div>
              {progress && (
                <div className="stack-s" aria-label="Progreso de entregas">
                  <div className="segs" role="progressbar" aria-label="Reseñas entregadas" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.submitted}>
                    {Array.from({ length: progress.total }, (_, k) => <i key={k} className={k < progress.submitted ? "on" : ""} />)}
                  </div>
                  <p className="small num">{progress.submitted} de {progress.total} reseñas entregadas · {progress.listened} marcaron escucha{progress.excepted ? ` · ${progress.excepted} con excepción` : ""}</p>
                </div>
              )}
              <div className="cta">
                {cycle.status === "awaiting_album" && isPicker && <Link className="btn" href={`/g/${slug}/pick`}>Elegir álbum</Link>}
                {listening && <Link className="btn" href={`/g/${slug}/review`}>{mine?.submitted ? "Ver / editar mi reseña" : "Escribir mi reseña"}</Link>}
                {album?.ytm_url && <a className="btn ghost" href={album.ytm_url} target="_blank" rel="noopener noreferrer"><img src="/ytm-icon.png" alt="" width={22} height={22} style={{ borderRadius: "50%" }} />Abrir en YouTube Music</a>}
                {album && <Link className="btn ghost" href={`/g/${slug}/album/${album.id}`}>Ficha del álbum</Link>}
              </div>
              {album?.is_fixture && <p className="notice-fixture">Datos ficticios de demostración.</p>}
            </div>
          </div>
        </section>

        {notes.length > 0 && (
          <details className="card" aria-label="Avisos" open={notes.length <= 2}>
            <summary style={{ cursor: "pointer", fontWeight: 700 }}>Avisos ({notes.length})</summary>
            <div className="stack-s" style={{ marginTop: 12 }}>
              {notes.map((n: any) => <p key={n.id} className="small">• {n.body}</p>)}
              <form action={dismissNotificationsAction.bind(null, slug)}><button className="btn ghost small" type="submit">Marcar como vistos</button></form>
            </div>
          </details>
        )}

        {listening && isOwner && ready && (
          <section className="card stack" aria-labelledby="owner-h">
            <h2 id="owner-h">Panel del propietario</h2>
            {ready.ready ? (
              <>
                <p>Todas las reseñas requeridas están entregadas. Al revelar, el grupo verá las notas y reseñas; no se puede deshacer.</p>
                <form action={revealAction.bind(null, slug, cycle.id)}><button className="btn" type="submit">Revelar Four Perspectives</button></form>
              </>
            ) : (
              <>
                <p>Faltan {ready.missing.length} reseña(s) para poder revelar:</p>
                {progress?.missing?.filter((m) => ready.missing.includes(m.userId)).map((m) => (
                  <form key={m.userId} action={exceptionAction.bind(null, slug, cycle.id, m.userId)} className="row">
                    <strong>{m.name}</strong>
                    <span className="muted small">{m.listened ? "ya escuchó" : "sin escuchar"}</span>
                    <input type="text" name="reason" placeholder="Motivo de la excepción" aria-label={`Motivo de la excepción para ${m.name}`} style={{ flex: "1 1 220px" }} required minLength={3} />
                    <button className="btn ghost small" type="submit">Revelar sin su reseña</button>
                  </form>
                ))}
                <p className="hint">Una excepción queda registrada y avisa a todo el grupo. No revela nada por sí sola.</p>
              </>
            )}
            {exceptions.length > 0 && (
              <div className="stack-s">
                <h3>Excepciones activas</h3>
                {exceptions.map((e: any) => (
                  <form key={e.user_id} action={revokeExceptionAction.bind(null, slug, cycle.id, e.user_id)} className="row">
                    <span className="small"><strong>{e.display_name}</strong> — {e.reason}</span>
                    <button className="btn ghost small" type="submit">Quitar</button>
                  </form>
                ))}
              </div>
            )}
          </section>
        )}
        {listening && !isOwner && progress && progress.submitted === progress.total && (
          <p className="card">Todas las reseñas están entregadas. Esperando que el propietario autorice la revelación.</p>
        )}

        {last && (
          <section className="card row">
            <div className="grow">
              <p className="eyebrow">Última revelación</p>
              <p><strong>{last.title}</strong> — {last.artist}</p>
            </div>
            <Link className="btn ghost small" href={`/g/${slug}/reveal/${last.id}`}>Repetir Four Perspectives</Link>
          </section>
        )}
      </div>
    </main>
  );
}
