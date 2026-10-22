import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { listMembers } from "@/lib/domain/groups";
import { getDraft } from "@/lib/domain/importer";
import { aiEnabled } from "@/lib/ai/budget";
import { Flash } from "@/components/ui";
import ImportUpload from "@/components/ImportUpload";
import PendingButton from "@/components/PendingButton";
import ConfirmButton from "@/components/ConfirmButton";
import { importApproveAction, importDiscardAction, importEditAction, importMappingAction, importLinkEvidenceAction } from "@/app/actions";

export const metadata = { title: "Importar el chat" };
const f1 = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));

export default async function ImportPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug } = await params;
  const q = await searchParams;
  const { ctx } = await requireGroup(slug);
  if (ctx.role !== "owner") redirect(`/g/${slug}/members`);
  const db = await getDb();
  const draft = await getDraft(db, ctx.groupId);
  const members = await listMembers(db, ctx.groupId);
  const nameOf = (id: string | null | undefined) => members.find((m) => m.user_id === id)?.display_name ?? null;
  return (
    <div className="ground-page grain">
      <main className="main stack" style={{ maxWidth: 820, paddingTop: "calc(16px + env(safe-area-inset-top))" }}>
        <Link className="link-more" href={`/g/${slug}/members`}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ marginRight: 8 }}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>Grupo
        </Link>
        <h1 className="display-m">Traer el historial del chat</h1>
        <Flash e={q.e} m={q.m} />
        {!draft ? (
          <section className="stack">
            <ol className="stack-s" style={{ paddingLeft: 20, margin: 0, fontSize: "1.05rem" }}>
              <li>En WhatsApp, abre el grupo, toca su nombre y elige <strong>Exportar chat</strong> (puede ser sin archivos).</li>
              <li>Guarda el zip y súbelo aquí.</li>
              <li>Oído lee solo los mensajes de música y arma las semanas. Tú revisas y apruebas cada disco.</li>
            </ol>
            <p className="small">La lectura inicial ocurre en tu dispositivo. Seleccionarás qué mensajes musicales enviar y confirmarás que el grupo autoriza este procesamiento. Los demás mensajes no se suben en este flujo. Las notas se normalizan a medios puntos.</p>
            {aiEnabled() ? <ImportUpload slug={slug} /> : <p className="panel flat">Falta la clave de OpenAI en Vercel para leer el chat.</p>}
          </section>
        ) : (
          <>
            <section className="panel stack" aria-labelledby="map-h">
              <h2 id="map-h">¿Quién es quién?</h2>
              <p className="small">Elige la cuenta de cada nombre del chat. Si alguien todavía no tiene cuenta, déjalo vacío: sus reseñas se agregan cuando se registre y vuelvas a importar ese disco.</p>
              <form action={importMappingAction.bind(null, slug)} className="stack-s">
                {draft.people.map((p) => (
                  <div key={p.name} className="row" style={{ flexWrap: "nowrap" }}>
                    <label htmlFor={`m-${p.name}`} style={{ flex: "1 1 40%", margin: 0 }}>{p.name}<span className="small" style={{ display: "block", fontWeight: 400 }}>{p.messages} mensajes</span></label>
                    <select id={`m-${p.name}`} name={`map:${p.name}`} defaultValue={draft.mapping[p.name] ?? ""} style={{ flex: "1 1 60%" }}>
                      <option value="">Sin cuenta todavía</option>
                      {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
                    </select>
                  </div>
                ))}
                <PendingButton className="btn" pendingText="Guardando...">Guardar</PendingButton>
              </form>
            </section>

            {(() => {
              const approvedCount = draft.cycles.filter((c) => c.status === "imported").length;
              const totalCount = draft.cycles.length;
              const pendingCount = draft.cycles.filter((c) => c.status !== "imported" && c.status !== "skipped").length;
              return (
                <div
                  className="card row"
                  style={{
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "12px 18px",
                    borderRadius: 14,
                    background: "rgba(255, 255, 255, 0.04)",
                    border: "1px solid rgba(255, 255, 255, 0.1)",
                    margin: "12px 0 6px",
                  }}
                >
                  <span style={{ fontWeight: 700, fontSize: "0.95rem" }}>
                    📊 Progreso de importación: {approvedCount} de {totalCount} semanas aprobadas
                  </span>
                  <span
                    style={{
                      background: pendingCount === 0 ? "rgba(16, 185, 129, 0.2)" : "rgba(58, 91, 255, 0.2)",
                      color: pendingCount === 0 ? "#10b981" : "#818cf8",
                      fontSize: "0.8rem",
                      padding: "4px 10px",
                      borderRadius: 12,
                      fontWeight: 700,
                    }}
                  >
                    {pendingCount === 0 ? "✓ Todo aprobado" : `${pendingCount} pendientes`}
                  </span>
                </div>
              );
            })()}
            <p style={{ fontWeight: 600 }}>{draft.cycles.length} semanas encontradas. Revisa cada una y aprueba.</p>
            {draft.diagnostics && <p className="small muted" role="status">Cobertura de Oído: {draft.diagnostics.analyzedMessages} de {draft.diagnostics.totalMessages} mensajes enviados; {draft.diagnostics.linkCount} enlaces de álbum; {draft.diagnostics.linkedRatings} referencias de nota citadas frente a {draft.diagnostics.possibleRatings} mensajes con posible nota en el chat completo. {draft.diagnostics.truncatedMessages > 0 ? `${draft.diagnostics.truncatedMessages} mensajes largos fueron recortados para el análisis.` : ""} Si faltan notas, revisa los mensajes originales antes de aprobar: Oído puede omitirlos.</p>}
            {((draft.unresolvedEvidence?.length ?? 0) > 0 || (draft.unresolvedRemaining ?? 0) > 0) && (
              <section className="panel stack" aria-labelledby="unresolved-h">
                <h2 id="unresolved-h">Mensajes pendientes de vincular</h2>
                <p className="small">Oído encontró mensajes seleccionados que podrían contener notas o dudas, pero no los vinculó con seguridad a una reseña. No se importarán automáticamente. Revisa la evidencia y corrige la semana correspondiente antes de aprobarla.</p>
                <details>
                  <summary>Ver evidencias pendientes ({(draft.unresolvedEvidence?.length ?? 0) + (draft.unresolvedRemaining ?? 0)})</summary>
                  {(draft.unresolvedEvidence ?? []).map((m) => (
                    <article key={m.id} style={{ padding: "12px 0", borderBottom: "1px solid var(--line, #7773)" }}>
                      <strong>{m.who}</strong> <span className="small">{m.at} · mensaje #{m.id}</span>
                      <p className="small">{m.reason === "second_pass_flag" ? "Observación de la segunda revisión" : "Posible nota sin vincular"}{m.possibleRating !== null ? ` · ${m.possibleRating}/10` : ""}</p>
                      {m.detail && <p className="small">{m.detail}</p>}
                      <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{m.text}</p>
                      {m.possibleRating !== null && <form action={importLinkEvidenceAction.bind(null, slug)} className="stack-s" style={{ marginTop: 8 }}>
                        <input type="hidden" name="messageId" value={m.id} />
                        <label htmlFor={`link-${m.id}`}>Vincular a una reseña del mismo autor</label>
                        <select id={`link-${m.id}`} name="target" required defaultValue="" onChange={undefined}>
                          <option value="" disabled>Selecciona la reseña</option>
                          {draft.cycles.flatMap(c => c.reviews.map((r,i) => r.who === m.who && c.status !== "skipped" ? <option key={`${c.key}-${i}`} value={`${c.key}|${i}`}>{c.artist} — {c.title} · {r.who}</option> : null))}
                        </select>
                        <button className="btn ghost small" type="submit">Confirmar nota {m.possibleRating}/10</button>
                      </form>}
                    </article>
                  ))}
                  {(draft.unresolvedRemaining ?? 0) > 0 && <p className="small" role="alert">Hay {draft.unresolvedRemaining} evidencias adicionales fuera del límite de vista previa. Importa un periodo más corto para revisarlas.</p>}
                </details>
              </section>
            )}
            {draft.cycles.map((c) => (
              <section key={c.key} id={c.key} className={`panel stack import-c ${c.status}`} aria-label={`${c.title || "Sin título"} de ${c.artist || "artista desconocido"}`}>
                {c.isOpen && (
                  <div style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "rgba(58, 91, 255, 0.15)", color: "var(--accent, #3A5BFF)", padding: "4px 10px", borderRadius: 8, fontSize: "0.85rem", fontWeight: 700, width: "fit-content" }}>
                    <span style={{ width: 8, height: 8, borderRadius: "50%", background: "currentColor", display: "inline-block" }} />
                    Semana activa en curso (no cerrada)
                  </div>
                )}
                <form action={importEditAction.bind(null, slug, c.key)} className="stack-s">
                  <div className="row" style={{ alignItems: "end" }}>
                    <div style={{ flex: "2 1 200px" }}><label htmlFor={`t-${c.key}`}>Disco</label><input id={`t-${c.key}`} name="title" type="text" defaultValue={c.title} /></div>
                    <div style={{ flex: "2 1 160px" }}><label htmlFor={`a-${c.key}`}>Artista</label><input id={`a-${c.key}`} name="artist" type="text" defaultValue={c.artist} /></div>
                  </div>
                  <div className="row" style={{ alignItems: "end" }}>
                    <div style={{ flex: "1 1 140px" }}><label htmlFor={`d-${c.key}`}>Semana del</label><input id={`d-${c.key}`} name="date" type="date" defaultValue={c.date} /></div>
                    <div style={{ flex: "1 1 160px" }}><label htmlFor={`p-${c.key}`}>Lo trajo</label>
                      <select id={`p-${c.key}`} name="picker" defaultValue={c.picker}>{draft.people.map((p) => <option key={p.name} value={p.name}>{p.name}{nameOf(draft.mapping[p.name]) ? ` (${nameOf(draft.mapping[p.name])})` : ""}</option>)}</select>
                    </div>
                  </div>
                  <div><label htmlFor={`y-${c.key}`}>Enlace original (YouTube Music, Spotify, Apple Music, Deezer o Bandcamp)</label><input id={`y-${c.key}`} name="ytm" type="url" defaultValue={c.ytm ?? ""} placeholder="https://music.youtube.com/playlist?list=OLAK5uy_…" /></div>
                  <label style={{ display: "flex", alignItems: "center", gap: 10, margin: "8px 0 4px", cursor: "pointer", fontWeight: 600 }}>
                    <input type="checkbox" name="isOpen" defaultChecked={c.isOpen} style={{ width: 20, height: 20 }} />
                    <span>Esta semana aún no se ha cerrado en el club (importar como álbum activo en curso)</span>
                  </label>
                  <div className="stack-s">
                    {c.reviews.length === 0 && <p className="small">No encontré reseñas para esta semana.</p>}
                    {c.reviews.map((r, i) => (
                      <div key={i} className="import-r card" style={{ padding: "12px 14px", marginBottom: 8 }}>
                        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                          <input type="checkbox" name={`include:${i}`} defaultChecked={r.include} aria-label={`Incluir la reseña de ${r.who}`} style={{ width: 22, height: 22 }} />
                          <strong style={{ marginLeft: 4 }}>{r.who}</strong>
                          <span className="small" style={{ marginLeft: 4 }}>{nameOf(draft.mapping[r.who]) ?? "sin cuenta"}</span>
                          <input name={`rating:${i}`} type="text" inputMode="decimal" defaultValue={r.rating !== null ? f1(r.rating) : ""} placeholder="nota" aria-label={`Nota de ${r.who}`} className="import-rating" />
                        </div>
                        {r.text.length > 8000 && <p className="small" role="alert">Reseña de {r.text.length} caracteres: se conserva íntegra en el borrador, pero no se importará hasta disponer de soporte para textos largos.</p>}
                        {r.needsRatingReview && (r.ratingOptions?.length ?? 0) > 1 && <div className="stack-s" style={{ marginTop: 10 }}>
                          <label htmlFor={`choice-${c.key}-${i}`}>Nota ambigua: elige el mensaje original o deja pendiente</label>
                          {r.suggestedRatingMessageId != null && <p className="small">Sugerencia de Oído: {r.ratingOptions?.find(o => o.messageId === r.suggestedRatingMessageId)?.rating}/10 (mensaje #{r.suggestedRatingMessageId}). {r.suggestionReason} No se aplicará sin tu confirmación.</p>}
                          <select id={`choice-${c.key}-${i}`} name={`ratingChoice:${i}`} defaultValue="">
                            <option value="">Pendiente: no asignar nota</option>
                            {r.ratingOptions?.map(o => <option key={o.messageId} value={o.messageId}>{o.rating}/10 · {o.at} · mensaje #{o.messageId}{o.messageId === r.suggestedRatingMessageId ? " · sugerida" : ""}</option>)}
                            <option value="manual">Introducir nota manualmente en el campo superior</option>
                          </select>
                        </div>}
                        <details style={{ marginTop: 8 }}>
                          <summary>Ver mensajes originales de WhatsApp ({r.evidence?.length ?? 0})</summary>
                          {(r.evidence ?? []).map(m => <div key={m.id} style={{ padding: "8px 0", borderBottom: "1px solid var(--line, #7773)" }}>
                            <small>{m.at} · {m.who} · #{m.id}</small>
                            <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{m.text}</p>
                          </div>)}
                          {(r.evidence?.length ?? 0) === 0 && <p className="small">Esta versión no conserva mensajes fuente para esta reseña. Vuelve a analizar el chat para obtenerlos.</p>}
                          {(r.ratingOptions?.length ?? 0) > 1 && <div className="stack-s"><strong>Mensajes con posibles notas</strong>{r.ratingOptions?.map(o => <p key={o.messageId} style={{ whiteSpace: "pre-wrap" }}>{o.rating}/10 · {o.at} · #{o.messageId}: {o.text}</p>)}</div>}
                        </details>
                        <details style={{ marginTop: 8 }}>
                          <summary style={{ cursor: "pointer", fontSize: "0.85rem", opacity: 0.8 }}>Ver reseña</summary>
                          <div style={{ marginTop: 8 }}>
                            {r.ratingRaw && r.rating !== null && String(r.rating) !== r.ratingRaw.replace(",", ".") && <p className="small">En el chat puso {r.ratingRaw}; queda en {f1(r.rating)}.</p>}
                            {r.top.length > 0 && <p className="small"><strong>Top:</strong> {r.top.map((t, k) => `${k + 1}. ${t}`).join("  ")}</p>}
                            <label htmlFor={`text-${c.key}-${i}`}>Texto original de la reseña (inmutable; resumen de Oído separado)</label>
                            <textarea id={`text-${c.key}-${i}`} defaultValue={r.text} readOnly maxLength={8000} rows={6} style={{ width: "100%" }} />
                            <label htmlFor={`top-${c.key}-${i}`}>Top de canciones (separa con |)</label>
                            <input id={`top-${c.key}-${i}`} name={`top:${i}`} type="text" defaultValue={r.top.join(" | ")} />
                          </div>
                        </details>
                      </div>
                    ))}
                  </div>
                  <div className="row">
                    <PendingButton className="btn ghost small" pendingText="Guardando...">Guardar cambios</PendingButton>
                    {c.status !== "skipped" ? <PendingButton className="btn ghost small" name="skip" value="1" pendingText="Omitiendo...">No importar esta semana</PendingButton> : <PendingButton className="btn ghost small" name="restore" value="1" pendingText="Incluyendo...">Volver a incluir esta semana</PendingButton>}
                  </div>
                </form>
                {c.status !== "skipped" && <form action={importApproveAction.bind(null, slug, c.key)} className="stack-s">
                  <fieldset className="stack-s" style={{ border: "1px solid var(--fg)", borderRadius: 12, padding: 12 }}>
                    <legend style={{ padding: "0 5px", fontWeight: 700 }}>Qué hacer con las reseñas existentes</legend>
                    <label className="row" style={{ gap: 8, alignItems: "center" }}><input type="checkbox" name="addMissing" defaultChecked style={{ width: 22, height: 22 }} />Añadir reseñas que aún no existen</label>
                    <label className="row" style={{ gap: 8, alignItems: "center" }}><input type="checkbox" name="replaceImported" style={{ width: 22, height: 22 }} />Actualizar reseñas reconstruidas de WhatsApp (con copia de la versión anterior)</label>
                    <p className="small muted">Nunca sustituye una reseña escrita en Música ni reabre un Wrapped. Cada ciclo se aprueba por separado; si no quieres nuevos álbumes, no los apruebes.</p>
                  </fieldset>
                  <PendingButton className="btn big" pendingText="Importando">
                    {c.status === "imported" ? "Volver a importar según mis opciones" : c.isOpen ? "Aprobar como semana en curso" : "Aprobar esta semana"}
                  </PendingButton>
                </form>}
                {c.note && <p className="small" style={{ fontWeight: 700 }}>{c.note}</p>}
              </section>
            ))}
            <div className="row" style={{ gap: 10, marginTop: 10 }}>
              <form action={importDiscardAction.bind(null, slug)}>
                <ConfirmButton
                  className="btn ghost"
                  confirmMessage="¿Seguro que deseas descartar este borrador? Se perderán las revisiones hechas a este chat."
                >
                  Descartar y subir otro chat
                </ConfirmButton>
              </form>
              <p className="small muted">La importación nunca debería requerir borrar la historia existente. Corrige los conflictos álbum por álbum.</p>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
