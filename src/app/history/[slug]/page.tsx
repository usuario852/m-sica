import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getDb } from "@/lib/db";

export const metadata = { title: "Archivo de grupo anterior" };

export default async function FormerGroupArchive({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await requireUser();
  const db = await getDb();
  const [membership] = await db.query<{ group_id: string; name: string; left_at: Date | null }>(
    `SELECT g.id AS group_id,g.name,m.left_at FROM memberships m JOIN groups g ON g.id=m.group_id
     WHERE g.slug=$1 AND m.user_id=$2 AND m.status='left' AND m.left_at IS NOT NULL`, [slug,user.id]);
  if (!membership) notFound();
  const items = await db.query<{ id: string; title: string; artist: string; ordinal: number; revealed_at: Date; mean: number | null }>(
    `SELECT c.id,a.title,a.artist,c.ordinal,e.revealed_at,
       (SELECT round(avg(r.rating)::numeric,1)::float8 FROM reviews r WHERE r.cycle_id=c.id AND r.submitted_at IS NOT NULL AND r.late=false) AS mean
     FROM cycles c JOIN albums a ON a.id=c.album_id JOIN reveal_events e ON e.cycle_id=c.id
     WHERE c.group_id=$1 AND c.status='revealed' AND e.revealed_at <= $2
       AND EXISTS (SELECT 1 FROM membership_periods p WHERE p.group_id=c.group_id AND p.user_id=$3
         AND e.revealed_at >= p.joined_at AND e.revealed_at < p.left_at)
     ORDER BY e.revealed_at DESC`, [membership.group_id,membership.left_at,user.id]);
  return <main className="main stack">
    <Link href="/onboarding" className="btn ghost small" style={{alignSelf:"flex-start"}}>← Mis grupos</Link>
    <div><p className="muted small">SOLO LECTURA · GRUPO ANTERIOR</p><h1 className="display-m">{membership.name}</h1>
    <p className="muted">Puedes consultar los álbumes revelados durante tus periodos de pertenencia. No se muestran revelaciones ocurridas mientras estabas fuera.</p></div>
    {items.length === 0 ? <p className="muted">No hay álbumes revelados durante tus periodos de pertenencia.</p> :
      <div className="stack-s">{items.map(i => <Link className="card" key={i.id} href={`/history/${slug}/${i.id}`}>
        <strong>{i.title}</strong><p className="muted small">{i.artist} · Ciclo {i.ordinal} · {i.mean === null ? "Sin puntuaciones" : `${i.mean.toFixed(1)}/10`}</p>
      </Link>)}</div>}
  </main>;
}
