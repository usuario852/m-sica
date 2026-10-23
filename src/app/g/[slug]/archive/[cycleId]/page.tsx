import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { getRevealPayload, getRevealedReviews } from "@/lib/domain/reveal";
import { DomainError } from "@/lib/domain/errors";
import { schemeVars, labelColor } from "@/lib/scheme";
import Recolor from "@/components/rx/Recolor";
import Rajao, { defaultFace } from "@/components/rx/Rajao";
import { RxCover } from "@/components/rx/Bits";
import { Ic } from "@/components/rx/Ic";
import { addReevaluationAction, correctImportedRatingAction, correctHistoricalPickerAction, assignOrphanReviewAction, commentAction, lateReviewAction, reactAction, reassignReviewAction, updateAlbumCoverAction } from "@/app/actions";
import { listMembers, canReadRevealedCycle } from "@/lib/domain/groups";
import { getDraft } from "@/lib/domain/importer";
import { normKey } from "@/lib/domain/cycles";
import ShareText from "@/components/ShareText";
import { aiEnabled } from "@/lib/ai/budget";
import { getWaMessage, waMessage, aiInBackground, aiFailure } from "@/lib/ai/oido";
import { after } from "next/server";
import { moodsFor, moodsInBackground } from "@/lib/ai/moods";
import AutoRefresh from "@/components/AutoRefresh";
import ScorePicker from "@/components/ScorePicker";
import TopPicker from "@/components/TopPicker";
import { fixText } from "@/lib/text";
import ReviewReadingPanel from "@/components/ReviewReadingPanel";
import { getReviewReading } from "@/lib/ai/reviewReading";
import { ratingCorrections } from "@/lib/domain/reviews";

export const metadata = { title: "Álbum revelado" };
export const maxDuration = 120; // Análisis de reseñas bajo demanda; sujeto a los límites del proveedor de hosting.
// Las reacciones se guardan con los valores históricos de la base, pero se muestran como texto.
const REACTIONS: [string, string][] = [["❤️", "Coincido"], ["👎", "Ni loco"], ["🔥", "Buenísima"]];
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const f2 = (n: number) => n.toFixed(2);

export default async function Detail({ params, searchParams }: { params: Promise<{ slug: string; cycleId: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug, cycleId } = await params;
  const q = await searchParams;
  const { user, ctx } = await requireGroup(slug);
  if (!/^[0-9a-f-]{36}$/i.test(cycleId)) redirect(`/g/${slug}/archive`);
  const db = await getDb();
  const same = await db.query<any>(`SELECT album_id, picker_id FROM cycles WHERE id=$1 AND group_id=$2`, [cycleId, ctx.groupId]);
  if (!same[0] || !(await canReadRevealedCycle(db,ctx.groupId,user.id,cycleId))) redirect(`/g/${slug}/archive`);
  let payload, full;
  try {
    payload = await getRevealPayload(db, user.id, cycleId);
    full = await getRevealedReviews(db, user.id, cycleId);
  } catch (e) {
    if (e instanceof DomainError) redirect(`/g/${slug}?e=${encodeURIComponent("Ese álbum aún no se reveló.")}`);
    throw e;
  }
  const isOwner = ctx.role === "owner";
  const corrections = await ratingCorrections(db, cycleId);
  const correctionsFor = (uid: string) => corrections.filter((x) => x.userId === uid);
  const moods = await moodsFor(db, cycleId);
  after(() => moodsInBackground(db, user.id, ctx.groupId, cycleId));
  const canEditCover = isOwner || same[0]?.picker_id === user.id;
  const members = isOwner ? await db.query<{ user_id: string; display_name: string }>(
    `SELECT DISTINCT m.user_id, u.display_name FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.group_id=$1 ORDER BY u.display_name`,
    [ctx.groupId],
  ) : [];
  const draft = isOwner ? await getDraft(db, ctx.groupId) : null;
  const draftC = draft ? draft.cycles.find((x) => normKey(x.title) === normKey(payload.album.title) && normKey(x.artist) === normKey(payload.album.artist)) : null;
  const existingReviewTexts = new Set(full.reviews.map((r: any) => r.body.trim()));
  const orphans = draft && draftC ? draftC.reviews.filter((r) => r.include && !draft.mapping[r.who] && !existingReviewTexts.has(r.text.trim()) && r.text.trim()) : [];
  let wa = await getWaMessage(db, cycleId);
  if (!wa) {
    try {
      wa = await waMessage(db, user.id, cycleId);
    } catch {
      wa = null;
    }
  }
  const waFail = !wa && aiEnabled() ? await aiFailure(db, `wa:${cycleId}`) : null;
  const reading = await getReviewReading(db, user.id, cycleId);
  const mineDone = full.reviews.some((r: any) => r.user_id === user.id);
  const albRow = (await db.query<any>(`SELECT tracklist FROM albums WHERE id=$1`, [same[0].album_id]))[0];
  const lateTracks: string[] = Array.isArray(albRow?.tracklist) ? albRow.tracklist.map((t: any) => fixText(String(t.title ?? ""))).filter(Boolean) : [];
  const reactionsFor = (uid: string) => full.reactions.filter((r: any) => r.review_user_id === uid);
  const pk = payload.picker;
  // ---- El club primero: la nota de cada uno, el consenso y las canciones que más se repitieron ----
  const rated = full.reviews.filter((r: any) => !r.late && r.rating != null).map((r: any) => ({ id: r.user_id as string, name: r.display_name as string, color: r.avatar_color as string, v: Number(r.rating), top: (Array.isArray(r.top) && r.top.length ? r.top : r.fav_track ? [r.fav_track] : []) as string[] }))
    .sort((x: any, y: any) => y.v - x.v);
  const avg2 = rated.length ? rated.reduce((a: number, r: any) => a + r.v, 0) / rated.length : null;
  const songCount = new Map<string, number>();
  for (const r of rated) for (const t of r.top) songCount.set(t, (songCount.get(t) ?? 0) + 1);
  const songs = [...songCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const hi = rated[0], lo = rated[rated.length - 1];
  const tone = avg2 == null ? "" : avg2 >= 8 ? "Les gustó a todos" : avg2 >= 7 ? "Gustó, pero sin locura" : avg2 >= 5.5 ? "Dividió al club" : "No convenció";
  const consensus = reading && (reading.shared.length || reading.contrasts.length)
    ? [reading.shared[0] ? `Coincidieron en esto: ${reading.shared[0].theme}.` : "", reading.contrasts[0] ? `Donde chocaron: ${reading.contrasts[0].question}` : ""].filter(Boolean).join(" ")
    : rated.length >= 2 && avg2 != null
      ? `${tone}: ${f2(avg2)} de promedio. ${hi.v - lo.v <= 1 ? "Hubo bastante acuerdo" : "Las notas se separaron"}; ${hi.name} fue el más generoso con ${fmt(hi.v)} y ${lo.name} el más duro con ${fmt(lo.v)}.${songs[0] ? ` La canción que más se repitió en los tops fue ${songs[0][0]}, en ${songs[0][1]} de ${rated.length}.` : ""}`
      : null;
  const consensusFace = avg2 == null ? "pensando" : avg2 >= 8 ? "emocionado" : avg2 < 6.5 ? "indignado" : "pensando";
  const yr = payload.album.releaseDate ? payload.album.releaseDate.slice(0, 4) : null;
  const label = labelColor(payload.album.palette, pk?.color ?? "#3A5BFF");
  return (
    <div className="rx-scope" style={schemeVars(payload.album.palette, pk?.color ?? "#3A5BFF")}>
      <Recolor palette={payload.album.palette} fallback={pk?.color ?? "#3A5BFF"} />
      <main className="rx-main push rx-form">
        <div className="topbar"><Link className="back press" href={`/g/${slug}/archive`}><Ic.back />Archivo</Link><span className="rpill">revelado</span></div>
        {(q.e || q.m) && <div className={`rflash ${q.e ? "err" : ""}`} role={q.e ? "alert" : "status"}>{q.e ?? q.m}</div>}
        <div className="past-hero"><RxCover url={payload.album.coverUrl} title={payload.album.title} priority /></div>
        <div className="past-ttl">
          <h1 className="disp">{payload.album.title}</h1>
          <p className="art">{payload.album.artist}</p>
          <p className="mt">{[yr, pk ? `la eligió ${pk.name}` : null].filter(Boolean).join(" · ")}</p>
        </div>
        <nav className="seg2" aria-label="Vista del disco">
          <Link href={`/g/${slug}/archive/${cycleId}`} aria-current="page">El club</Link>
          <Link href={`/g/${slug}/album/${same[0].album_id}?from=${cycleId}`}>Ficha técnica</Link>
        </nav>

        {avg2 != null && <div className="cp-avg"><b className="disp num">{f2(avg2)}</b><span>promedio del club<br />{rated.length} {rated.length === 1 ? "nota" : "notas"}</span></div>}
        <div className="cp-rows">
          {rated.map((r: any, i: number) => (
            <div className="cp-row" key={r.id}>
              <Rajao face={moods[r.id]?.face ?? defaultFace(r.id)} label={r.color} />
              <span className="cp-n"><b>{r.name}{r.id === user.id ? " · tú" : ""}</b><span>{moods[r.id]?.why ?? (r.top[0] ? `top 1: ${r.top[0]}` : "sin top")}</span></span>
              <span className="tr"><b style={{ ["--pc" as string]: r.color, width: `${r.v * 10}%`, animationDelay: `${0.15 + i * 0.08}s` } as React.CSSProperties} /></span>
              <span className="v disp num">{fmt(r.v)}</span>
            </div>
          ))}
        </div>
        {consensus && (
          <div className="cons glass">
            <Rajao face={consensusFace} label={label} />
            <div><small>Lo que opina el club, según El Rajao</small><p>{consensus}</p>{!reading && <span className="src">Resumen hecho con las notas y los tops.{aiEnabled() ? " Puedes pedirle que lea las reseñas completas más abajo." : ""}</span>}</div>
          </div>
        )}
        {songs.length > 0 && (
          <>
            <h3 className="h3">Las canciones del club</h3>
            <ul className="songs">{songs.map(([t, c]) => <li key={t}><span>{t}</span><span className="c" aria-label={`en ${c} de ${rated.length} tops`}>{rated.map((_: any, j: number) => <i key={j} className={j < c ? "on" : ""} />)}</span></li>)}</ul>
          </>
        )}
        <Link className="rcta press" href={`/g/${slug}/reveal/${cycleId}`} style={{ marginTop: 20 }}>Ver su rajada</Link>

        <h2 className="h2 disp">Lo que dijo cada uno</h2>
        {full.reviews.map((r: any) => (
          <article key={r.user_id} className="rv-card glass">
            <header>
              <Rajao face={moods[r.user_id]?.face ?? defaultFace(r.user_id)} label={r.avatar_color} />
              <b>{r.display_name}{r.late ? " · llegó después" : ""}</b>
              <span className="disp num">{fmt(Number(r.rating))}</span>
            </header>
            <p>{r.body}</p>
            {Array.isArray(r.top) && r.top.length > 0 ? <p className="tops">Top: {r.top.map((t: string, i: number) => `${i + 1}. ${t}`).join(" · ")}</p> : r.fav_track ? <p className="tops">Su tema: {r.fav_track}</p> : null}
            {correctionsFor(r.user_id).length > 0 && (
              <details className="tops"><summary>Nota corregida (antes {fmt(correctionsFor(r.user_id)[0].previous)})</summary>
                {correctionsFor(r.user_id).map((x, i) => <p key={i} className="tops">{fmt(x.previous)} → {fmt(x.corrected)} · {new Date(x.at).toLocaleDateString("es-PE", { timeZone: "America/Lima" })} · {x.by}: {x.reason}</p>)}
              </details>
            )}
            <div className="rchips" role="group" aria-label={`Reaccionar a la reseña de ${r.display_name}`} style={{ marginTop: 10 }}>
              {REACTIONS.map(([val, lab]) => {
                const n = reactionsFor(r.user_id).filter((x: any) => x.emoji === val).length;
                const mine = reactionsFor(r.user_id).some((x: any) => x.emoji === val && x.user_id === user.id);
                return <form key={val} action={reactAction.bind(null, slug, cycleId, r.user_id, val)}><button type="submit" aria-pressed={mine} style={mine ? { background: "var(--ink)", color: "var(--base)" } : undefined}>{lab}{n > 0 ? ` ${n}` : ""}</button></form>;
              })}
            </div>
            {isOwner && (
              <details style={{ marginTop: 10 }}>
                <summary className="tops" style={{ cursor: "pointer" }}>Opciones de admin</summary>
                {r.imported && !r.late && (
                  <form action={correctImportedRatingAction.bind(null, slug, cycleId, r.user_id)} style={{ display: "grid", gap: 8, marginTop: 8 }}>
                    <label htmlFor={`fix-${r.user_id}`}>Nota correcta (1 a 10, medios puntos)</label>
                    <input id={`fix-${r.user_id}`} name="rating" type="number" inputMode="decimal" min={1} max={10} step={0.5} required defaultValue={Number(r.rating)} style={{ maxWidth: 120 }} />
                    <label htmlFor={`fix-why-${r.user_id}`}>Motivo (queda en el historial)</label>
                    <input id={`fix-why-${r.user_id}`} name="reason" type="text" minLength={8} maxLength={500} required placeholder="Ej.: el chat decía 8.5/10, se importó 5" />
                    <button className="btn2 press" type="submit">Corregir nota</button>
                  </form>
                )}
                <form action={reassignReviewAction.bind(null, slug, cycleId, r.user_id)} style={{ display: "flex", gap: 8, marginTop: 10 }}>
                  <select name="toUserId" defaultValue="" required aria-label="Reasignar autor" style={{ flex: 1 }}>
                    <option value="" disabled>Reasignar autor a…</option>
                    {members.filter((m) => m.user_id !== r.user_id).map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
                  </select>
                  <button className="btn2 press" type="submit">Reasignar</button>
                </form>
              </details>
            )}
          </article>
        ))}

        {isOwner && orphans.length > 0 && (
          <section className="glass" style={{ padding: 14, marginTop: 14 }}>
            <h3 className="h3" style={{ marginTop: 0 }}>Reseñas de WhatsApp sin vincular ({orphans.length})</h3>
            <p className="muted">Estaban en el chat pero quien las escribió no tenía cuenta al importar.</p>
            {orphans.map((orp, i) => (
              <form key={i} action={assignOrphanReviewAction.bind(null, slug, cycleId)} style={{ display: "grid", gap: 8, marginTop: 10 }}>
                <b>{orp.who} · {orp.rating ? fmt(orp.rating) : "–"}</b>
                <p className="muted" style={{ whiteSpace: "pre-wrap", maxHeight: 120, overflow: "auto", margin: 0 }}>{orp.text}</p>
                <input type="hidden" name="body" value={orp.text} />
                <input type="hidden" name="rating" value={orp.rating ?? 0} />
                <input type="hidden" name="favTrack" value={orp.top[0] ?? ""} />
                <input type="hidden" name="top" value={JSON.stringify(orp.top)} />
                <div style={{ display: "flex", gap: 8 }}>
                  <select name="toUserId" required defaultValue="" aria-label="Asignar a" style={{ flex: 1 }}>
                    <option value="" disabled>Asignar a…</option>
                    {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
                  </select>
                  <button className="btn2 press" type="submit">Asignar</button>
                </div>
              </form>
            ))}
          </section>
        )}

        {!mineDone && (
          <details className="glass" style={{ padding: "14px 16px", marginTop: 18 }}>
            <summary style={{ fontWeight: 800, cursor: "pointer" }}>Te faltó tu reseña</summary>
            <p className="muted">Puedes dejarla ahora: entra con las demás, marcada como llegada después.</p>
            <form action={lateReviewAction.bind(null, slug, cycleId)} style={{ display: "grid", gap: 12 }}>
              <ScorePicker initial={null} color={user.avatarColor} />
              {lateTracks.length > 0 && <TopPicker tracks={lateTracks} initial={[]} />}
              <label htmlFor="late-body">Reseña</label>
              <textarea id="late-body" name="body" required maxLength={8000} />
              <button className="rcta press" type="submit">Agregar mi reseña</button>
            </form>
          </details>
        )}

        <h2 className="h2 disp">¿Te suena distinto ahora?</h2>
        <p className="sub">Tu nota original queda intacta; esto se suma como relectura.</p>
        {full.reevaluations.map((e: any, i: number) => <p key={i} className="muted"><b>{e.display_name}</b>: <span className="num">{fmt(Number(e.rating))}</span>{e.note ? `. ${e.note}` : ""}</p>)}
        <form action={addReevaluationAction.bind(null, slug, cycleId)} style={{ display: "flex", gap: 8, alignItems: "end", flexWrap: "wrap" }}>
          <div><label htmlFor="rating">Nota</label><select id="rating" name="rating">{Array.from({ length: 19 }, (_, i) => 10 - i * 0.5).map((n) => <option key={n} value={n}>{fmt(n)}</option>)}</select></div>
          <div style={{ flex: "1 1 180px" }}><label htmlFor="note">Por qué (opcional)</label><input id="note" name="note" type="text" maxLength={1000} style={{ width: "100%" }} /></div>
          <button className="btn2 press" type="submit">Añadir</button>
        </form>

        <h2 className="h2 disp">Comentarios</h2>
        {full.comments.length === 0 && <p className="muted">Nada todavía. Aquí queda lo que quieran guardar del chat.</p>}
        {full.comments.map((c: any) => <p key={c.id} style={{ margin: "6px 0" }}><b>{c.display_name}:</b> {c.body}</p>)}
        <form action={commentAction.bind(null, slug, cycleId)} style={{ display: "flex", gap: 8, alignItems: "end" }}>
          <div style={{ flex: 1 }}><label htmlFor="body">Escribe algo</label><input id="body" name="body" type="text" maxLength={1000} required style={{ width: "100%" }} /></div>
          <button className="btn2 press" type="submit">Publicar</button>
        </form>

        <details className="glass" style={{ padding: "14px 16px", marginTop: 24 }}>
          <summary style={{ fontWeight: 800, cursor: "pointer" }}>Entre líneas: la lectura completa del Rajao</summary>
          <ReviewReadingPanel slug={slug} cycleId={cycleId} data={reading} enabled={aiEnabled()} />
        </details>
        <details className="glass" style={{ padding: "14px 16px", marginTop: 10 }} id="wa">
          <summary style={{ fontWeight: 800, cursor: "pointer" }}>Texto para el grupo de WhatsApp</summary>
          <div style={{ marginTop: 10 }}>
            {wa ? <ShareText text={wa} /> : aiEnabled() ? (waFail ? <p className="muted">{waFail}</p> : <><p className="muted">El Rajao lo está escribiendo…</p><AutoRefresh /></>) : <p className="muted">Se activa con la clave de OpenAI.</p>}
          </div>
        </details>
        {(isOwner || canEditCover) && (
          <details className="glass" style={{ padding: "14px 16px", marginTop: 10 }}>
            <summary style={{ fontWeight: 800, cursor: "pointer" }}>Herramientas del disco</summary>
            {canEditCover && (
              <form action={updateAlbumCoverAction.bind(null, slug, same[0].album_id)} style={{ display: "grid", gap: 8, marginTop: 12 }}>
                <input type="hidden" name="back" value={`/g/${slug}/archive/${cycleId}`} />
                <label htmlFor="arch-cov-url">Portada (enlace directo a la imagen)</label>
                <input id="arch-cov-url" name="coverUrl" type="url" placeholder="https://ejemplo.com/portada.jpg" defaultValue={payload.album.coverUrl ?? ""} required />
                <button className="btn2 press" type="submit">Guardar portada</button>
              </form>
            )}
            {isOwner && (
              <form action={correctHistoricalPickerAction.bind(null, slug, cycleId)} style={{ display: "grid", gap: 8, marginTop: 16 }}>
                <label htmlFor="historic-picker">Quién lo recomendó de verdad</label>
                <select id="historic-picker" name="pickerId" defaultValue={same[0].picker_id} required>
                  {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
                </select>
                <label htmlFor="historic-picker-reason">Motivo (queda auditado)</label>
                <input id="historic-picker-reason" name="reason" minLength={5} maxLength={500} required placeholder="El enlace lo compartió esta persona en WhatsApp" />
                <button className="btn2 press" type="submit">Guardar</button>
              </form>
            )}
          </details>
        )}
      </main>
    </div>
  );
}
