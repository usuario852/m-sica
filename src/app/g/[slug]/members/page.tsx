import InstallApp from "@/components/InstallApp";
import Link from "next/link";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { currentInvite, listMembers, pendingRequests } from "@/lib/domain/groups";
import { Flash } from "@/components/ui";
import TopBar from "@/components/TopBar";
import { personVars } from "@/lib/people";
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
  const lastC = (await db.query<any>(`SELECT c.id, a.title FROM cycles c JOIN albums a ON a.id=c.album_id WHERE c.group_id=$1 AND c.status='revealed' ORDER BY c.revealed_at DESC LIMIT 1`, [ctx.groupId]))[0];
  const lastR = lastC ? new Map((await db.query<any>(`SELECT user_id, rating FROM reviews WHERE cycle_id=$1 AND submitted_at IS NOT NULL`, [lastC.id])).map((r: any) => [r.user_id, Number(r.rating)])) : new Map<string, number>();
  const fmt = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));
  const n = members.length;
  const start = nextIdx >= 0 ? nextIdx : 0;
  const rotation = members.map((_, k) => members[(start + k) % n]);
  const turnText = (k: number) => (k === 0 ? (cyc ? "Trae el álbum de esta semana" : "Abre el próximo ciclo") : k === 1 ? "Le toca después" : `Dentro de ${k} semanas`);
  return (
    <div className="ground-page grain">
      <main className="main stack" style={{ maxWidth: 760 }}>
        <TopBar slug={slug} me={{ name: user.displayName, color: user.avatarColor }} />
        <div>
          <h1 className="display-m" style={{ marginTop: 10 }}>Grupo</h1>
          <p className="muted" style={{ marginTop: 6, fontSize: "1.05rem" }}>Cada semana trae un álbum quien le toca, en este orden.{lastC ? ` A la derecha, la nota de cada uno al último disco.` : ""}</p>
        </div>
        <InstallApp />
        <Flash e={q.e} m={q.m} />
        <ol className="bands" aria-label="Orden de turnos" style={{ listStyle: "none", padding: 0 }}>
          {rotation.map((m, k) => {
            const i = members.findIndex((x) => x.user_id === m.user_id);
            return (
              <li key={m.user_id} className="band" style={personVars(m.avatar_color)}>
                <div style={{ minWidth: 0 }}>
                  <p className="band-name">{m.user_id === user.id ? `Tú, ${m.display_name}` : m.display_name}</p>
                  <p style={{ fontWeight: 600, marginTop: 4 }}>Turno {k + 1}: {turnText(k).toLowerCase()}{m.role === "owner" ? ". Líder del grupo" : ""}</p>
                  {owner && (
                    <details className="member-actions" style={{ marginTop: 6 }}>
                      <summary style={{ color: "inherit" }}>Opciones</summary>
                      <div className="row" style={{ paddingBottom: 8 }}>
                        <form action={moveMemberAction.bind(null, slug, m.user_id, -1)}><button className="btn small" disabled={i === 0}>Adelantar turno</button></form>
                        <form action={moveMemberAction.bind(null, slug, m.user_id, 1)}><button className="btn small" disabled={i === n - 1}>Atrasar turno</button></form>
                        {m.user_id !== user.id && <form action={issueResetAction.bind(null, slug, m.user_id)}><button className="btn small">Código para recuperar su cuenta</button></form>}
                        {m.user_id !== user.id && <form action={transferOwnerAction.bind(null, slug, m.user_id)}><button className="btn small">Hacerlo propietario</button></form>}
                      </div>
                    </details>
                  )}
                </div>
                {lastC && (
                  <span className="band-last" aria-label={lastR.has(m.user_id) ? `Le puso ${fmt(lastR.get(m.user_id)!)} a ${lastC.title}` : `No puntuó ${lastC.title}`}>
                    <span className="band-num">{lastR.has(m.user_id) ? fmt(lastR.get(m.user_id)!) : "–"}</span>
                    <span className="small" style={{ fontWeight: 600 }}>a {lastC.title}</span>
                  </span>
                )}
              </li>
            );
          })}
        </ol>

        {owner && pending.map((p) => (
          <div key={p.user_id} className="pending" style={personVars(p.avatar_color ?? "#FFBE0B")}>
            <div>
              <p style={{ fontWeight: 800, fontSize: "1.6rem", letterSpacing: "-0.03em", lineHeight: 1 }}>{p.display_name}</p>
              <p className="muted" style={{ marginTop: 4 }}>Quiere entrar. ¿Lo dejas pasar?</p>
            </div>
            <div className="row">
              <form action={decideJoinAction.bind(null, slug, p.user_id, true)}><button className="btn small">Aprobar</button></form>
              <form action={decideJoinAction.bind(null, slug, p.user_id, false)}><button className="btn ghost small">No</button></form>
            </div>
          </div>
        ))}

        {owner && (
          <section className="stack" aria-labelledby="inv" style={{ marginTop: 18 }}>
            <div>
              <h2 id="inv" style={{ fontSize: "2rem", letterSpacing: "-0.04em" }}>Invitar</h2>
              <p className="muted" style={{ marginTop: 4 }}>Quien use el código queda pendiente hasta que lo apruebes.</p>
            </div>
            <p className="code-big">{invite ?? "Sin código"}</p>
            {invite && <ShareInvite code={invite} groupName={ctx.name} />}
            <form action={rotateInviteAction.bind(null, slug)}><button className="btn ghost small">Generar otro y anular este</button></form>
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
            <p className="muted small">Un archivo con el historial del grupo: álbumes y reseñas ya revelados y el registro de cambios. Sin contraseñas ni reseñas aún secretas.</p>
            <a className="btn ghost small" href={`/g/${slug}/export`} style={{ width: "fit-content" }}>Descargar respaldo</a>
          </section>
        )}
        {!owner && (
          <form action={leaveGroupAction.bind(null, slug)}><button className="btn danger small">Salir del grupo</button></form>
        )}
      </main>
    </div>
  );
}
