import Link from "next/link";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { listTrajectoryMembers } from "@/lib/domain/memberTrajectory";
import Rajao, { defaultFace } from "@/components/rx/Rajao";
import { Ic } from "@/components/rx/Ic";

export const metadata = { title: "Perfiles musicales" };

export default async function Profiles({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { user, ctx } = await requireGroup(slug);
  const members = await listTrajectoryMembers(await getDb(), user.id, ctx.groupId);
  return (
    <main className="rx-main push">
      <div className="topbar"><Link className="back press" href={`/g/${slug}/members`}><Ic.back />Club</Link></div>
      <h1 className="ttlA disp">Perfiles</h1>
      <p className="sub">Lo que escribió cada uno y cómo fue cambiando</p>
      <div className="tj-list">
        {members.map((m) => (
          <Link key={m.id} href={`/g/${slug}/perfiles/${m.id}`} className="tj-mem glass press">
            <Rajao face={defaultFace(m.id)} label={m.color} />
            <span className="tj-txt"><b>{m.name}{m.id === user.id ? " · tú" : ""}</b><small>{m.reviewed === 1 ? "1 reseña revelada" : `${m.reviewed} reseñas reveladas`}</small></span>
            <Ic.chev />
          </Link>
        ))}
      </div>
    </main>
  );
}
