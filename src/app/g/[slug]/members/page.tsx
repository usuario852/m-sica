import { visibleCycleSql } from "@/lib/domain/visibility";
import Link from "next/link";
import InstallApp from "@/components/InstallApp";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { listMembers } from "@/lib/domain/groups";
import { groupStats } from "@/lib/domain/archive";
import { leaveGroupAction } from "@/app/actions";
import Rajao, { defaultFace, FACE_WORD } from "@/components/rx/Rajao";
import { after } from "next/server";
import { blurbs, blurbsInBackground, lastMoods, moodsInBackground, nicks, nicksInBackground } from "@/lib/ai/moods";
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
  const { moods } = await lastMoods(db, user.id, ctx.groupId);
  const nk = await nicks(db, ctx.groupId);
  const bl = await blurbs(db, ctx.groupId);
  if (last) after(async () => { await moodsInBackground(db, user.id, ctx.groupId, last.id); await nicksInBackground(db, user.id, ctx.groupId); await blurbsInBackground(db, user.id, ctx.groupId); });
  const n = members.length;
  const start = Math.max(0, members.findIndex((m) => m.user_id === cyc?.picker_id));
  const rotation = members.map((_, k) => members[(start + k) % n]);
  const turn = (k: number) => (k === 0 ? "Recomienda ahora" : k === 1 ? "Le toca después" : `En ${k === 2 ? "dos" : k === 3 ? "tres" : k} semanas`);

  // Apodo según cómo pone nota (comparado con el resto del club).
  const means = stats.perMember.filter((p) => p.mean != null && p.given >= 2);
  const hi = means.length >= 2 ? means.reduce((a, b) => (b.mean! > a.mean! ? b : a)) : null;
  const lo = means.length >= 2 ? means.reduce((a, b) => (b.mean! < a.mean! ? b : a)) : null;
  const apodo = (id: string) => {
    if (nk[id]) return nk[id].text;
    const p = stats.perMember.find((x) => x.userId === id);
    if (!p || p.given < 2) return "todavía sin apodo";
    if (hi && p.userId === hi.userId) return "el generoso";
    if (lo && p.userId === lo.userId) return "el exigente";
    return p.picked >= Math.max(...stats.perMember.map((x) => x.picked)) && p.picked > 0 ? "el que más trae" : "el del medio";
  };

  return (
    <main className="rx-main">
      <div className="topbar"><span className="eyebrow">{n} integrantes · {stats.albums} discos</span><MeButton userId={user.id} color={user.avatarColor} /></div>
      <h1 className="ttlA disp">Club</h1>
      <p className="sub">{last ? <>Por turno · notas de <b>{last.title}</b></> : "Por turno"}</p>
      {(q.e || q.m) && <div className={`rflash ${q.e ? "err" : ""}`} role={q.e ? "alert" : "status"}>{q.e ?? q.m}</div>}

      <div className="mems">
        {rotation.map((m, k) => {
          const v = lastR.get(m.user_id);
          const mood = moods[m.user_id];
          return (
            <Link key={m.user_id} href={`/g/${slug}/perfiles/${m.user_id}`} className={`mem glass press ${k === 0 ? "now" : ""}`}>
              <span className="turn">{turn(k)}</span>
              <Rajao face={mood?.face ?? defaultFace(m.user_id)} label={m.avatar_color} title={mood ? `Quedó ${FACE_WORD[mood.face]}` : undefined} />
              <div>
                <b>{m.display_name}{m.user_id === user.id ? " · tú" : ""}</b>
                <span className="nick">«{apodo(m.user_id)}»</span>
                {bl[m.user_id] && <span className="why">{bl[m.user_id]}</span>}
                {k === 0 && cyc?.title && <span>Eligió {cyc.title}</span>}
              </div>
              {last && <span className="avg disp num" aria-label={`Nota a ${last.title}: ${v != null ? f1(v) : "sin nota"}`}>{v != null ? f1(v) : "–"}</span>}
            </Link>
          );
        })}
      </div>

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
