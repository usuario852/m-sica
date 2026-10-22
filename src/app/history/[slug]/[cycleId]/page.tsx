import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getDb } from "@/lib/db";

export default async function FormerCycle({ params }: { params: Promise<{ slug: string; cycleId: string }> }) {
  const { slug, cycleId } = await params;
  const user = await requireUser();
  const db = await getDb();
  // Autorización en la propia consulta: no se acepta el ID de un ciclo de otro grupo.
  const [cycle] = await db.query<{ title: string; artist: string; ordinal: number }>(
    `SELECT a.title,a.artist,c.ordinal FROM cycles c JOIN albums a ON a.id=c.album_id
     JOIN groups g ON g.id=c.group_id JOIN memberships m ON m.group_id=g.id
     JOIN reveal_events e ON e.cycle_id=c.id
     WHERE c.id=$1 AND g.slug=$2 AND m.user_id=$3 AND m.status='left'
       AND m.left_at IS NOT NULL AND c.status='revealed' AND e.revealed_at<m.left_at
       AND EXISTS (SELECT 1 FROM membership_periods p WHERE p.group_id=g.id AND p.user_id=m.user_id
         AND e.revealed_at>=p.joined_at AND e.revealed_at<p.left_at)`,
    [cycleId,slug,user.id]);
  if (!cycle) notFound();
  const reviews = await db.query<{ display_name: string; rating: number; quote: string | null; fav_track: string | null }>(
    `SELECT u.display_name,r.rating,r.quote,r.fav_track FROM reviews r JOIN users u ON u.id=r.user_id
     WHERE r.cycle_id=$1 AND r.submitted_at IS NOT NULL AND r.late=false ORDER BY r.submitted_at`, [cycleId]);
  return <main className="main stack">
    <Link href={`/history/${slug}`} className="btn ghost small" style={{alignSelf:"flex-start"}}>← Archivo anterior</Link>
    <div><p className="muted small">CICLO {cycle.ordinal} · SOLO LECTURA</p><h1 className="display-m">{cycle.title}</h1><p className="muted">{cycle.artist}</p></div>
    {reviews.map((r,i)=><article key={i} className="card stack-s"><strong>{r.display_name} · {Number(r.rating).toFixed(1)}/10</strong>
      {r.quote && <p style={{whiteSpace:"pre-wrap"}}>{r.quote}</p>}{r.fav_track && <p className="muted small">Canción favorita: {r.fav_track}</p>}</article>)}
  </main>;
}
