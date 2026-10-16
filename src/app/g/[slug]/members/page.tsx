import Link from "next/link";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { currentInvite, listMembers, pendingRequests } from "@/lib/domain/groups";
import { Avatar, Flash } from "@/components/ui";
import ShareInvite from "@/components/ShareInvite";
import { decideJoinAction, issueResetAction, leaveGroupAction, moveMemberAction, rotateInviteAction, transferOwnerAction } from "@/app/actions";

export const metadata = { title: "Grupo" };

export default async function Members({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug } = await params;
  const q = await searchParams;
  const { user, ctx } = await requireGroup(slug);
  const db = await getDb();
  const members = await listMembers(db, ctx.groupId);
  const owner = ctx.role === "owner";
  const pending = owner ? await pendingRequests(db, user.id, ctx.groupId) : [];
  const invite = owner ? await currentInvite(db, user.id, ctx.groupId) : null;
  const cyc = (await db.query<any>(`SELECT ordinal, picker_id FROM cycles WHERE group_id=$1 AND status<>'revealed'`, [ctx.groupId]))[0];
  const nextIdx = members.findIndex((m) => m.user_id === cyc?.picker_id);
  return (
    <main className="main">
      <div className="stack" style={{ maxWidth: 760 }}>
        <h1>Grupo</h1>
        <Flash e={q.e} m={q.m} />
        {owner && (
          <section className="card stack" aria-labelledby="inv">
            <h2 id="inv">Invitaciones</h2>
            <div className="code-card"><span className="eyebrow">Código actual</span><strong className="code">{invite ?? "—"}</strong></div>
            {invite && <ShareInvite code={invite} groupName={ctx.name} />}
            <p className="hint">Quien lo use queda en «pendiente» hasta que tú lo apruebes. Genera uno nuevo para revocar el anterior.</p>
            <form action={rotateInviteAction.bind(null, slug)}><button className="btn ghost small">Generar código nuevo</button></form>
            {pending.length > 0 && <h3>Solicitudes pendientes</h3>}
            {pending.map((p) => (
              <div key={p.user_id} className="row">
                <span className="grow"><strong>{p.display_name}</strong> <span className="muted small">@{p.username}</span></span>
                <form action={decideJoinAction.bind(null, slug, p.user_id, true)}><button className="btn small">Aprobar</button></form>
                <form action={decideJoinAction.bind(null, slug, p.user_id, false)}><button className="btn ghost small">Rechazar</button></form>
              </div>
            ))}
          </section>
        )}
        <section className="card stack" aria-labelledby="rot">
          <h2 id="rot">Rotación de turnos</h2>
          <p className="muted small">Un turno por ciclo, en este orden. Los visitantes solo ven nombre y avatar; las notas y reseñas son del grupo.</p>
          <ol style={{ listStyle: "none", padding: 0, margin: 0 }} className="stack-s">
            {members.map((m, i) => (
              <li key={m.user_id} className="member">
                <div className="row" style={{ flexWrap: "nowrap" }}>
                  <Avatar name={m.display_name} color={m.avatar_color} />
                  <span className="grow" style={{ minWidth: 0 }}>
                    <strong>{m.display_name}</strong> <span className="muted small">@{m.username}</span>
                    <span className="row" style={{ gap: 6, marginTop: 2 }}>{m.role === "owner" && <span className="chip">Propietario</span>}{i === nextIdx && <span className="chip">Turno actual</span>}<span className="muted small">Turno {i + 1}</span></span>
                  </span>
                </div>
                {owner && (
                  <details className="member-actions">
                    <summary>Opciones de {m.display_name}</summary>
                    <div className="row" style={{ paddingBottom: 8 }}>
                      <form action={moveMemberAction.bind(null, slug, m.user_id, -1)}><button className="btn ghost small" disabled={i === 0}>Subir turno</button></form>
                      <form action={moveMemberAction.bind(null, slug, m.user_id, 1)}><button className="btn ghost small" disabled={i === members.length - 1}>Bajar turno</button></form>
                      {m.user_id !== user.id && <form action={issueResetAction.bind(null, slug, m.user_id)}><button className="btn ghost small">Código de recuperación</button></form>}
                      {m.user_id !== user.id && <form action={transferOwnerAction.bind(null, slug, m.user_id)}><button className="btn ghost small">Hacer propietario</button></form>}
                    </div>
                  </details>
                )}
              </li>
            ))}
          </ol>
        </section>

        {owner && (
          <>
            <section className="card stack-s" aria-labelledby="bk">
              <h2 id="bk">Respaldo</h2>
              <p className="muted small">Descarga un archivo con el historial del grupo (álbumes revelados, reseñas reveladas, auditoría). No incluye contraseñas ni reseñas aún secretas.</p>
              <a className="btn ghost small" href={`/g/${slug}/export`} style={{ width: "fit-content" }}>Descargar respaldo (JSON)</a>
            </section>
          </>
        )}
        {!owner && (
          <form action={leaveGroupAction.bind(null, slug)}><button className="btn danger small">Salir del grupo</button></form>
        )}
        <p className="small muted">Ajustes de tu cuenta: <Link href="/settings">abrir</Link></p>
      </div>
    </main>
  );
}
