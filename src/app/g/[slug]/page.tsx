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
import { screenVars, screenColor } from "@/lib/albumTheme";
import ScreenTint from "@/components/ScreenTint";
import { personVars, inkOn } from "@/lib/people";
import { fmtLima } from "@/lib/time";
import { countryName } from "@/lib/countries";
import { getStory, storyInBackground, STORY_VERSION } from "@/lib/ai/oido";
import { aiEnabled } from "@/lib/ai/budget";
import { normKey } from "@/lib/domain/cycles";
import { after } from "next/server";
import { exceptionAction, revealAction, revokeExceptionAction, dismissNotificationsAction, setTargetAction } from "@/app/actions";

export const metadata = { title: "Inicio" };
export const maxDuration = 90;

const limaParts = (d: Date | string) => new Date(new Date(d).getTime() - 5 * 3600_000).toISOString();
const limaDate = (d: Date | string) => limaParts(d).slice(0, 10);
const limaTime = (d: Date | string) => limaParts(d).slice(11, 16);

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
  // Avisos: el líder ve todos; los demás solo lo esencial (hay álbum, se reveló, cambió la hora, te aceptaron).
  const notes = await db.query<any>(
    `SELECT id, body, created_at FROM notifications WHERE user_id=$1 AND group_id=$2 AND read_at IS NULL AND ($3::boolean OR kind IN ('album_chosen','revealed','deadline_changed','join_approved')) ORDER BY created_at DESC LIMIT 5`,
    [user.id, ctx.groupId, ctx.role === "owner"],
  );
  const members = await listMembers(db, ctx.groupId);
  const story = album ? await getStory(db, album.id) : null;
  const ai = aiEnabled();
  // La ficha se arma sola en segundo plano en cuanto hay disco (o se actualiza si es de una versión anterior).
  if (album && ai && !album.is_fixture && (!story || story.v !== STORY_VERSION)) after(() => storyInBackground(db, user.id, album.id));
  const teaserPhoto = story?.fotos?.[0] ?? null;
  const pastTarget = new Date(cycle.target_at).getTime() < Date.now();

  // Progreso como disco: todo el grupo ve quién entregó (nunca la nota ni el texto).
  const missingIds = new Set((progress?.missing ?? []).map((m) => m.userId));
  const who = progress ? members.map((m) => ({ name: m.user_id === user.id ? "Tú" : m.display_name, done: !missingIds.has(m.user_id), color: m.avatar_color })) : [];
  const slices: Slice[] = who.map((w) => ({ color: w.color, filled: w.done }));
  const missingNames = who.filter((w) => !w.done).map((w) => w.name);
  const doneNames = who.filter((w) => w.done).map((w) => w.name);
  const join = (a: string[]) => (a.length <= 1 ? a.join("") : `${a.slice(0, -1).join(", ")} y ${a[a.length - 1]}`);
  const len = album ? albumLength(album.tracklist) : null;

  return (
    <div className="ground ground-page grain" style={screenVars(album?.palette, picker.avatar_color)}>
      <ScreenTint color={screenColor(album?.palette, picker.avatar_color)} />
      <main className="main stack" style={{ gap: 0 }}>
        <TopBar slug={slug} group={ctx.name} me={{ name: user.displayName, color: user.avatarColor }} extra={<span className="pill" style={{ background: picker.avatar_color, color: inkOn(picker.avatar_color) }}>semana de {isPicker ? "ti" : picker.display_name}</span>} />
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
            {album ? (
              <Link className="sleeve" href={`/g/${slug}/album/${album.id}`} aria-label={`Ficha de ${album.title}`}>
                <Cover url={album.cover_url} title={album.title} priority />
              </Link>
            ) : (
              <div className="sleeve">
                <div className="cover-ph" style={{ aspectRatio: "1", height: "100%", border: 0, background: "var(--p-soft)", color: "var(--fg)" }}><span>{isPicker ? "Tu disco va aquí" : `${picker.display_name} está eligiendo`}</span></div>
              </div>
            )}
            {progress && <span className="count-badge">{progress.submitted} de {progress.total}</span>}
          </div>

          {album ? (
            <>
              <h1 id="hero-title" className="display rise d1" style={{ marginTop: 18 }}>{album.title}</h1>
              <p className="artist rise d2" style={{ marginTop: 10 }}>{normKey(album.title) === normKey(album.artist) ? <>Disco homónimo{album.release_date ? `, ${album.release_date.slice(0, 4)}` : ""}</> : album.artist}</p>
              <div className="tags rise d3" style={{ marginTop: 12 }}>
                {album.release_date && normKey(album.title) !== normKey(album.artist) && <span className="tag">{album.release_date.slice(0, 4)}</span>}
                {(album.genres ?? []).slice(0, 2).map((g: string) => <span key={g} className="tag">{g}</span>)}
                {len && <span className="tag">{len}</span>}
                {countryName(album.country) && <span className="tag">{countryName(album.country)}</span>}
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

          {album && (
            <Link className="teaser rise d3" href={`/g/${slug}/album/${album.id}`}>
              {teaserPhoto && (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="teaser-img" src={teaserPhoto.url} alt="" referrerPolicy="no-referrer" loading="lazy" />
              )}
              <span className="teaser-body">
                <span className="teaser-kicker">La ficha del disco</span>
                {story ? (
                  <>
                    {story.titular && story.titular !== album.title && <strong className="teaser-title">{story.titular}</strong>}
                    <span className="teaser-text">{story.resumen || [story.entradilla, story.queEs].filter(Boolean).join(" ")}</span>
                  </>
                ) : (
                  <>
                    <strong className="teaser-title">Su historia, en una página</strong>
                    <span className="teaser-text">{ai ? "Oído la está armando con Wikipedia y Discogs, con fotos reales. Mientras, ya puedes escuchar 30 s de cada tema." : "Con los temas y 30 s de cada uno."}</span>
                  </>
                )}
                <span className="teaser-more">Leer la ficha completa<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg></span>
              </span>
            </Link>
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
            {progress && (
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
          </div>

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

          {isOwner && (
            <details className="panel flat" open={q.deadline === "1"}>
              <summary style={{ fontWeight: 700 }}>Cambiar la hora de cierre</summary>
              <form action={setTargetAction.bind(null, slug, cycle.id)} className="stack-s" style={{ marginTop: 10 }}>
                <p className="small">Hora de Lima. Solo cambia la fecha de cierre; la revelación sigue esperando a que entreguen todos y tú la autorices.</p>
                <div className="row" style={{ alignItems: "end" }}>
                  <div style={{ flex: "1 1 150px" }}><label htmlFor="dl-date">Día</label><input id="dl-date" name="date" type="date" required defaultValue={limaDate(cycle.target_at)} /></div>
                  <div style={{ flex: "1 1 120px" }}><label htmlFor="dl-time">Hora</label><input id="dl-time" name="time" type="time" required defaultValue={limaTime(cycle.target_at)} /></div>
                </div>
                <div className="row">
                  <button className="btn" type="submit">Guardar hora</button>
                  <button className="btn ghost" type="submit" name="preset" value="tonight" formNoValidate>Hoy 10:00 p. m.</button>
                </div>
              </form>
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
