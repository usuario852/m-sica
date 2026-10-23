import { visibleCycleSql } from "@/lib/domain/visibility";
import Link from "next/link";
import InstallApp from "@/components/InstallApp";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { listMembers } from "@/lib/domain/groups";
import { groupStats } from "@/lib/domain/archive";
import { leaveGroupAction } from "@/app/actions";
import Rajao, { defaultFace } from "@/components/rx/Rajao";
import { MeButton } from "@/components/rx/Bits";
import { Ic } from "@/components/rx/Ic";

export const metadata = { title: "Club" };

const f1 = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));

export default async function Club({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug } = await params;
  const q = await searchParams;
  const { user, ctx } = await requireGroup(slug);
  const db = await getDb();
  const members = await listMembers(db, ctx.groupId);
  const stats = await groupStats(db, user.id, ctx.groupId);
  const cyc = (await db.query<any>(`SELECT c.picker_id, a.title FROM cycles c LEFT JOIN albums a ON a.id=c.album_id WHERE c.group_id=$1 AND c.status<>'revealed' ORDER BY c.ordinal DESC LIMIT 1`, [ctx.groupId]))[0];
  const last = (await db.query<any>(`SELECT c.id, a.title FROM cycles c JOIN albums a ON a.id=c.album_id WHERE c.group_id=$1 AND ${visibleCycleSql("c", "$2")} ORDER BY c.revealed_at DESC LIMIT 1`, [ctx.groupId, user.id]))[0];
  const lastR = last ? new Map((await db.query<any>(`SELECT user_id, rating FROM reviews WHERE cycle_id=$1 AND submitted_at IS NOT NULL AND late=false`, [last.id])).map((r: any) => [r.user_id, Number(r.rating)])) : new Map<string, number>();
  const n = members.length;
  const start = Math.max(0, members.findIndex((m) => m.user_id === cyc?.picker_id));
  const rotation = members.map((_, k) => members[(start + k) % n]);
  const turn = (k: number) => (k === 0 ? "Recomienda ahora" : k === 1 ? "Le toca después" : `En ${k === 2 ? "dos" : k === 3 ? "tres" : k} semanas`);

  // Apodo según cómo pone nota (comparado con el resto del club).
  const means = stats.perMember.filter((p) => p.mean != null && p.given >= 2);
  const hi = means.length >= 2 ? means.reduce((a, b) => (b.mean! > a.mean! ? b : a)) : null;
  const lo = means.length >= 2 ? means.reduce((a, b) => (b.mean! < a.mean! ? b : a)) : null;
  const apodo = (id: string) => {
    const p = stats.perMember.find((x) => x.userId === id);
    if (!p || p.given < 2) return "todavía sin apodo";
    if (hi && p.userId === hi.userId) return "el generoso";
    if (lo && p.userId === lo.userId) return "el exigente";
    return p.picked >= Math.max(...stats.perMember.map((x) => x.picked)) && p.picked > 0 ? "el que más trae" : "el del medio";
  };
  const pairs = [...stats.compat].sort((a, b) => b.score - a.score);

  return (
    <main className="rx-main">
      <div className="topbar"><span className="eyebrow">{n} integrantes · {stats.albums} discos</span><MeButton userId={user.id} color={user.avatarColor} /></div>
      <h1 className="ttlA disp">Club</h1>
      <p className="sub">{last ? <>En orden de turno. La nota es la que cada uno le puso a <b>{last.title}</b>, el último disco revelado.</> : "En orden de turno."}</p>
      {(q.e || q.m) && <div className={`rflash ${q.e ? "err" : ""}`} role={q.e ? "alert" : "status"}>{q.e ?? q.m}</div>}

      <div className="mems">
        {rotation.map((m, k) => {
          const v = lastR.get(m.user_id);
          return (
            <Link key={m.user_id} href={`/g/${slug}/perfiles/${m.user_id}`} className={`mem glass press ${k === 0 ? "now" : ""}`}>
              <span className="turn">{turn(k)}</span>
              <Rajao face={defaultFace(m.user_id)} label={m.avatar_color} />
              <div>
                <b>{m.display_name}{m.user_id === user.id ? " · tú" : ""}</b>
                <span>{apodo(m.user_id)}</span>
                {k === 0 && cyc?.title && <span>Eligió {cyc.title}</span>}
              </div>
              {last && <span className="avg disp num">{v != null ? f1(v) : "–"}<small>{last.title}</small></span>}
            </Link>
          );
        })}
      </div>

      {pairs.length > 0 && (
        <>
          <h2 className="h2 disp">Quién piensa parecido</h2>
          <p className="sub">Qué tan cerca suelen estar sus notas, con al menos tres discos en común.</p>
          <div className="aff">
            {pairs.slice(0, 6).map((p, i) => {
              const A = members.find((m) => m.display_name === p.a), B = members.find((m) => m.display_name === p.b);
              return (
                <div className="pair" key={`${p.a}-${p.b}`}>
                  <span className="two"><span className="av" style={{ ["--pc" as string]: A?.avatar_color ?? "#888" }}>{p.a.charAt(0).toUpperCase()}</span><span className="av" style={{ ["--pc" as string]: B?.avatar_color ?? "#888" }}>{p.b.charAt(0).toUpperCase()}</span></span>
                  <span className="nm">{p.a} y {p.b}</span>
                  <span className="v disp num">{p.score}%</span>
                  <span className="tr"><b style={{ width: `${Math.max(6, p.score)}%`, animationDelay: `${0.15 * i}s` }} /></span>
                </div>
              );
            })}
          </div>
        </>
      )}

      <Link className="lastrev glass press" href={`/g/${slug}/perfiles`} style={{ marginTop: 22 }}>
        <Rajao face="pensando" label={ctx.role === "owner" ? user.avatarColor : "#E5D79B"} className="sm" />
        <div><b>Perfiles musicales</b><span>Lo que cada uno escribió y cómo fue cambiando</span></div>
        <Ic.chev />
      </Link>
      <div style={{ marginTop: 16 }}><InstallApp /></div>
      {ctx.role !== "owner" && (
        <form action={leaveGroupAction.bind(null, slug)} style={{ marginTop: 28 }}><button className="lnk" type="submit" style={{ color: "#c62828" }}>Salir del club</button></form>
      )}
    </main>
  );
}
