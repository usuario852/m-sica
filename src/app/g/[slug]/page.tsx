import { visibleCycleSql } from "@/lib/domain/visibility";
import Link from "next/link";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { ensureOpenCycle, normKey } from "@/lib/domain/cycles";
import { progressFor, getMyReview } from "@/lib/domain/reviews";
import { readiness } from "@/lib/domain/reveal";
import { listMembers } from "@/lib/domain/groups";
import { fmtLima } from "@/lib/time";
import { getStory } from "@/lib/ai/oido";
import { dismissNotificationsAction, revealAction } from "@/app/actions";
import { labelColor } from "@/lib/scheme";
import Rajao from "@/components/rx/Rajao";
import { RajaoCard } from "@/components/rx/RajaoSheet";
import { clueInBackground, getClue } from "@/lib/ai/rajao";
import { after } from "next/server";
import { Clock, FitTitle, MeButton, RxCover } from "@/components/rx/Bits";
import WeekStage from "@/components/rx/WeekStage";
import Listen from "@/components/rx/Listen";
import { Ic } from "@/components/rx/Ic";
import Delivered from "@/components/rx/Delivered";

export const metadata = { title: "Semana" };
export const maxDuration = 90;

const join = (a: string[]) => (a.length <= 1 ? a.join("") : `${a.slice(0, -1).join(", ")} y ${a[a.length - 1]}`);
const fmtScore = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, ""));

export default async function Home({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug } = await params;
  const q = await searchParams;
  const { user, ctx } = await requireGroup(slug);
  const db = await getDb();
  const cycle = await ensureOpenCycle(db, ctx.groupId);
  const album = cycle.album_id ? (await db.query<any>(`SELECT * FROM albums WHERE id=$1`, [cycle.album_id]))[0] : null;
  const picker = (await db.query<any>(`SELECT display_name, avatar_color FROM users WHERE id=$1`, [cycle.picker_id]))[0] ?? { display_name: "Alguien", avatar_color: "#3A5BFF" };
  const isOwner = ctx.role === "owner";
  const isPicker = cycle.picker_id === user.id;
  const listening = cycle.status === "listening";
  const progress = listening ? await progressFor(db, user.id, cycle.id) : null;
  const mine = listening ? await getMyReview(db, user.id, cycle.id) : null;
  const last = (await db.query<any>(`
    SELECT c.id, a.title, a.cover_url, (SELECT round(avg(r.rating)::numeric, 2) FROM reviews r WHERE r.cycle_id=c.id AND r.submitted_at IS NOT NULL AND r.late=false) AS avg
    FROM cycles c JOIN albums a ON a.id=c.album_id WHERE c.group_id=$1 AND ${visibleCycleSql("c", "$2")} ORDER BY c.revealed_at DESC LIMIT 1`, [ctx.groupId, user.id]))[0];
  const notes = await db.query<any>(
    `SELECT id, body, created_at FROM notifications WHERE user_id=$1 AND group_id=$2 AND read_at IS NULL AND ($3::boolean OR kind IN ('album_chosen','revealed','deadline_changed','join_approved')) ORDER BY created_at DESC LIMIT 5`,
    [user.id, ctx.groupId, isOwner],
  );
  const members = await listMembers(db, ctx.groupId);
  const story = album && !listening ? await getStory(db, album.id) : null;
  const clue = listening && album ? await getClue(db, ctx.groupId) : null;
  if (listening && album && !clue) after(() => clueInBackground(db, user.id, ctx.groupId));
  const pastTarget = new Date(cycle.target_at).getTime() < Date.now();
  // Quien recomendó el álbum también puede revelar (el propietario lo hace desde Admin).
  const pickerReady = isPicker && !isOwner && listening ? await readiness(db, cycle.id) : null;

  const missingIds = new Set((progress?.missing ?? []).map((m) => m.userId));
  const who = progress ? members.map((m) => ({ id: m.user_id, name: m.user_id === user.id ? "Tú" : m.display_name, done: !missingIds.has(m.user_id) })) : [];
  const doneN = who.filter((w) => w.done).length;
  const others = who.filter((w) => w.id !== user.id);
  const doneOthers = others.filter((w) => w.done).map((w) => w.name);
  const missingOthers = others.filter((w) => !w.done).map((w) => w.name);
  const meDone = who.find((w) => w.id === user.id)?.done ?? false;
  const line = !progress ? "" : doneN === who.length ? "Entregaron todos. Ya se puede revelar."
    : meDone ? `Ya entregaste.${doneOthers.length ? ` ${join(doneOthers)} también.` : ""}${missingOthers.length ? ` Falta${missingOthers.length > 1 ? "n" : ""} ${join(missingOthers)}.` : ""}`
    : `${doneOthers.length ? `${join(doneOthers)} ya ${doneOthers.length > 1 ? "entregaron" : "entregó"}. ` : "Nadie entregó todavía. "}Faltas tú${missingOthers.length ? ` y ${join(missingOthers)}` : ""}.`;

  const tl: any[] = Array.isArray(album?.tracklist) ? album.tracklist : [];
  const tlMin = tl.reduce((acc, t) => acc + (Number(t?.lengthMs) || 0), 0) / 60000;
  const year = album?.release_date?.slice(0, 4) ?? null;
  const selfTitled = album ? normKey(album.title) === normKey(album.artist) : false;
  const genres: string[] = (album?.genres ?? []).slice(0, 3);
  const desc: string | null = album ? (album.context || (story ? story.resumen || story.entradilla : null) || null) : null;
  const label = labelColor(album?.palette, picker.avatar_color);
  const closeDay = fmtLima(cycle.target_at, { weekday: "long", day: undefined, month: undefined, hour: undefined, minute: undefined });
  const closeTime = fmtLima(cycle.target_at, { weekday: undefined, day: undefined, month: undefined, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

  return (
    <main className="rx-main">
      <div className="topbar">
        <span className="eyebrow">{isPicker ? `Semana ${cycle.ordinal} · tu disco` : `Semana ${cycle.ordinal} · la eligió ${picker.display_name}`}</span>
        <MeButton userId={user.id} color={user.avatarColor} />
      </div>
      {(q.e || q.m) && <div className={`rflash ${q.e ? "err" : ""}`} role={q.e ? "alert" : "status"}>{q.e ?? q.m}</div>}

      <WeekStage href={album ? `/g/${slug}/album/${album.id}` : null} url={album?.cover_url ?? null} title={album?.title ?? (isPicker ? "Tu disco va aquí" : `${picker.display_name} está eligiendo`)} out={progress ? doneN / Math.max(1, who.length) : 0} label={label} />

      {album ? (
        <>
          <FitTitle text={album.title} />
          <p className="art">{selfTitled ? "Disco homónimo" : album.artist}</p>
          <p className="mt">{[year, tl.length ? `${tl.length} temas` : null].filter(Boolean).join(" · ")}</p>
          {genres.length > 0 && <div className="gchips">{genres.map((g) => <span key={g} className="gchip">{g}</span>)}</div>}
          {desc && <p className="desc">{desc}</p>}
        </>
      ) : (
        <>
          <h1 className="ttl disp">{isPicker ? "Te toca elegir" : `Elige ${picker.display_name}`}</h1>
          <p className="art">{isPicker ? "¿Qué les vas a hacer escuchar esta semana?" : "Cuando lo proponga, aparece aquí y empieza la semana."}</p>
        </>
      )}

      <div className="clock">
        <span className="lbl">Cierra el {closeDay}<br />a las {closeTime}</span>
        <Clock target={new Date(cycle.target_at).toISOString()} />
      </div>

      {progress && (
        <div className="ppl">
          <div className="pplr">
            <div className="dts" role="list" aria-label="Quién entregó">
              {who.map((w) => <span key={w.id} role="listitem" className={`dt ${w.done ? "done" : ""}`} title={`${w.name}${w.done ? ", entregó" : ", falta"}`}>{w.name === "Tú" ? "Tú" : w.name.trim().charAt(0).toUpperCase()}</span>)}
            </div>
            <p>{line}</p>
          </div>
          <div className="cnt"><b className="disp num">{doneN}<span>/{who.length}</span></b><small>entregaron</small></div>
        </div>
      )}
      {pastTarget && listening && <p className="sub">Ya pasó la hora. {isOwner ? "Revélalo en Admin." : isPicker ? "Puedes revelarlo tú cuando estén todas las reseñas." : "Falta que el admin o quien lo recomendó lo revele."}</p>}

      {cycle.status === "awaiting_album" && isPicker && <Link className="rcta press" href={`/g/${slug}/pick`}>Elegir álbum <Ic.arrow /></Link>}
      {listening && <Link className="rcta press" href={`/g/${slug}/review`}>{mine?.submitted ? "Ver mi reseña" : "Reseñar"} <Ic.arrow /></Link>}
      {isOwner && listening && progress && doneN === who.length && <Link className="btn2 press" style={{ width: "100%", marginTop: 10 }} href={`/g/${slug}/admin`}>Ya están todas: revelar desde Admin</Link>}
      {pickerReady?.ready && (
        <details className="exc" style={{ marginTop: 10 }}>
          <summary><b>Ya están todas: revelar ahora</b><span>Lo recomendaste tú, así que puedes revelarlo. No hay vuelta atrás.</span></summary>
          <form action={revealAction.bind(null, slug, cycle.id)} className="fld">
            <button className="act danger press" type="submit">Revelar ahora</button>
          </form>
        </details>
      )}

      {album && (
        <div className="duo">
          <Listen title={album.title} artist={album.artist} ytm={album.ytm_url ?? null} />
          <Link className="glass press" href={`/g/${slug}/songs/${album.id}`}><Ic.list /><span><b>Canciones</b><small>{tl.length ? `${tl.length} temas${tlMin > 1 ? ` · ${Math.round(tlMin)} min` : ""}` : "lista y muestras"}</small></span></Link>
        </div>
      )}

      <RajaoCard label={label} face={clue ? "emocionado" : "pensando"} kicker={clue ? "Pista de hoy" : "El Rajao"}
        text={clue ?? "Pregúntame lo que sea"} />

      {last && (
        <Link className="lastrev glass press" href={`/g/${slug}/reveal/${last.id}`}>
          <RxCover url={last.cover_url} title={last.title} className="sm" />
          <div><b>Última rajada: {last.title}</b><span>{last.avg != null ? `${fmtScore(Number(last.avg))} · ` : ""}volver a ver las historias</span></div>
          <Ic.chev />
        </Link>
      )}

      {notes.length > 0 && (
        <section className="notes glass" aria-label="Avisos">
          <span className="eyebrow">Avisos</span>
          {notes.map((n: any) => <p key={n.id}>{n.body}</p>)}
          <form action={dismissNotificationsAction.bind(null, slug)} style={{ marginTop: 10 }}><button className="lnk" type="submit">Marcar como vistos</button></form>
        </section>
      )}
      {album?.is_fixture && <p className="fine">Datos ficticios de demostración.</p>}
      {q.sent === "1" && album && mine?.submitted && (
        <Delivered slug={slug} url={album.cover_url} title={album.title} label={label}
          text={`Tu ${mine.rating != null ? fmtScore(Number(mine.rating)) : "nota"} quedó guardado en la funda. ${doneN === who.length ? "Ya entregaron todos." : `Ya son ${doneN} de ${who.length}; falta${missingOthers.length > 1 ? "n" : ""} ${join(missingOthers)}.`} Se revela el ${closeDay} a las ${closeTime}.`} />
      )}
    </main>
  );
}
