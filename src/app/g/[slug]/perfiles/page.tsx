import Link from "next/link";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { listTrajectoryMembers } from "@/lib/domain/memberTrajectory";
import TopBar from "@/components/TopBar";
import { personVars } from "@/lib/people";
import s from "./trajectory.module.css";

export const metadata = { title: "Perfiles musicales" };

export default async function Profiles({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { user, ctx } = await requireGroup(slug);
  const members = await listTrajectoryMembers(await getDb(), user.id, ctx.groupId);
  return (
    <div className="ground-page grain">
      <main className="main stack">
        <TopBar slug={slug} me={{ name: user.displayName, color: user.avatarColor }} />
        <Link href={`/g/${slug}/archive`} className="link-more">← Archivo</Link>
        <header className={s.heading}>
          <p className={s.eyebrow}>El Rajao · Historia del club</p>
          <h1 className="display-m">Perfiles musicales</h1>
          <p>Los discos van dejando huella. Aquí puedes recorrer lo que cada integrante escribió y cómo fueron cambiando sus opiniones, sin reescribir ninguna reseña.</p>
        </header>
        <div className={s.memberList}>
          {members.map((m, idx) => (
            <Link key={m.id} href={`/g/${slug}/perfiles/${m.id}`} className={s.memberLink} style={personVars(m.color)}>
              <span className={s.memberIndex}>{String(idx + 1).padStart(2, "0")}</span>
              <span className={s.memberIdentity}><strong>{m.name}{m.id === user.id ? " · Tú" : ""}</strong><small>{m.reviewed === 1 ? "1 reseña revelada" : `${m.reviewed} reseñas reveladas`}</small></span>
              <span className={s.memberArrow} aria-hidden="true">↗</span>
            </Link>
          ))}
        </div>
        <p className="small muted">Solo aparecen integrantes activos de este club. La lectura del Rajao se genera por decisión del usuario y nunca usa opiniones aún secretas.</p>
      </main>
    </div>
  );
}
