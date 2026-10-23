import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { DomainError } from "@/lib/domain/errors";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { getMemberTrajectory } from "@/lib/domain/memberTrajectory";
import { getTrajectoryReading } from "@/lib/ai/trajectory";
import { aiEnabled } from "@/lib/ai/budget";
import { generateTrajectoryAction } from "@/app/actions";
import { Flash } from "@/components/ui";
import TopBar from "@/components/TopBar";
import { personVars } from "@/lib/people";
import s from "../trajectory.module.css";

export const metadata = { title: "Trayectoria musical" };
export const maxDuration = 60;
const score = (n: number) => Number.isInteger(n) ? String(n) : n.toFixed(1);
const date = (iso: string) => iso ? new Date(iso).toLocaleDateString("es-PE", { month: "short", year: "numeric", timeZone: "America/Lima" }) : "Histórico";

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
  const reading = profile.entries.length >= 2 ? await getTrajectoryReading(db, user.id, ctx.groupId, memberId) : null;
  const { member, entries } = profile;
  const latestFirst = [...entries].reverse();
  return (
    <div className="ground-page grain ground" style={personVars(member.color)}>
      <main className="main stack" style={{ maxWidth: 820 }}>
        <TopBar slug={slug} me={{ name: user.displayName, color: user.avatarColor }} />
        <Link href={`/g/${slug}/perfiles`} className="link-more">← Todos los perfiles</Link>
        <Flash e={q.e} m={q.m} />
        <header className={s.heading}>
          <p className={s.eyebrow}>Archivo de gustos · {ctx.name}</p>
          <h1 className="display-m">La historia de {member.name}</h1>
          <p>Una fotografía de sus opiniones cuando ocurrieron, no un veredicto sobre quién es. Cada puntuación original queda intacta.</p>
        </header>
        <div className={s.stats}>
          <div><strong>{entries.length}</strong><span>{entries.length === 1 ? "disco reseñado" : "discos reseñados"}</span></div>
          <div><strong>{profile.mean === null ? "—" : score(Math.round(profile.mean * 10) / 10)}</strong><span>media personal histórica</span></div>
          <div><strong>{profile.lowest === null ? "—" : `${score(profile.lowest)}–${score(profile.highest!)}`}</strong><span>rango de notas</span></div>
        </div>
        {entries.length === 0 ? (
          <section className="panel stack-s"><h2>La historia todavía está por escribirse</h2><p>Aparecerán aquí las reseñas originales después de cada revelación.</p></section>
        ) : (
          <>
            <section className="stack-s" aria-labelledby="timeline-h">
              <h2 id="timeline-h" className={s.sectionTitle}>Su recorrido</h2>
              <p className="small muted">Orden cronológico, de izquierda a derecha. Toca cada disco para abrir la reseña completa. La altura representa la puntuación, no el valor artístico del álbum.</p>
              <div className={s.timeline} role="list" aria-label="Notas originales por disco">
                {entries.map((e) => (
                  <Link key={e.cycleId} role="listitem" href={`/g/${slug}/archive/${e.cycleId}`} className={s.timelineItem} aria-label={`${e.albumTitle} de ${e.artist}, nota ${score(e.rating)} de 10, ciclo ${e.ordinal}`}>
                    <span className={s.timelineScore}>{score(e.rating)}</span>
                    <span className={s.track}><span className={s.fill} style={{ height: `${e.rating * 10}%` }} /></span>
                    <span className={s.timelineAlbum}>{e.albumTitle}</span>
                    <span className={s.timelineDate}>#{e.ordinal}</span>
                  </Link>
                ))}
              </div>
            </section>
            <section className="stack-s" id="evolucion-oido" aria-labelledby="oido-h">
              <p className={s.eyebrow}>El Rajao · Lectura longitudinal</p>
              <h2 id="oido-h" className={s.sectionTitle}>Lo que se repite. Lo que cambia.</h2>
              {!reading ? (
                <div className="panel stack-s">
                  <p>El Rajao puede comparar argumentos de distintas semanas con citas exactas, sin inventar una evolución a partir de las notas.</p>
                  {entries.length < 2 ? <p className="small muted">Se necesitan al menos dos reseñas reveladas.</p>
                    : aiEnabled() ? (
                    <form action={generateTrajectoryAction.bind(null, slug, memberId)}><button className="btn big" type="submit">Leer su evolución</button></form>
                    ) : <p className="small muted">Disponible cuando configures OpenAI. Los discos y las notas ya se pueden consultar sin IA.</p>}
                </div>
              ) : (
                <>
                  <p className="small muted">Basado en {reading.analyzed} de {reading.total} reseñas originales (hasta las 16 más recientes). {reading.truncated > 0 ? `Se resumieron fragmentos de ${reading.truncated} textos largos.` : ""} Son interpretaciones, no rasgos permanentes.</p>
                  {reading.observations.length === 0 ? <p className="panel">El Rajao no encontró suficiente evidencia textual para afirmar una evolución. Eso también es un resultado válido.</p> : (
                    <div className={s.observations}>
                      {reading.observations.map((o, i) => (
                        <article className={s.observation} key={i}>
                          <span className={s.observationNum}>{String(i + 1).padStart(2, "0")}</span>
                          <h3>{o.title}</h3>
                          <p>{o.interpretation}</p>
                          <div className={s.evidence}>
                            {o.evidence.map((ev) => <blockquote key={ev.cycleId}>
                              <p>“{ev.quote}”</p>
                              <Link href={`/g/${slug}/archive/${ev.cycleId}`}>Leer reseña de {ev.albumTitle} ↗</Link>
                            </blockquote>)}
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>
            <section className="stack-s" aria-labelledby="history-h">
              <h2 id="history-h" className={s.sectionTitle}>Disco por disco</h2>
              <div className={s.albumList}>
                {latestFirst.map((e) => (
                  <Link key={e.cycleId} href={`/g/${slug}/archive/${e.cycleId}`} className={s.albumItem}>
                    {e.coverUrl ? <img src={e.coverUrl} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className={s.albumFallback} aria-hidden="true">♫</span>}
                    <span className={s.albumText}><strong>{e.albumTitle}</strong><small>{e.artist} · {date(e.revealedAt)} · Ciclo {e.ordinal}</small>{e.body.trim() && <span className={s.albumExcerpt}>{e.body.trim().slice(0, 160)}{e.body.trim().length > 160 ? "…" : ""}</span>}</span>
                    <span className={s.albumScore}>{score(e.rating)}</span>
                  </Link>
                ))}
              </div>
            </section>
          </>
        )}
        <p className="small muted">Las reevaluaciones posteriores y las reseñas tardías no cambian esta cronología histórica. Cada grupo tiene su propia historia.</p>
      </main>
    </div>
  );
}
