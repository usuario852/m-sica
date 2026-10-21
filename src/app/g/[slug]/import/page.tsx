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
import { importApproveAction, importDiscardAction, importEditAction, importMappingAction, resetGroupHistoryAction } from "@/app/actions";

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
            <p className="small">El zip se abre en tu dispositivo: solo se envía el texto. A ChatGPT le llegan únicamente las recomendaciones, reseñas, notas y tops; el resto del chat no se guarda. Las notas con decimales se redondean al medio punto.</p>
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
            <p style={{ fontWeight: 600, margin: "6px 0 10px" }}>{draft.cycles.length} semanas encontradas. Revisa cada una y aprueba.</p>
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
                  <div><label htmlFor={`y-${c.key}`}>Enlace de YouTube Music</label><input id={`y-${c.key}`} name="ytm" type="url" defaultValue={c.ytm ?? ""} placeholder="https://music.youtube.com/playlist?list=OLAK5uy_…" /></div>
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
                        <details style={{ marginTop: 8 }}>
                          <summary style={{ cursor: "pointer", fontSize: "0.85rem", opacity: 0.8 }}>Ver reseña</summary>
                          <div style={{ marginTop: 8 }}>
                            {r.ratingRaw && r.rating !== null && String(r.rating) !== r.ratingRaw.replace(",", ".") && <p className="small">En el chat puso {r.ratingRaw}; queda en {f1(r.rating)}.</p>}
                            {r.top.length > 0 && <p className="small"><strong>Top:</strong> {r.top.map((t, k) => `${k + 1}. ${t}`).join("  ")}</p>}
                            <p className="small" style={{ whiteSpace: "pre-wrap", maxHeight: 220, overflow: "auto" }}>{r.text || "Sin texto"}</p>
                          </div>
                        </details>
                      </div>
                    ))}
                  </div>
                  <div className="row">
                    <PendingButton className="btn ghost small" pendingText="Guardando...">Guardar cambios</PendingButton>
                    {c.status !== "skipped" && <PendingButton className="btn ghost small" name="skip" value="1" pendingText="Omitiendo...">No importar esta semana</PendingButton>}
                  </div>
                </form>
                <form action={importApproveAction.bind(null, slug, c.key)}>
                  <PendingButton className="btn big" pendingText="Importando">
                    {c.status === "imported"
                      ? "Importar de nuevo (agrega lo que falte)"
                      : c.isOpen
                      ? "Aprobar y activar como semana en curso"
                      : "Aprobar e importar"}
                  </PendingButton>
                </form>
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
              <form action={resetGroupHistoryAction.bind(null, slug)}>
                <ConfirmButton
                  className="btn ghost danger small"
                  confirmMessage="¿Seguro que deseas borrar el historial previo para importar en limpio? Esta acción no se puede deshacer."
                >
                  Borrar historial previo para importar en limpio
                </ConfirmButton>
              </form>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
