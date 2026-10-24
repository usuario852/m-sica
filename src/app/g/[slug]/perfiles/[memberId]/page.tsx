import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { after } from "next/server";
import { DomainError } from "@/lib/domain/errors";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { getMemberTrajectory } from "@/lib/domain/memberTrajectory";
import { getTrajectoryReading, trajectoryInBackground } from "@/lib/ai/trajectory";
import { aiEnabled } from "@/lib/ai/budget";
import AutoRefresh from "@/components/AutoRefresh";
import Rajao, { defaultFace } from "@/components/rx/Rajao";
import { RxCover } from "@/components/rx/Bits";
import { Ic } from "@/components/rx/Ic";

export const metadata = { title: "Trayectoria musical" };
export const maxDuration = 120;
const score = (n: number) => Number.isInteger(n) ? String(n) : n.toFixed(1);
const date = (iso: string) => iso ? new Date(iso).toLocaleDateString("es-PE", { month: "short", year: "numeric", timeZone: "America/Lima" }) : "Histórico";

/** La historia de una persona en el club: sus notas, cómo fue cambiando (lo lee El Rajao solo) y cada reseña. */
export default async function Profile({ params, searchParams }: {
  params: Promise<{ slug: string; memberId: string }>;
  searchParams: Promise<{ e?: string; m?: string }>;
}) {
  const { slug, memberId } = await params;
  const q = await searchParams;
  const { user, ctx } = await requireGroup(slug);
  if (!/^[0-9a-f-]{36}$/i.test(memberId)) redirect(`/g/${slug}/perfiles`);
  const db = await getDb();
  const profile = await getMemberTrajectory(db, user.id, ctx.groupId, memberId).catch((e: unknown) => {
    if (e instanceof DomainError && e.code === "NOT_FOUND") notFound();
    throw e;
  });
  const { member, entries } = profile;
  const reading = entries.length >= 2 ? await getTrajectoryReading(db, user.id, ctx.groupId, memberId) : null;
  const canRead = entries.length >= 2 && aiEnabled();
  // Sin botón: si falta la lectura, El Rajao la arma solo en segundo plano y la página se actualiza.
  if (canRead && !reading) after(() => trajectoryInBackground(db, user.id, ctx.groupId, memberId).catch(() => {}));
  const fail = canRead && !reading ? ((await db.query<any>(`SELECT payload FROM ai_outputs WHERE key LIKE $1 AND created_at > now() - interval '60 minutes' LIMIT 1`, [`fail:trajrun:${memberId}:%`]))[0]?.payload?.message ?? null) : null;
  const latestFirst = [...entries].reverse();
  const me = member.id === user.id;
  return (
    <main className="rx-main push">
      <div className="topbar">
        <Link className="back press" href={`/g/${slug}/perfiles`}><Ic.back />Perfiles</Link>
        <span className="rpill">{entries.length} {entries.length === 1 ? "reseña" : "reseñas"}</span>
      </div>
      {(q.e || q.m) && <div className={`rflash ${q.e ? "err" : ""}`} role={q.e ? "alert" : "status"}>{q.e ?? q.m}</div>}
      <header className="tj-head">
        <Rajao face={defaultFace(member.id)} label={member.color} />
        <div>
          <span className="eyebrow">{me ? "Tu historia" : "Su historia"} · {ctx.name}</span>
          <h1 className="disp">{member.name}</h1>
          <p className="sub">{me ? "Tus opiniones, disco a disco." : "Sus opiniones, disco a disco."}</p>
        </div>
      </header>
      <div className="tj-stats">
        <div className="glass"><b className="disp num">{entries.length}</b><span>{entries.length === 1 ? "disco reseñado" : "discos reseñados"}</span></div>
        <div className="glass"><b className="disp num">{profile.mean === null ? "–" : score(Math.round(profile.mean * 10) / 10)}</b><span>nota promedio</span></div>
        <div className="glass"><b className="disp num">{profile.lowest === null ? "–" : `${score(profile.lowest)}–${score(profile.highest!)}`}</b><span>de la más baja a la más alta</span></div>
      </div>

      {entries.length === 0 ? (
        <section className="cons glass"><Rajao face="pensando" label={member.color} /><div><small>Todavía nada</small><p>Las reseñas aparecen aquí después de cada rajada.</p></div></section>
      ) : (
        <>
          <h2 className="h2 disp">Su recorrido</h2>
          <div className="tj-line" role="list" aria-label="Notas por disco">
            {entries.map((e) => (
              <Link key={e.cycleId} role="listitem" href={`/g/${slug}/archive/${e.cycleId}`} className="tj-bar press" aria-label={`${e.albumTitle}, nota ${score(e.rating)}`}>
                <b className="num">{score(e.rating)}</b>
                <span className="tj-track"><i style={{ height: `${e.rating * 10}%`, background: member.color }} /></span>
                <small>{e.albumTitle}</small>
              </Link>
            ))}
          </div>

          <h2 className="h2 disp" id="evolucion-oido">Lo que se repite, lo que cambia</h2>
          {entries.length < 2 ? (
            <p className="sub">Con dos reseñas reveladas, El Rajao empieza a leer cómo va cambiando.</p>
          ) : reading ? (
            reading.observations.length === 0 ? <p className="sub">Todavía no hay un cambio claro en sus reseñas.</p> : (
              <div className="tj-obs">
                {reading.observations.map((o, i) => (
                  <article className="glass tj-ob" key={i}>
                    <span className="eyebrow">{String(i + 1).padStart(2, "0")}</span>
                    <h3 className="disp">{o.title}</h3>
                    <p>{o.interpretation}</p>
                    {o.evidence.map((ev) => (
                      <Link key={ev.cycleId} className="tj-q press" href={`/g/${slug}/archive/${ev.cycleId}`}>
                        <span>«{ev.quote}»</span>
                        <small>{ev.albumTitle} <Ic.chev /></small>
                      </Link>
                    ))}
                  </article>
                ))}
              </div>
            )
          ) : canRead ? (
            fail ? <p className="sub">{fail}</p> : (
              <div className="cons glass"><Rajao face="pensando" label={member.color} /><div><small>El Rajao está leyendo</small><p>Comparando sus reseñas…</p></div><AutoRefresh /></div>
            )
          ) : <p className="sub">El Rajao no está conectado.</p>}

          <h2 className="h2 disp">Disco por disco</h2>
          <div className="tj-list">
            {latestFirst.map((e) => (
              <Link key={e.cycleId} href={`/g/${slug}/archive/${e.cycleId}`} className="tj-row glass press">
                <RxCover url={e.coverUrl} title={e.albumTitle} />
                <span className="tj-txt">
                  <b>{e.albumTitle}</b>
                  <small>{e.artist} · {date(e.revealedAt)}</small>
                  {e.body.trim() && <span>{e.body.trim().slice(0, 150)}{e.body.trim().length > 150 ? "…" : ""}</span>}
                </span>
                <b className="disp num tj-score">{score(e.rating)}</b>
              </Link>
            ))}
          </div>
        </>
      )}
    </main>
  );
}
