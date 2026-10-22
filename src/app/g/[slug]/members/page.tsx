import { visibleCycleSql } from "@/lib/domain/visibility";
import InstallApp from "@/components/InstallApp";
import Link from "next/link";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { currentInvite, listMembers, pendingRequests } from "@/lib/domain/groups";
import { getGroupMemberStatsAndBadges, CLUB_BADGES_CATALOG } from "@/lib/domain/badges";
import { takenColors } from "@/lib/domain/auth";
import { Flash } from "@/components/ui";
import TopBar from "@/components/TopBar";
import { inkOn, personVars } from "@/lib/people";
import ShareInvite from "@/components/ShareInvite";
import ProfileCustomizer from "@/components/ProfileCustomizer";
import ConfirmButton from "@/components/ConfirmButton";
import PendingButton from "@/components/PendingButton";
import { decideJoinAction, deleteGroupAction, issueResetAction, leaveGroupAction, moveMemberAction, resetGroupHistoryAction, rotateInviteAction, setCyclePickerAction, transferOwnerAction, updateMemberProfileAction } from "@/app/actions";

export const metadata = { title: "Grupo" };

export default async function Members({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug } = await params;
  const q = await searchParams;
  const { user, ctx } = await requireGroup(slug);
  const db = await getDb();
  const members = await listMembers(db, ctx.groupId);
  const statsMap = await getGroupMemberStatsAndBadges(db, ctx.groupId, user.id);
  const takenMap = Object.fromEntries(await takenColors(db, user.id));
  const owner = ctx.role === "owner";
  const pending = owner ? await pendingRequests(db, user.id, ctx.groupId) : [];
  const invite = owner ? await currentInvite(db, user.id, ctx.groupId) : null;
  const cyc = (await db.query<any>(`SELECT id, ordinal, picker_id, status FROM cycles WHERE group_id=$1 AND status<>'revealed'`, [ctx.groupId]))[0];
  const nextIdx = members.findIndex((m) => m.user_id === cyc?.picker_id);
  const lastC = (await db.query<any>(`SELECT c.id, a.title FROM cycles c JOIN albums a ON a.id=c.album_id WHERE c.group_id=$1 AND ${visibleCycleSql("c", "$2")} ORDER BY c.revealed_at DESC LIMIT 1`, [ctx.groupId, user.id]))[0];
  const lastR = lastC ? new Map((await db.query<any>(`SELECT user_id, rating FROM reviews WHERE cycle_id=$1 AND submitted_at IS NOT NULL`, [lastC.id])).map((r: any) => [r.user_id, Number(r.rating)])) : new Map<string, number>();
  const fmt = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));
  const n = members.length;
  const start = nextIdx >= 0 ? nextIdx : 0;
  const rotation = members.map((_, k) => members[(start + k) % n]);
  const turnText = (k: number) => (k === 0 ? (cyc ? "Esta semana" : "Abre la próxima") : k === 1 ? "Sigue" : `En ${k} semanas`);
  return (
    <div className="ground-page grain">
      <main className="main stack" style={{ maxWidth: 760 }}>
        <TopBar slug={slug} me={{ name: user.displayName, color: user.avatarColor }} />
        <div>
          <h1 className="display-m" style={{ marginTop: 10 }}>Grupo</h1>
          <p className="muted" style={{ marginTop: 6, fontSize: "1.05rem" }}>Cada semana trae un álbum quien le toca, en este orden.</p>
        </div>
        <InstallApp />
        <Flash e={q.e} m={q.m} />
        {owner && pending.map((p) => (
          <div key={p.user_id} className="pending" style={personVars(p.avatar_color ?? "#FFBE0B")}>
            <div>
              <p style={{ fontWeight: 800, fontSize: "1.6rem", letterSpacing: "-0.03em", lineHeight: 1 }}>{p.display_name}</p>
              <p className="muted" style={{ marginTop: 4 }}>Quiere entrar. ¿Lo dejas pasar?</p>
            </div>
            <div className="row">
              <form action={decideJoinAction.bind(null, slug, p.user_id, true)}><PendingButton className="btn small" pendingText="Aprobando...">Aprobar</PendingButton></form>
              <form action={decideJoinAction.bind(null, slug, p.user_id, false)}><PendingButton className="btn ghost small" pendingText="Rechazando...">No</PendingButton></form>
            </div>
          </div>
        ))}
        {owner && cyc && (
          <section className="panel stack-s" style={{ marginTop: 8, padding: "14px 18px", borderRadius: 14 }}>
            <h2 style={{ fontSize: "1.15rem", fontWeight: 700, margin: 0 }}>Reasignar turno de esta semana</h2>
            <p className="muted small" style={{ margin: "2px 0 6px 0" }}>
              Como jefe del grupo puedes cambiar quién elige esta semana, incluso con la semana ya iniciada.
            </p>
            <form action={setCyclePickerAction.bind(null, slug, cyc.id)} className="row" style={{ gap: 8, alignItems: "center" }}>
              <select name="pickerId" defaultValue={cyc.picker_id} style={{ flex: "1 1 200px" }}>
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.display_name} {m.user_id === cyc.picker_id ? "— (Le toca ahora)" : ""}
                  </option>
                ))}
              </select>
              <PendingButton className="btn small" pendingText="Asignando turno...">Asignar turno</PendingButton>
            </form>
          </section>
        )}

        <details className="panel" style={{ padding: "14px 18px", borderRadius: 16, cursor: "pointer", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
          <summary style={{ fontWeight: 700, fontSize: "0.95rem" }}>💡 ¿Cómo funciona el orden y cómo ganar medallas?</summary>
          <div className="stack-s small muted" style={{ marginTop: 12, lineHeight: 1.5 }}>
            <p>1. <strong>Rotación continua:</strong> Cuando se revela el disco de la semana, el turno pasa automáticamente al siguiente integrante.</p>
            <p>2. <strong>Personalización:</strong> Puedes cambiar tu nombre o tu color en cualquier momento tocando en «Personalizar mi perfil».</p>
            <p style={{ marginTop: 8, fontWeight: 700, color: "var(--fg)" }}>🏆 Medallas oficiales del Club (se recalculan solas tras cada revelación):</p>
            <div style={{ display: "grid", gap: 8, marginTop: 4 }}>
              {CLUB_BADGES_CATALOG.map((b) => (
                <div key={b.id} style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "6px 10px", borderRadius: 10, background: "rgba(255,255,255,0.04)" }}>
                  <span style={{ fontSize: "1.2rem", lineHeight: 1 }} aria-hidden="true">{b.emoji}</span>
                  <div>
                    <strong style={{ color: "var(--fg)" }}>{b.title}</strong>
                    <p style={{ margin: "2px 0 0", fontSize: "0.78rem" }}>{b.criteria}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </details>

        {lastC && <p className="bands-head"><span>Integrantes y Turnos</span><span>Notas a {lastC.title}</span></p>}
        <ol className="bands" aria-label="Orden de turnos" style={{ listStyle: "none", padding: 0 }}>
          {rotation.map((m, k) => {
            const i = members.findIndex((x) => x.user_id === m.user_id);
            const st = statsMap.get(m.user_id);
            const isMe = m.user_id === user.id;
            return (
              <li
                key={m.user_id}
                className={`band ${isMe ? "band-me" : ""}`}
                style={{
                  ...personVars(m.avatar_color),
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 14,
                  border: isMe ? "1.5px solid rgba(58, 91, 255, 0.45)" : undefined,
                  boxShadow: isMe ? "0 4px 22px rgba(58, 91, 255, 0.16)" : undefined,
                  background: isMe ? "linear-gradient(90deg, rgba(58, 91, 255, 0.08) 0%, transparent 100%)" : undefined,
                  borderRadius: 16,
                  transition: "all 0.2s ease",
                }}
              >
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: "50%",
                    background: m.avatar_color,
                    color: inkOn(m.avatar_color),
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 800,
                    fontSize: "1.2rem",
                    flexShrink: 0,
                    boxShadow: "0 2px 8px rgba(0,0,0,0.25)",
                    marginTop: 2,
                  }}
                  aria-hidden="true"
                >
                  {m.display_name.charAt(0).toUpperCase()}
                </div>
                <div style={{ minWidth: 0, flex: "1 1 auto" }}>
                  <div className="row" style={{ alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <p className="band-name" style={{ margin: 0 }}>{m.display_name}</p>
                    {isMe && (
                      <span className="band-chip" style={{ background: "rgba(58, 91, 255, 0.25)", color: "#70a0ff", fontWeight: 800 }}>
                        Tú
                      </span>
                    )}
                    <span className="band-chip" style={{ background: k === 0 ? "rgba(23, 168, 100, 0.2)" : undefined, color: k === 0 ? "#17a864" : undefined }}>
                      {turnText(k)}
                    </span>
                    {m.role === "owner" && <span className="band-chip">líder</span>}
                  </div>

                  <p className="band-sub" style={{ marginTop: 2, fontSize: "0.82rem" }}>
                    {st && st.reviewsCount > 0 ? (
                      <>★ {st.avgGiven ?? "–"} media · {st.reviewsCount} {st.reviewsCount === 1 ? "reseña" : "reseñas"}{st.proposedCount > 0 ? ` · ${st.proposedCount} propuesto${st.proposedCount > 1 ? "s" : ""}` : ""}</>
                    ) : (
                      <>Listo para su primer disco ✨</>
                    )}
                  </p>

                  {st && st.badges.length > 0 && (
                    <div className="row" style={{ gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                      {st.badges.map((b) => (
                        <span
                          key={b.id}
                          className="band-chip"
                          title={`${b.title}: ${b.desc}`}
                          aria-label={`${b.title}: ${b.desc}`}
                          tabIndex={0}
                          style={{
                            cursor: "help",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            padding: "3px 9px",
                            fontSize: "0.78rem",
                            fontWeight: 700,
                            borderRadius: 12,
                            background: "rgba(255,255,255,0.12)",
                            border: "1px solid rgba(255,255,255,0.15)",
                            transition: "transform 140ms ease, background 160ms",
                          }}
                        >
                          <span aria-hidden="true">{b.emoji}</span> {b.title}
                        </span>
                      ))}
                    </div>
                  )}

                  {isMe && (
                    <ProfileCustomizer
                      slug={slug}
                      currentName={user.displayName}
                      currentColor={user.avatarColor}
                      takenColors={takenMap}
                      action={updateMemberProfileAction.bind(null, slug)}
                    />
                  )}

                  {owner && (
                    <details className="member-actions" style={{ marginTop: 8 }}>
                      <summary style={{ color: "inherit", fontSize: "0.82rem" }}>Opciones del líder</summary>
                      <div className="row" style={{ paddingBottom: 8, gap: 6, flexWrap: "wrap" }}>
                        {cyc && m.user_id !== cyc.picker_id && (
                          <form action={setCyclePickerAction.bind(null, slug, cyc.id)}>
                            <input type="hidden" name="pickerId" value={m.user_id} />
                            <PendingButton className="btn small" pendingText="Asignando..." style={{ fontWeight: 700 }}>Darle el turno de esta semana</PendingButton>
                          </form>
                        )}
                        <form action={moveMemberAction.bind(null, slug, m.user_id, -1)}><PendingButton className="btn small" pendingText="Moviendo..." disabled={i === 0}>Adelantar turno</PendingButton></form>
                        <form action={moveMemberAction.bind(null, slug, m.user_id, 1)}><PendingButton className="btn small" pendingText="Moviendo..." disabled={i === n - 1}>Atrasar turno</PendingButton></form>
                        {m.user_id !== user.id && <form action={issueResetAction.bind(null, slug, m.user_id)}><PendingButton className="btn small" pendingText="Generando...">Código para recuperar su cuenta</PendingButton></form>}
                        {m.user_id !== user.id && (
                          <form action={transferOwnerAction.bind(null, slug, m.user_id)}>
                            <ConfirmButton
                              confirmMessage={`¿Estás seguro de transferir la propiedad del grupo a ${m.display_name}? Dejarás de ser el propietario.`}
                              className="btn small"
                            >
                              Hacerlo propietario
                            </ConfirmButton>
                          </form>
                        )}
                      </div>
                    </details>
                  )}
                </div>
                {lastC && (
                  <span className="band-last" aria-label={lastR.has(m.user_id) ? `Le puso ${fmt(lastR.get(m.user_id)!)} a ${lastC.title}` : `No puntuó ${lastC.title}`}>
                    <span className="band-num">{lastR.has(m.user_id) ? fmt(lastR.get(m.user_id)!) : "–"}</span>
                  </span>
                )}
              </li>
            );
          })}
        </ol>

        <Link
          className="ficha-link"
          href={`/g/${slug}/ai?tab=play`}
          style={{
            marginTop: 6,
            background: "linear-gradient(135deg, rgba(58, 91, 255, 0.12), rgba(242, 84, 45, 0.12))",
            borderColor: "rgba(255,255,255,0.14)",
          }}
        >
          <span style={{ fontSize: "1.4rem" }} aria-hidden="true">🎮</span>
          <span>
            <strong>Juegos de la Tribu</strong>
            <span className="small" style={{ display: "block" }}>
              ¿Quién escribió esto?, Adivina la nota, Trivia del disco y Premios del mes
            </span>
          </span>
        </Link>


        {owner && (
          <section className="stack" aria-labelledby="inv" style={{ marginTop: 18 }}>
            <div>
              <h2 id="inv" style={{ fontSize: "2rem", letterSpacing: "-0.04em" }}>Invitar</h2>
              <p className="muted" style={{ marginTop: 4 }}>Quien use el código queda pendiente hasta que lo apruebes.</p>
            </div>
            <p className="code-big">{invite ?? "Sin código"}</p>
            {invite && <ShareInvite code={invite} groupName={ctx.name} />}
            <form action={rotateInviteAction.bind(null, slug)}>
              <ConfirmButton
                confirmMessage="¿Quieres generar un nuevo código? El código anterior dejará de funcionar inmediatamente."
                className="btn ghost small"
              >
                Generar otro y anular este
              </ConfirmButton>
            </form>
          </section>
        )}

        {owner && (
          <Link className="ficha-link" href={`/g/${slug}/import`}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 21h14" /></svg>
            <span><strong>Traer el historial del chat</strong><span className="small" style={{ display: "block" }}>Sube el zip de WhatsApp y aprueba cada semana</span></span>
          </Link>
        )}
        {owner && (
          <section className="stack-s" aria-labelledby="bk" style={{ marginTop: 18 }}>
            <h2 id="bk">Respaldo</h2>
            <p className="muted small">Un archivo con el historial del grupo: álbumes y reseñas ya revelados. Sin contraseñas ni reseñas aún secretas.</p>
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <a className="btn small" href={`/g/${slug}/export?format=csv`} style={{ width: "fit-content" }}>Descargar en Excel / CSV</a>
              <a className="btn ghost small" href={`/g/${slug}/export?format=json`} style={{ width: "fit-content" }}>Descargar en JSON</a>
            </div>
          </section>
        )}
        {owner && (
          <section className="stack-s" style={{ marginTop: 24, padding: "18px 20px", border: "1px solid rgba(239, 68, 68, 0.35)", borderRadius: 14, background: "rgba(239, 68, 68, 0.04)" }}>
            <h2 style={{ fontSize: "1.2rem", fontWeight: 700, color: "#f87171", margin: 0 }}>Zona de administración del grupo</h2>
            <p className="muted small" style={{ margin: "4px 0 10px 0" }}>Opciones exclusivas del propietario para reiniciar el club y reimportar o eliminar el grupo definitivamente.</p>
            <p className="small muted">No se puede restaurar un grupo eliminado desde esta pantalla. Descarga primero el JSON de respaldo; la restauración todavía no está implementada.</p>
            <p className="small">Para habilitar estas acciones escribe exactamente <strong>{ctx.name}</strong> en cada confirmación.</p>
            <div className="row" style={{ gap: 10, flexWrap: "wrap", alignItems: "end" }}>
              <form action={resetGroupHistoryAction.bind(null, slug)} className="stack-s">
                <label htmlFor="confirm-reset">Confirmar nombre del grupo (reinicio)</label>
                <input id="confirm-reset" name="confirmName" required autoComplete="off" placeholder={ctx.name} />
                <ConfirmButton className="btn ghost danger small" confirmMessage="Se borrarán los discos, reseñas y notas del grupo. ¿Descargaste el respaldo?">Borrar historial musical</ConfirmButton>
              </form>
              <form action={deleteGroupAction.bind(null, slug)} className="stack-s">
                <label htmlFor="confirm-delete">Confirmar nombre del grupo (eliminación)</label>
                <input id="confirm-delete" name="confirmName" required autoComplete="off" placeholder={ctx.name} />
                <ConfirmButton className="btn danger small" confirmMessage="Se eliminará el grupo con todas sus semanas, miembros y reseñas. ¿Seguro?">Eliminar grupo definitivamente</ConfirmButton>
              </form>
            </div>
          </section>
        )}
        {!owner && (
          <form action={leaveGroupAction.bind(null, slug)}>
            <ConfirmButton
              className="btn danger small"
              confirmMessage="¿Seguro que deseas salir del grupo? Perderás acceso a las semanas del club."
            >
              Salir del grupo
            </ConfirmButton>
          </form>
        )}
      </main>
    </div>
  );
}
