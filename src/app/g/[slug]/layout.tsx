import { visibleCycleSql } from "@/lib/domain/visibility";
import Link from "next/link";
import { requireGroup } from "@/lib/session";
import NavLinks from "@/components/NavLinks";
import { Avatar } from "@/components/ui";
import Disc, { BRAND_SLICES } from "@/components/Disc";
import PullToRefresh from "@/components/PullToRefresh";
import LiquidNav from "@/components/LiquidNav";
import PendingRevealGate from "@/components/PendingRevealGate";
import { getDb } from "@/lib/db";
import { after } from "next/server";

export default async function GroupLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { user, ctx } = await requireGroup(slug);
  const db = await getDb();
  // Respaldo sin cron: si hay trabajo de Oído vencido, se procesa UNO tras responder (deduplicado por lease).
  after(async () => {
    try {
      const due = await db.query(`SELECT 1 FROM ai_work_queue WHERE group_id=$1 AND ((status='pending' AND available_at<=now()) OR (status='running' AND locked_until<now())) LIMIT 1`, [ctx.groupId]);
      if (due.length) {
        const { processOneAiJob } = await import("@/lib/ai/workRunner");
        await processOneAiJob(db);
      }
    } catch { /* nunca rompe la navegación */ }
    try {
      // Recordatorio de 24 h sin depender del cron (idempotente por reclamación en push_sent).
      const { remindMissing } = await import("@/lib/push");
      await remindMissing(db, new Date(), { groupId: ctx.groupId });
    } catch { /* sin VAPID o sin suscripciones: no pasa nada */ }
  });
  // Solo una revelación REAL activada por el propietario (no los ciclos históricos importados).
  const [pending] = await db.query<{ id: string }>(`
    SELECT c.id FROM cycles c JOIN reveal_events e ON e.cycle_id=c.id
    JOIN memberships m ON m.group_id=c.group_id AND m.user_id=$2 AND m.status='active' AND m.joined_at<=e.revealed_at
    LEFT JOIN reveal_views v ON v.cycle_id=c.id AND v.user_id=$2
    WHERE c.group_id=$1 AND ${visibleCycleSql("c", "$2")} AND v.completed_at IS NULL
    ORDER BY e.revealed_at DESC LIMIT 1`, [ctx.groupId, user.id]);
  return (
    <div className="shell">
      <PendingRevealGate slug={slug} cycleId={pending?.id ?? null} />
      <aside className="side">
        <div>
          <Link href={`/g/${slug}`} className="wordmark"><Disc slices={BRAND_SLICES} size={28} /><span>musica</span></Link>
          <p className="muted small" style={{ marginTop: 4 }}>{ctx.name}</p>
        </div>
        <NavLinks slug={slug} variant="side" />
        <div style={{ marginTop: "auto" }}>
          <Link href="/settings" className="row" style={{ textDecoration: "none" }}>
            <Avatar name={user.displayName} color={user.avatarColor} />
            <span><strong>{user.displayName}</strong><br /><span className="muted small">Ajustes</span></span>
          </Link>
        </div>
      </aside>
      <div>
        {children}
      </div>
      <LiquidNav slug={slug} />
      <PullToRefresh />
    </div>
  );
}
