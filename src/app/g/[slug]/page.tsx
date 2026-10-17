import Link from "next/link";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { ensureOpenCycle } from "@/lib/domain/cycles";
import { progressFor, getMyReview } from "@/lib/domain/reviews";
import { readiness } from "@/lib/domain/reveal";
import { listMembers } from "@/lib/domain/groups";
import { Cover, Flash } from "@/components/ui";
import Countdown from "@/components/Countdown";
import TopBar from "@/components/TopBar";
import Disc, { type Slice } from "@/components/Disc";
import { personVars, inkOn } from "@/lib/people";
import { fmtLima } from "@/lib/time";
import { exceptionAction, revealAction, revokeExceptionAction, dismissNotificationsAction } from "@/app/actions";

export const metadata = { title: "Inicio" };

function albumLength(tracklist: any): string | null {
  if (!Array.isArray(tracklist) || tracklist.length === 0) return null;
  const ms = tracklist.reduce((a: number, t: any) => a + (Number(t?.length ?? t?.ms ?? 0) || 0), 0);
  const n = tracklist.length;
  return ms > 0 ? `${n} temas, ${Math.round(ms / 60000)} min` : `${n} temas`;
}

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
  const members = await listMembers(db, ctx.groupId);
  const pastTarget = new Date(cycle.target_at).getTime() < Date.now();

  // Progreso como disco. El propietario ve quién entregó (ya ve los nombres de quienes faltan);
  // el resto ve solo cuántos, más su propia porción en su color.
  const missingIds = new Set((progress?.missing ?? []).map((m) => m.userId));
  let slices: Slice[] = [];
  let who: { name: string; done: boolean; color: string }[] = [];
  if (progress) {
    if (isOwner) {
      who = members.map((m) => ({ name: m.user_id === user.id ? "Tú" : m.display_name, done: !missingIds.has(m.user_id), color: m.avatar_color }));
      slices = who.map((w) => ({ color: w.color, filled: w.done }));
    } else {
      let others = progress.submitted - (mine?.submitted ? 1 : 0);
      slices = members.map((m) => {
        if (m.user_id === user.id) return { color: user.avatarColor, filled: !!mine?.submitted };
        const filled = others > 0;
        if (filled) others--;
        return { color: picker.avatar_color, filled };
      });
    }
  }
  const missingNames = who.filter((w) => !w.done).map((w) => w.name);
  const doneNames = who.filter((w) => w.done).map((w) => w.name);
  const join = (a: string[]) => (a.length <= 1 ? a.join("") : `${a.slice(0, -1).join(", ")} y ${a[a.length - 1]}`);
  const len = album ? albumLength(album.tracklist) : null;

  return (
    <div className="ground ground-page grain" style={personVars(picker.avatar_color)}>
      <main className="main stack" style={{ gap: 0 }}>
        <TopBar slug={slug} group={ctx.name} me={{ name: user.displayName, color: user.avatarColor }} extra={<span className="pill">semana de {isPicker ? "ti" : picker.display_name}</span>} />
        <div style={{ marginTop: 12 }}><Flash e={q.e} m={q.m} /></div>

        <section aria-labelledby="hero-title">
          <div className="sleeve-stage">
            <div className="vinyl" aria-hidden={!progress}>
              <div>
                {progress ? (
                  <Disc slices={slices} size="100%" ink="#15110F" hole={picker.avatar_color} empty="rgba(255,255,255,.12)" stroke={3} holeR={7} label={`${progress.submitted} de ${progress.total} reseñas entregadas`} />
                ) : (
                  <Disc slices={members.map((m) => ({ color: m.avatar_color, filled: true }))} size="100%" ink="#15110F" hole={picker.avatar_color} stroke={3} holeR={7} />
                )}
              </div>
            </div>
            <div className="sleeve">
              {album ? <Cover url={album.cover_url} title={album.title} priority /> : (
                <div className="cover-ph" style={{ aspectRatio: "1", height: "100%", border: 0, background: "var(--p-soft)", color: "var(--fg)" }}><span>{isPicker ? "Tu disco va aquí" : `${picker.display_name} está eligiendo`}</span></div>
              )}
            </div>
            {progress && <span className="count-badge">{progress.submitted} de {progress.total}</span>}
          </div>

          {album ? (
            <>
              <h1 id="hero-title" className="display rise d1" style={{ marginTop: 18 }}>{album.title}</h1>
              <p className="artist rise d2" style={{ marginTop: 10 }}>{album.artist}</p>
              <div className="tags rise d3" style={{ marginTop: 12 }}>
                {album.release_date && <span className="tag">{album.release_date.slice(0, 4)}</span>}
                {(album.genres ?? []).slice(0, 2).map((g: string) => <span key={g} className="tag">{g}</span>)}
                {len && <span className="tag">{len}</span>}
              </div>
            </>
          ) : (
            <>
              <h1 id="hero-title" className="display rise d1" style={{ marginTop: 18 }}>{isPicker ? "Te toca elegir" : `Elige ${picker.display_name}`}</h1>
              <p className="artist rise d2" style={{ marginTop: 10, fontSize: "1.15rem", fontWeight: 600 }}>
                {isPicker ? "¿Qué les vas a hacer escuchar esta semana?" : "En cuanto lo proponga, aparece aquí y empieza la semana."}
              </p>
            </>
          )}

          <div className="cta-dock">
            {cycle.status === "awaiting_album" && isPicker && <Link className="btn big" href={`/g/${slug}/pick`}>Elegir álbum</Link>}
            {listening && <Link className="btn big" href={`/g/${slug}/review`}>{mine?.submitted ? "Ver o editar mi reseña" : "Escribir mi reseña"}</Link>}
            {album?.ytm_url && (
              <a className="btn ghost round" href={album.ytm_url} target="_blank" rel="noopener noreferrer" aria-label="Escuchar en YouTube Music">
                <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>
              </a>
            )}
          </div>
          <div className="panel rise d4" style={{ marginTop: 24 }}>
            <p style={{ fontWeight: 600 }}><span className="live-dot" aria-hidden="true" />Cierra el {fmtLima(cycle.target_at, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</p>
            <Countdown target={new Date(cycle.target_at).toISOString()} />
            {pastTarget && <p className="small" style={{ marginTop: 6 }}>Ya pasó la fecha. Se revela cuando entreguen todos y el propietario lo autorice.</p>}
            {progress && isOwner && (
              <>
                <div className="who-row" role="list" aria-label="Quién entregó">
                  {who.map((w, i) => (
                    <span key={i} role="listitem" className={`who ${w.done ? "done" : ""}`} style={w.done ? ({ "--wc": w.color, "--won": inkOn(w.color) } as React.CSSProperties) : undefined}>
                      {w.name}<span className="sr">{w.done ? ", entregó" : ", falta"}</span>
                    </span>
                  ))}
                </div>
                <p style={{ marginTop: 12, fontWeight: 600 }}>
                  {missingNames.length === 0 ? "Entregaron todos. Ya puedes revelar." : doneNames.length === 0 ? "Nadie entregó todavía." : `${join(doneNames)} ya entregó${doneNames.length > 1 ? "ron" : ""}. Falta${missingNames.length > 1 ? "n" : ""} ${join(missingNames)}.`}
                </p>
              </>
            )}
            {progress && !isOwner && (
              <p style={{ marginTop: 12, fontWeight: 600 }}>
                {progress.submitted} de {progress.total} entregaron. {mine?.submitted ? "La tuya ya está." : "Falta la tuya."}
              </p>
            )}
          </div>

          {album && <p><Link className="link-more" href={`/g/${slug}/album/${album.id}`}>Ficha del álbum</Link></p>}
          {album?.is_fixture && <p className="notice-fixture">Datos ficticios de demostración.</p>}
        </section>

        <div className="stack" style={{ marginTop: 20 }}>
          {notes.length > 0 && (
            <details className="panel flat" aria-label="Avisos" open={notes.length <= 2}>
              <summary style={{ cursor: "pointer", fontWeight: 700 }}>Avisos ({notes.length})</summary>
              <div className="stack-s" style={{ marginTop: 12 }}>
                {notes.map((n: any) => <p key={n.id} className="small">{n.body}</p>)}
                <form action={dismissNotificationsAction.bind(null, slug)}><button className="btn ghost small" type="submit">Marcar como vistos</button></form>
              </div>
            </details>
          )}

          {listening && isOwner && ready && (
            <section className="panel stack" aria-labelledby="owner-h">
              <h2 id="owner-h">Tú decides cuándo se revela</h2>
              {ready.ready ? (
                <>
                  <p>Están todas. Al revelar, el grupo ve las notas y reseñas y no hay vuelta atrás.</p>
                  <form action={revealAction.bind(null, slug, cycle.id)}><button className="btn big" type="submit" style={{ width: "100%" }}>Revelar las cuatro perspectivas</button></form>
                </>
              ) : (
                <>
                  <p>Faltan {ready.missing.length}. Si alguien no llega, puedes revelar sin su reseña:</p>
                  {progress?.missing?.filter((m) => ready.missing.includes(m.userId)).map((m) => (
                    <form key={m.userId} action={exceptionAction.bind(null, slug, cycle.id, m.userId)} className="row">
                      <strong>{m.name}</strong>
                      <span className="small">{m.listened ? "ya escuchó" : "aún no escucha"}</span>
                      <input type="text" name="reason" placeholder="Por qué" aria-label={`Motivo para revelar sin la reseña de ${m.name}`} style={{ flex: "1 1 200px" }} required minLength={3} />
                      <button className="btn ghost small" type="submit">Revelar sin su reseña</button>
                    </form>
                  ))}
                  <p className="hint">Queda registrado y el grupo recibe un aviso. No revela nada por sí solo.</p>
                </>
              )}
              {exceptions.length > 0 && (
                <div className="stack-s">
                  <h3>Excepciones activas</h3>
                  {exceptions.map((e: any) => (
                    <form key={e.user_id} action={revokeExceptionAction.bind(null, slug, cycle.id, e.user_id)} className="row">
                      <span className="small"><strong>{e.display_name}</strong>: {e.reason}</span>
                      <button className="btn ghost small" type="submit">Quitar</button>
                    </form>
                  ))}
                </div>
              )}
            </section>
          )}
          {listening && !isOwner && progress && progress.submitted === progress.total && (
            <p className="panel">Entregaron todos. Falta que el propietario dé la orden de revelar.</p>
          )}

          {last && (
            <Link href={`/g/${slug}/reveal/${last.id}`} className="panel flat row" style={{ textDecoration: "none" }}>
              <span className="grow"><span className="small" style={{ display: "block", fontWeight: 600 }}>Última revelación</span><strong style={{ fontSize: "1.2rem" }}>{last.title}</strong> <span>de {last.artist}</span></span>
              <span className="btn ghost small">Volver a verla</span>
            </Link>
          )}
        </div>
      </main>
    </div>
  );
}
