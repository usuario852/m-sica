import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { getRevealPayload, getRevealedReviews } from "@/lib/domain/reveal";
import { DomainError } from "@/lib/domain/errors";
import { Cover, Flash } from "@/components/ui";
import { screenVars, screenColor } from "@/lib/albumTheme";
import ScreenTint from "@/components/ScreenTint";
import { personVars } from "@/lib/people";
import { addReevaluationAction, correctImportedRatingAction, correctHistoricalPickerAction, assignOrphanReviewAction, commentAction, lateReviewAction, reactAction, reassignReviewAction, updateAlbumCoverAction } from "@/app/actions";
import { listMembers, canReadRevealedCycle } from "@/lib/domain/groups";
import { getDraft } from "@/lib/domain/importer";
import { normKey } from "@/lib/domain/cycles";
import ShareText from "@/components/ShareText";
import { aiEnabled } from "@/lib/ai/budget";
import { getWaMessage, waMessage, aiInBackground, aiFailure } from "@/lib/ai/oido";
import { after } from "next/server";
import AutoRefresh from "@/components/AutoRefresh";
import ScorePicker from "@/components/ScorePicker";
import TopPicker from "@/components/TopPicker";
import { fixText } from "@/lib/text";
import ReviewReadingPanel from "@/components/ReviewReadingPanel";
import { getReviewReading } from "@/lib/ai/reviewReading";
import { ratingCorrections } from "@/lib/domain/reviews";
import { ServiceIcon } from "@/components/StreamingDock";
import OptimisticReactions from "@/components/OptimisticReactions";
import ShareAlbum from "@/components/ShareAlbum";
import PendingButton from "@/components/PendingButton";

export const metadata = { title: "Álbum revelado" };
export const maxDuration = 120; // Análisis de reseñas bajo demanda; sujeto a los límites del proveedor de hosting.
// Las reacciones se guardan con los valores históricos de la base, pero se muestran como texto.
const REACTIONS: [string, string][] = [["❤️", "Coincido"], ["👎", "Ni loco"], ["🔥", "Buenísima"]];
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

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
  const albRow = (await db.query<any>(`SELECT tracklist, ytm_url, alt_links FROM albums WHERE id=$1`, [same[0].album_id]))[0];
  const lateTracks: string[] = Array.isArray(albRow?.tracklist) ? albRow.tracklist.map((t: any) => fixText(String(t.title ?? ""))).filter(Boolean) : [];
  const reactionsFor = (uid: string) => full.reactions.filter((r: any) => r.review_user_id === uid);
  const pk = payload.picker;

  // Dinámicas del grupo: Duelo y Conexiones entre miembros
  const sortedReviews = [...full.reviews].filter((r: any) => !r.late).sort((a: any, b: any) => Number(b.rating) - Number(a.rating));
  const highest = sortedReviews[0];
  const lowest = sortedReviews[sortedReviews.length - 1];
  const spread = highest && lowest && sortedReviews.length >= 2 ? Number(highest.rating) - Number(lowest.rating) : 0;

  const favCounts = new Map<string, string[]>();
  for (const r of full.reviews) {
    const fav = r.fav_track?.trim();
    if (fav) {
      const list = favCounts.get(fav) ?? [];
      list.push(r.display_name);
      favCounts.set(fav, list);
    }
  }
  const topFav = [...favCounts.entries()].filter(([, names]) => names.length >= 2).sort((a, b) => b[1].length - a[1].length)[0];
  const { getPredictionResults } = await import("@/lib/domain/predictions");
  const predictionRes = await getPredictionResults(db, cycleId, payload.stats.mean);
  return (
    <div className="ground ground-page grain" style={screenVars(payload.album.palette, pk?.color ?? "#3A5BFF")}>
      <ScreenTint color={screenColor(payload.album.palette, pk?.color ?? "#3A5BFF")} />
      <main className="main stack" style={{ maxWidth: 820, paddingTop: "calc(16px + env(safe-area-inset-top))" }}>
        <Link className="link-more" href={`/g/${slug}/archive`}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ marginRight: 8 }}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>Archivo
        </Link>
        <Flash e={q.e} m={q.m} />
        <div className="row" style={{ gap: 16, alignItems: "flex-end", flexWrap: "nowrap" }}>
          <div style={{ width: "44%", maxWidth: 220, flex: "none", borderRadius: 24, overflow: "hidden", border: "2px solid var(--fg)", boxShadow: "0 18px 40px rgb(0 0 0 / .3)" }}><Cover url={payload.album.coverUrl} title={payload.album.title} /></div>
          <div>
            <p className="big-num" style={{ fontSize: "clamp(4.5rem, 24vw, 7rem)" }}>{fmt(payload.stats.mean)}</p>
            <p style={{ fontWeight: 600, marginTop: 8 }}>media del grupo, {payload.stats.votes} notas</p>
          </div>
        </div>
        <div>
          <h1 className="display-m">{payload.album.title}</h1>
          <p style={{ fontWeight: 600, fontSize: "1.1rem", marginTop: 8 }}>{payload.album.artist}{payload.album.releaseDate ? `, ${payload.album.releaseDate.slice(0, 4)}` : ""}.{pk ? ` Lo trajo ${pk.name}.` : ""}</p>
        </div>
        <div className="row" style={{ gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <Link className="btn big" href={`/g/${slug}/reveal/${cycleId}`} style={{ flex: "1 1 180px" }}>Ver la revelación</Link>
          <Link className="btn ghost big" href={`/g/${slug}/album/${same[0].album_id}`} style={{ flex: "1 1 140px" }}>Temas y ficha</Link>
          {albRow?.ytm_url && (
            <a className="btn ghost round streaming-btn" href={albRow.ytm_url} target="_blank" rel="noopener noreferrer" title="Escuchar en YouTube Music" aria-label="Escuchar en YouTube Music">
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>
            </a>
          )}
          {(albRow?.alt_links ?? []).map((l: any) => (
            <a key={l.url} className="btn ghost round streaming-btn" href={l.url} target="_blank" rel="noopener noreferrer" title={l.label || "Escuchar"} aria-label={l.label || "Escuchar"}>
              <ServiceIcon label={l.label || ""} url={l.url} size={20} />
            </a>
          ))}
        </div>

        {isOwner && (
          <details className="panel flat" style={{ marginTop: 8 }}>
            <summary style={{ fontWeight: 700, cursor: "pointer" }}>Corregir quién recomendó este álbum</summary>
            <form action={correctHistoricalPickerAction.bind(null, slug, cycleId)} className="stack-s" style={{ marginTop: 12 }}>
              <label htmlFor="historic-picker">Recomendador real</label>
              <select id="historic-picker" name="pickerId" defaultValue={same[0].picker_id} required>
                {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
              </select>
              <label htmlFor="historic-picker-reason">Motivo de la corrección</label>
              <input id="historic-picker-reason" name="reason" minLength={5} maxLength={500} required placeholder="El enlace lo compartió esta persona en WhatsApp" />
              <p className="small muted">Cambia la atribución y las estadísticas asociadas, pero no altera reseñas, notas ni la portada congelada de la revelación. El cambio queda auditado.</p>
              <button type="submit" className="btn small">Guardar atribución</button>
            </form>
          </details>
        )}
        {canEditCover && (
          <details className="panel flat" open={!payload.album.coverUrl} style={{ marginTop: 8 }}>
            <summary style={{ fontWeight: 700, cursor: "pointer" }}>
              {payload.album.coverUrl ? "Cambiar portada del álbum" : "🖼️ Colocar portada manualmente"}
            </summary>
            <form action={updateAlbumCoverAction.bind(null, slug, same[0].album_id)} className="stack-s" style={{ marginTop: 10 }}>
              <input type="hidden" name="back" value={`/g/${slug}/archive/${cycleId}`} />
              <label htmlFor="arch-cov-url" className="small" style={{ fontWeight: 600 }}>Enlace de la imagen (URL directa)</label>
              <div className="row" style={{ gap: 8 }}>
                <input id="arch-cov-url" name="coverUrl" type="url" placeholder="https://ejemplo.com/portada.jpg" defaultValue={payload.album.coverUrl ?? ""} required style={{ flex: 1 }} />
                <PendingButton className="btn small" pendingText="Guardando...">Guardar portada</PendingButton>
              </div>
              <p className="small muted" style={{ margin: 0 }}>Pega el link directo a una imagen (JPG, PNG o WebP). La paleta y los colores de la pantalla se recalcularán automáticamente.</p>
            </form>
          </details>
        )}

        <section id="wa" className="stack-s" aria-labelledby="wa-h">
          <h2 id="wa-h" style={{ fontSize: "1.4rem" }}>Para el grupo de WhatsApp</h2>
          {wa ? <ShareText text={wa} /> : aiEnabled() ? (waFail ? <p className="small">{waFail}</p> : <div className="oido-wait" aria-live="polite"><span className="dots3" aria-hidden="true"><i /><i /><i /></span><span>Oído está escribiendo el mensaje.</span><AutoRefresh /></div>) : null}
          <ShareAlbum
            slug={slug}
            albumId={same[0].album_id}
            albumTitle={payload.album.title}
            albumArtist={payload.album.artist}
            rating={payload.stats.mean}
            cycleId={cycleId}
          />
        </section>

        <ReviewReadingPanel slug={slug} cycleId={cycleId} data={reading} enabled={aiEnabled()} />
        {sortedReviews.length >= 2 && (
          <section className="panel flat stack-s" style={{ background: "rgba(255, 255, 255, 0.05)", borderRadius: 18, border: "1.5px solid rgb(255 255 255 / 0.12)", padding: "16px 20px" }}>
            <h2 style={{ fontSize: "1.2rem", letterSpacing: "-0.02em", margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
              ⚡ Dinámicas del Grupo
            </h2>
            <div className="row" style={{ gap: 12, marginTop: 8, flexWrap: "wrap" }}>
              {spread >= 1.5 && highest && lowest && (
                <div style={{ flex: "1 1 260px", background: "rgba(0, 0, 0, 0.25)", padding: "12px 14px", borderRadius: 12, border: "1px solid rgb(255 255 255 / 0.08)" }}>
                  <p className="small" style={{ fontWeight: 700, opacity: 0.8, margin: 0 }}>⚔️ El Duelo de Opiniones</p>
                  <p style={{ marginTop: 4, fontSize: "0.95rem" }}>
                    <strong>{highest.display_name}</strong> le puso <b>{fmt(Number(highest.rating))}</b> vs. <strong>{lowest.display_name}</strong> que le puso <b>{fmt(Number(lowest.rating))}</b>.
                  </p>
                  <p className="small muted" style={{ margin: "2px 0 0" }}>Brecha de {fmt(spread)} puntos entre ambos extremos.</p>
                </div>
              )}
              {topFav && (
                <div style={{ flex: "1 1 260px", background: "rgba(0, 0, 0, 0.25)", padding: "12px 14px", borderRadius: 12, border: "1px solid rgb(255 255 255 / 0.08)" }}>
                  <p className="small" style={{ fontWeight: 700, opacity: 0.8, margin: 0 }}>🤝 Punto de Encuentro</p>
                  <p style={{ marginTop: 4, fontSize: "0.95rem" }}>
                    Coincidieron en el tema favorito: «<b>{topFav[0]}</b>».
                  </p>
                  <p className="small muted" style={{ margin: "2px 0 0" }}>Elegido por {topFav[1].join(" y ")}.</p>
                </div>
              )}
              {spread < 1.0 && sortedReviews.length >= 3 && (
                <div style={{ flex: "1 1 260px", background: "rgba(0, 0, 0, 0.25)", padding: "12px 14px", borderRadius: 12, border: "1px solid rgb(255 255 255 / 0.08)" }}>
                  <p className="small" style={{ fontWeight: 700, opacity: 0.8, margin: 0 }}>🕊️ Gran Consenso</p>
                  <p style={{ marginTop: 4, fontSize: "0.95rem" }}>
                    Casi unánimes: todos puntuaron dentro de un margen estrecho de {fmt(spread)} puntos.
                  </p>
                </div>
              )}
              {predictionRes.winner && (
                <div style={{ flex: "1 1 260px", background: "rgba(0, 0, 0, 0.25)", padding: "12px 14px", borderRadius: 12, border: "1px solid rgb(255 255 255 / 0.08)" }}>
                  <p className="small" style={{ fontWeight: 700, opacity: 0.8, margin: 0 }}>🏆 Oído de Oro (Pronóstico)</p>
                  <p style={{ marginTop: 4, fontSize: "0.95rem" }}>
                    <strong>{predictionRes.winner.name}</strong> predijo <b>{fmt(predictionRes.winner.guess)}</b> (media real: <b>{fmt(payload.stats.mean)}</b>).
                  </p>
                  <p className="small muted" style={{ margin: "2px 0 0" }}>Margen de apenas {fmt(predictionRes.winner.diff)} puntos.</p>
                </div>
              )}
            </div>
          </section>
        )}

        <section aria-labelledby="rev" className="stack">
          <h2 id="rev" style={{ fontSize: "1.8rem", letterSpacing: "-0.035em" }}>Lo que dijo cada uno</h2>
          <div className="review-grid">
            {full.reviews.map((r: any) => (
              <article key={r.user_id} className="review-block" style={personVars(r.avatar_color)}>
                <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
                  <strong style={{ fontSize: "1.2rem" }}>{r.display_name}</strong>
                  <span className="big-num" style={{ fontSize: "3rem" }}>{fmt(Number(r.rating))}</span>
                </div>
                {Array.isArray(r.top) && r.top.length > 0 ? (
                  <ol className="mini-top">{r.top.map((t: string, i: number) => <li key={t}><b>{i + 1}</b> {t}</li>)}</ol>
                ) : r.fav_track ? <p className="small" style={{ fontWeight: 700 }}>Su tema: {r.fav_track}</p> : null}
                {r.late && <p className="small" style={{ fontWeight: 700 }}>Llegó después de la revelación</p>}
                {correctionsFor(r.user_id).length > 0 && (
                  <details className="small" style={{ opacity: 0.8 }}>
                    <summary style={{ cursor: "pointer" }}>Nota corregida (antes {fmt(correctionsFor(r.user_id)[0].previous)})</summary>
                    {correctionsFor(r.user_id).map((x, i) => (
                      <p key={i} style={{ margin: "4px 0" }}>{fmt(x.previous)} → {fmt(x.corrected)} · {new Date(x.at).toLocaleDateString("es-PE", { timeZone: "America/Lima" })} · {x.by}: {x.reason}</p>
                    ))}
                  </details>
                )}
                {r.quote && (
                  <blockquote
                    style={{
                      margin: "8px 0 10px",
                      padding: "8px 12px",
                      borderRadius: 12,
                      background: "rgba(255, 255, 255, 0.05)",
                      borderLeft: "3.5px solid var(--me, var(--accent))",
                      fontSize: "1rem",
                      fontStyle: "italic",
                      fontWeight: 600,
                      lineHeight: 1.45,
                    }}
                  >
                    “{r.quote}”
                  </blockquote>
                )}
                <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontWeight: 500, lineHeight: 1.5 }}>{r.body}</p>
                <OptimisticReactions
                  slug={slug}
                  cycleId={cycleId}
                  reviewUserId={r.user_id}
                  reviewerName={r.display_name}
                  currentUserId={user.id}
                  initialReactions={reactionsFor(r.user_id)}
                  reactionsConfig={REACTIONS}
                />
                {isOwner && r.imported && !r.late && (
                  <details style={{ marginTop: 8, fontSize: "0.85rem" }}>
                    <summary style={{ cursor: "pointer", color: "inherit", opacity: 0.8 }}>Corregir nota importada</summary>
                    <form action={correctImportedRatingAction.bind(null, slug, cycleId, r.user_id)} className="stack-s" style={{ marginTop: 6 }}>
                      <label htmlFor={`fix-${r.user_id}`}>Nota correcta (1–10, medios puntos)</label>
                      <input id={`fix-${r.user_id}`} name="rating" type="number" inputMode="decimal" min={1} max={10} step={0.5} required defaultValue={Number(r.rating)} style={{ maxWidth: 120 }} />
                      <label htmlFor={`fix-why-${r.user_id}`}>Motivo (queda en el historial)</label>
                      <input id={`fix-why-${r.user_id}`} name="reason" type="text" minLength={8} maxLength={500} required placeholder="Ej.: el chat decía 8.5/10, se importó 5" />
                      <p className="small muted" style={{ margin: 0 }}>El texto de la reseña no cambia. Se recalculan media, rankings y Wrapped, y se muestra un aviso de corrección.</p>
                      <button className="btn small" type="submit" style={{ alignSelf: "flex-start" }}>Corregir nota</button>
                    </form>
                  </details>
                )}
                {isOwner && (
                  <details style={{ marginTop: 8, fontSize: "0.85rem" }}>
                    <summary style={{ cursor: "pointer", color: "inherit", opacity: 0.8 }}>Reasignar autor de esta reseña</summary>
                    <form action={reassignReviewAction.bind(null, slug, cycleId, r.user_id)} className="row" style={{ gap: 6, marginTop: 6, alignItems: "center" }}>
                      <select name="toUserId" defaultValue="" required style={{ fontSize: "0.85rem", padding: "4px 8px" }}>
                        <option value="" disabled>Elegir miembro...</option>
                        {members.filter((m) => m.user_id !== r.user_id).map((m) => (
                          <option key={m.user_id} value={m.user_id}>{m.display_name}</option>
                        ))}
                      </select>
                      <PendingButton className="btn small" pendingText="Reasignando..." style={{ padding: "4px 10px" }}>Reasignar</PendingButton>
                    </form>
                  </details>
                )}
              </article>
            ))}
          </div>

          {isOwner && orphans.length > 0 && (
            <section className="panel stack-s" style={{ background: "rgba(255, 190, 11, 0.08)", border: "1px solid rgba(255, 190, 11, 0.3)", borderRadius: 12, padding: "14px 18px", marginTop: 12 }}>
              <h3 style={{ fontSize: "1.1rem", fontWeight: 700, margin: 0 }}>Reseñas de WhatsApp pendientes de vincular ({orphans.length})</h3>
              <p className="small muted" style={{ margin: 0 }}>Estas reseñas estaban en el chat pero quien las escribió no tenía cuenta registrada al importar. Asígnalas ahora a su miembro correspondiente:</p>
              {orphans.map((orp, i) => (
                <div key={i} className="card stack-s" style={{ padding: "10px 14px", marginTop: 6, background: "rgba(0,0,0,0.15)" }}>
                  <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
                    <strong>{orp.who} (en WhatsApp)</strong>
                    <span className="big-num" style={{ fontSize: "1.4rem" }}>{orp.rating ? fmt(orp.rating) : "–"}</span>
                  </div>
                  <p className="small" style={{ whiteSpace: "pre-wrap", maxHeight: 120, overflow: "auto" }}>{orp.text}</p>
                  <form action={assignOrphanReviewAction.bind(null, slug, cycleId)} className="row" style={{ gap: 8, alignItems: "center", marginTop: 4 }}>
                    <input type="hidden" name="body" value={orp.text} />
                    <input type="hidden" name="rating" value={orp.rating ?? 0} />
                    <input type="hidden" name="favTrack" value={orp.top[0] ?? ""} />
                    <input type="hidden" name="top" value={JSON.stringify(orp.top)} />
                    <select name="toUserId" required defaultValue="" style={{ flex: "1 1 180px", padding: "6px 10px", fontSize: "0.9rem" }}>
                      <option value="" disabled>Asignar a este miembro...</option>
                      {members.map((m) => (
                        <option key={m.user_id} value={m.user_id}>{m.display_name}</option>
                      ))}
                    </select>
                    <PendingButton className="btn small" pendingText="Asignando...">Asignar reseña</PendingButton>
                  </form>
                </div>
              ))}
            </section>
          )}
        </section>

        {!mineDone && (
          <section className="panel stack" aria-labelledby="late-h">
            <h2 id="late-h">Te faltó tu reseña</h2>
            <p className="small">Puedes dejarla ahora: entra al archivo y a las notas con las demás, marcada como llegada después.</p>
            <form action={lateReviewAction.bind(null, slug, cycleId)} className="stack">
              <ScorePicker initial={null} color={user.avatarColor} />
              {lateTracks.length > 0 && <TopPicker tracks={lateTracks} initial={[]} />}
              <div><label htmlFor="late-body" style={{ fontWeight: 700 }}>Reseña</label><textarea id="late-body" name="body" required maxLength={8000} style={{ minHeight: 120 }} /></div>
              <PendingButton className="btn big" pendingText="Agregando reseña...">Agregar mi reseña</PendingButton>
            </form>
          </section>
        )}

        <section className="panel stack" aria-labelledby="reev">
          <h2 id="reev">¿Te suena distinto ahora?</h2>
          <p className="small">Tu nota original queda intacta; esto se suma como relectura.</p>
          {full.reevaluations.map((e: any, i: number) => (
            <p key={i}><strong>{e.display_name}</strong>: <span className="num">{fmt(Number(e.rating))}</span>{e.note ? `. ${e.note}` : ""}</p>
          ))}
          <form action={addReevaluationAction.bind(null, slug, cycleId)} className="row" style={{ alignItems: "end" }}>
            <div style={{ width: 110 }}><label htmlFor="rating">Nota</label><select id="rating" name="rating">{Array.from({ length: 19 }, (_, i) => 10 - i * 0.5).map((n) => <option key={n} value={n}>{fmt(n)}</option>)}</select></div>
            <div style={{ flex: "1 1 220px" }}><label htmlFor="note">Por qué (opcional)</label><input id="note" name="note" type="text" maxLength={1000} /></div>
            <PendingButton className="btn" pendingText="Añadiendo...">Añadir</PendingButton>
          </form>
        </section>

        <section className="panel flat stack" aria-labelledby="com">
          <h2 id="com">Comentarios</h2>
          {full.comments.length === 0 && <p>Nada todavía. La charla sigue en WhatsApp; aquí queda lo que quieran guardar.</p>}
          {full.comments.map((c: any) => <p key={c.id}><strong>{c.display_name}:</strong> {c.body}</p>)}
          <form action={commentAction.bind(null, slug, cycleId)} className="row" style={{ alignItems: "end" }}>
            <div style={{ flex: "1 1 240px" }}><label htmlFor="body">Escribe algo</label><input id="body" name="body" type="text" maxLength={1000} required /></div>
            <PendingButton className="btn" pendingText="Publicando...">Publicar</PendingButton>
          </form>
        </section>
      </main>
    </div>
  );
}
