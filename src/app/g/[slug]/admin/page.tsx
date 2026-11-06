import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { PICK_HOURS_MAX, PICK_HOURS_MIN, clubCalendar, clubPickHours, ensureOpenCycle } from "@/lib/domain/cycles";
import { DOW_NAMES } from "@/lib/time";
import { progressFor } from "@/lib/domain/reviews";
import { readiness } from "@/lib/domain/reveal";
import { currentInvite, listMembers, pendingRequests } from "@/lib/domain/groups";
import ShareInvite from "@/components/ShareInvite";
import Rajao, { defaultFace } from "@/components/rx/Rajao";
import { MeButton } from "@/components/rx/Bits";
import { Ic } from "@/components/rx/Ic";
import { aiConfig, aiEnabled, usageSummary } from "@/lib/ai/budget";
import { lastMoods } from "@/lib/ai/moods";
import PrepareRajao from "@/components/rx/PrepareRajao";
import {
  decideJoinAction, deleteGroupAction, exceptionAction, issueResetAction, moveMemberAction, resetGroupHistoryAction, revealAction, setClubCalendarAction, setPickHoursAction,
  revokeExceptionAction, rotateInviteAction, setCyclePickerAction, setTargetAction, transferOwnerAction,
} from "@/app/actions";

export const metadata = { title: "Admin" };

const lima = (d: Date | string) => new Date(new Date(d).getTime() - 5 * 3600_000).toISOString();

export default async function Admin({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug } = await params;
  const q = await searchParams;
  const { user, ctx } = await requireGroup(slug);
  if (ctx.role !== "owner") redirect(`/g/${slug}`);
  const db = await getDb();
  const cycle = await ensureOpenCycle(db, ctx.groupId);
  const album = cycle.album_id ? (await db.query<any>(`SELECT id, title FROM albums WHERE id=$1`, [cycle.album_id]))[0] : null;
  const listening = cycle.status === "listening";
  const ready = listening ? await readiness(db, cycle.id) : null;
  const progress = listening ? await progressFor(db, user.id, cycle.id) : null;
  const exceptions = listening ? await db.query<any>(`SELECT e.user_id, u.display_name, e.reason FROM cycle_exceptions e JOIN users u ON u.id=e.user_id WHERE e.cycle_id=$1`, [cycle.id]) : [];
  const members = await listMembers(db, ctx.groupId);
  const pending = await pendingRequests(db, user.id, ctx.groupId);
  const invite = await currentInvite(db, user.id, ctx.groupId);
  const start = Math.max(0, members.findIndex((m) => m.user_id === cycle.picker_id));
  const rotation = members.map((_, k) => members[(start + k) % members.length]);
  const n = members.length;
  const { moods } = await lastMoods(db, user.id, ctx.groupId);
  const usage = aiEnabled() ? await usageSummary(db, aiConfig()).catch(() => null) : null;
  const cal = await clubCalendar(db, ctx.groupId);
  const pickHours = await clubPickHours(db, ctx.groupId);

  return (
    <main className="rx-main rx-form">
      <div className="topbar"><span className="eyebrow">Solo lo ves tú</span><MeButton userId={user.id} color={user.avatarColor} /></div>
      <h1 className="ttlA disp">Admin</h1>
      
      {(q.e || q.m) && <div className={`rflash ${q.e ? "err" : ""}`} role={q.e ? "alert" : "status"}>{q.e ?? q.m}</div>}

      {pending.length > 0 && (
        <>
          <h2 className="h2 disp">Quieren entrar</h2>
          <div className="set glass">
            {pending.map((p) => (
              <div className="setrow" key={p.user_id}>
                <span>{p.display_name}</span>
                <span className="rchips">
                  <form action={decideJoinAction.bind(null, slug, p.user_id, true)}><button className="btn2 press" style={{ background: "var(--ink)", color: "var(--base)" }}>Aprobar</button></form>
                  <form action={decideJoinAction.bind(null, slug, p.user_id, false)}><button className="btn2 press">No</button></form>
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      <h2 className="h2 disp">Semana en curso</h2>
      <div className="set glass">
        <div className="setrow"><span>Disco</span>{album ? <Link className="lnk" href={`/g/${slug}/album/${album.id}`}>{album.title} <Ic.chev /></Link> : <span className="muted">Sin elegir todavía</span>}</div>
        <div className="setrow col">
          <span>Quién elige esta semana</span>
          <form action={setCyclePickerAction.bind(null, slug, cycle.id)} className="fld">
            <select name="pickerId" defaultValue={cycle.picker_id} aria-label="Quién elige">
              {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
            </select>
            <button className="act press" type="submit">Cambiar quién elige</button>
          </form>
        </div>
        <div className="setrow col">
          <span>Cierre (hora de Lima)</span>
          <form action={setTargetAction.bind(null, slug, cycle.id)} className="fld">
            <div className="two">
              <input name="date" type="date" required defaultValue={lima(cycle.target_at).slice(0, 10)} aria-label="Día" />
              <input name="time" type="time" required defaultValue={lima(cycle.target_at).slice(11, 16)} aria-label="Hora" />
            </div>
            <button className="act press" type="submit">Guardar cierre</button>
            <span className="muted" style={{ fontSize: 13 }}>O de un toque:</span>
            <div className="rchips">
              <button type="submit" name="preset" value="tonight" formNoValidate>Hoy 22:00</button>
              <button type="submit" name="preset" value="tomorrow" formNoValidate>Mañana 22:00</button>
              <button type="submit" name="preset" value="plus_2d" formNoValidate>+2 días</button>
              <button type="submit" name="preset" value="next_default" formNoValidate>Próximo {DOW_NAMES[cal.dow]}</button>
            </div>
          </form>
        </div>
        <div className="setrow col">
          <span>Calendario del club (hora de Lima)</span>
          <form action={setClubCalendarAction.bind(null, slug)} className="fld">
            <div className="two">
              <select name="dow" defaultValue={String(cal.dow)} aria-label="Día de revelación">
                {DOW_NAMES.map((d, i) => <option key={d} value={i}>{d.charAt(0).toUpperCase() + d.slice(1)}</option>)}
              </select>
              <input name="time" type="time" required defaultValue={cal.time} aria-label="Hora de revelación" />
            </div>
            <button className="act press" type="submit">Guardar calendario</button>
            <span className="muted" style={{ fontSize: 13 }}>Cierre por defecto de cada disco nuevo, con al menos 3 días para escuchar. El cierre de esta semana se cambia arriba.</span>
          </form>
        </div>
        <div className="setrow col">
          <span>Plazo para elegir disco (horas)</span>
          <form action={setPickHoursAction.bind(null, slug)} className="fld">
            <input name="hours" type="number" inputMode="numeric" required min={PICK_HOURS_MIN} max={PICK_HOURS_MAX} step={1} defaultValue={pickHours} aria-label="Plazo para elegir disco, en horas" />
            <button className="act press" type="submit">Guardar plazo</button>
            <span className="muted" style={{ fontSize: 13 }}>Cuenta desde la revelación anterior. Si quien debe elegir no lo hace a tiempo, pierde el turno, elige el siguiente y vuelve a elegir al final de la vuelta.</span>
          </form>
        </div>
        {listening && ready && (
          <div className="setrow col">
            <span>Revelar</span>
            {ready.ready ? (
              <form action={revealAction.bind(null, slug, cycle.id)} style={{ display: "grid", gap: 8 }}>
                <p className="muted" style={{ margin: 0 }}>Están todas. No hay vuelta atrás.</p>
                <button className="act danger press" type="submit">Revelar ahora</button>
              </form>
            ) : (
              <div style={{ display: "grid", gap: 10 }}>
                <p className="muted" style={{ margin: 0 }}>Faltan {ready.missing.length}.</p>
                {progress?.missing?.filter((m) => ready.missing.includes(m.userId)).map((m) => (
                  <details key={m.userId} className="exc">
                    <summary><b>{m.name}</b><span>falta su reseña · revelar sin ella</span></summary>
                    <form action={exceptionAction.bind(null, slug, cycle.id, m.userId)} className="fld">
                      <input type="text" name="reason" placeholder="Por qué (lo ve el club)" aria-label={`Motivo para revelar sin la reseña de ${m.name}`} required minLength={3} />
                      <button className="act press" type="submit">Revelar sin la reseña de {m.name}</button>
                    </form>
                  </details>
                ))}
              </div>
            )}
            {exceptions.map((e: any) => (
              <form key={e.user_id} action={revokeExceptionAction.bind(null, slug, cycle.id, e.user_id)} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span className="muted" style={{ flex: 1 }}><b>{e.display_name}</b>: {e.reason}</span>
                <button className="lnk" type="submit">Quitar excepción</button>
              </form>
            ))}
          </div>
        )}
      </div>

      <h2 className="h2 disp">Integrantes</h2>
      <p className="sub">Por turno</p>
      <div className="set glass">
        {rotation.map((m, k) => {
          const i = members.findIndex((x) => x.user_id === m.user_id);
          return (
            <div className="setrow col" key={m.user_id}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span style={{ width: 46, height: 46, flex: "none" }}><Rajao face={moods[m.user_id]?.face ?? defaultFace(m.user_id)} label={m.avatar_color} /></span>
                <span style={{ flex: 1 }}><b style={{ display: "block" }}>{m.display_name}{m.user_id === user.id ? " · tú" : ""}</b><span className="muted">{k === 0 ? "Elige esta semana" : k === 1 ? "Le toca después" : `En ${k} semanas`} · {m.role === "owner" ? "admin" : "miembro"}</span></span>
              </div>
              <div className="rchips">
                <form action={moveMemberAction.bind(null, slug, m.user_id, -1)}><button disabled={i === 0}>Adelantar</button></form>
                <form action={moveMemberAction.bind(null, slug, m.user_id, 1)}><button disabled={i === n - 1}>Atrasar</button></form>
              </div>
              {m.user_id !== user.id && (
                <details className="exc">
                  <summary><span>Más opciones para {m.display_name}</span></summary>
                  <div className="fld" style={{ marginTop: 8 }}>
                    <form action={issueResetAction.bind(null, slug, m.user_id)}><button className="act press" type="submit">Código para recuperar su cuenta</button></form>
                    <form action={transferOwnerAction.bind(null, slug, m.user_id)}><button className="act danger press" type="submit">Hacerlo admin (dejas de serlo)</button></form>
                  </div>
                </details>
              )}
            </div>
          );
        })}
      </div>

      <h2 className="h2 disp">Invitar</h2>
      <div className="set glass">
        <div className="setrow col">
          <span>Código</span>
          <b className="disp" style={{ fontSize: 34, letterSpacing: "-.03em" }}>{invite ?? "Sin código"}</b>
          {invite && <ShareInvite code={invite} groupName={ctx.name} />}
          <form action={rotateInviteAction.bind(null, slug)}><button className="lnk" type="submit">Generar otro y anular este</button></form>
        </div>
      </div>

      <h2 className="h2 disp">Herramientas</h2>
      <div className="set glass">
        <Link className="setrow" href={`/g/${slug}/import`}><span>Traer historial de WhatsApp</span><Ic.chev /></Link>
        <a className="setrow" href={`/g/${slug}/export?format=csv`}><span>Respaldo en Excel / CSV</span><Ic.chev /></a>
        <a className="setrow" href={`/g/${slug}/export?format=json`}><span>Respaldo en JSON</span><Ic.chev /></a>
        {usage && <PrepareRajao slug={slug} />}
        <div className="setrow"><span>Gasto del Rajao este mes</span><span className="muted num">{usage ? `USD ${usage.spent.toFixed(2)} de ${usage.budget.toFixed(2)}` : "sin conectar"}</span></div>
      </div>

      <details className="glass" style={{ marginTop: 28, padding: "14px 16px" }}>
        <summary style={{ fontWeight: 800, cursor: "pointer" }}>Zona peligrosa</summary>
        <p className="muted">Sin vuelta atrás. Escribe <b>{ctx.name}</b> para habilitar.</p>
        <form action={resetGroupHistoryAction.bind(null, slug)} style={{ display: "grid", gap: 8, marginTop: 10 }}>
          <label htmlFor="confirm-reset">Borrar el historial musical</label>
          <input id="confirm-reset" name="confirmName" required autoComplete="off" placeholder={ctx.name} />
          <button className="danger" type="submit">Borrar historial</button>
        </form>
        <form action={deleteGroupAction.bind(null, slug)} style={{ display: "grid", gap: 8, marginTop: 16 }}>
          <label htmlFor="confirm-delete">Eliminar el club</label>
          <input id="confirm-delete" name="confirmName" required autoComplete="off" placeholder={ctx.name} />
          <button className="danger" type="submit">Eliminar definitivamente</button>
        </form>
      </details>
    </main>
  );
}
