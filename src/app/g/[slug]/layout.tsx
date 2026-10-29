import { visibleCycleSql } from "@/lib/domain/visibility";
import { requireGroup } from "@/lib/session";
import PullToRefresh from "@/components/PullToRefresh";
import LiquidNav from "@/components/LiquidNav";
import PendingRevealGate from "@/components/PendingRevealGate";
import { getDb } from "@/lib/db";
import { after } from "next/server";
import { Suspense } from "react";
import Living from "@/components/rx/Living";
import Boil from "@/components/rx/Boil";
import { Toaster } from "@/components/rx/Bits";
import NavProgress from "@/components/rx/NavProgress";
import { RajaoDefs } from "@/components/rx/Rajao";
import { schemeVars } from "@/lib/scheme";
import RajaoSheet from "@/components/rx/RajaoSheet";
import LastGroup from "@/components/rx/LastGroup";
import EdgeBack from "@/components/rx/EdgeBack";

export default async function GroupLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { user, ctx } = await requireGroup(slug);
  const db = await getDb();
  // Respaldo sin cron: si hay trabajo del Rajao vencido, se procesa UNO tras responder (deduplicado por lease).
  after(async () => {
    try {
      const due = await db.query(`SELECT 1 FROM ai_work_queue WHERE group_id=$1 AND ((status='pending' AND available_at<=now()) OR (status='running' AND locked_until<now())) LIMIT 1`, [ctx.groupId]);
      if (due.length) {
        const { processOneAiJob } = await import("@/lib/ai/workRunner");
        await processOneAiJob(db);
      }
    } catch { /* nunca rompe la navegación */ }
    try {
      // Portadas sin colores (p. ej. sacadas de Wikipedia): se leen sus colores una vez, sin pisar nada.
      const [np] = await db.query<{ id: string; cover_url: string }>(`SELECT id, cover_url FROM albums WHERE group_id=$1 AND cover_url IS NOT NULL AND palette IS NULL AND NOT is_fixture LIMIT 1`, [ctx.groupId]);
      if (np) {
        const { paletteFromUrl } = await import("@/lib/palette");
        const pal = await paletteFromUrl(np.cover_url).catch(() => null);
        if (pal?.length) await db.query(`UPDATE albums SET palette=$2::jsonb WHERE id=$1 AND palette IS NULL`, [np.id, JSON.stringify(pal)]);
      }
    } catch { /* sin colores: se usa el de quien lo eligió */ }
    try {
      // Recordatorio de 24 h sin depender del cron (idempotente por reclamación en push_sent).
      const { remindMissing } = await import("@/lib/push");
      await remindMissing(db, new Date(), { groupId: ctx.groupId });
    } catch { /* sin VAPID o sin suscripciones: no pasa nada */ }
  });
  // Solo una revelación REAL activada por el propietario (no los ciclos históricos importados).
  // Se abre sola una única vez: si ya la empezaste a ver (aunque sea la primera escena), no vuelve a abrirse.
  const [pending] = await db.query<{ id: string }>(`
    SELECT c.id FROM cycles c JOIN reveal_events e ON e.cycle_id=c.id
    JOIN memberships m ON m.group_id=c.group_id AND m.user_id=$2 AND m.status='active' AND m.joined_at<=e.revealed_at
    LEFT JOIN reveal_views v ON v.cycle_id=c.id AND v.user_id=$2
    WHERE c.group_id=$1 AND ${visibleCycleSql("c", "$2")} AND v.cycle_id IS NULL
    ORDER BY e.revealed_at DESC LIMIT 1`, [ctx.groupId, user.id]);
  // Color vivo de la semana: la portada del disco en curso (o el color de quien elige mientras no hay disco).
  const [week] = await db.query<{ palette: unknown; color: string | null }>(`
    SELECT a.palette, u.avatar_color AS color FROM cycles c JOIN users u ON u.id=c.picker_id LEFT JOIN albums a ON a.id=c.album_id
    WHERE c.group_id=$1 ORDER BY (c.status<>'revealed') DESC, c.ordinal DESC LIMIT 1`, [ctx.groupId]);
  const fallback = week?.color ?? user.avatarColor ?? "#3A5BFF";
  return (
    <div className="rx" style={schemeVars(week?.palette, fallback)}>
      <Living palette={week?.palette ?? null} fallback={fallback} />
      <div className="rx-grain" aria-hidden="true" />
      <RajaoDefs />
      <Boil />
      <Toaster />
      <LastGroup slug={slug} />
      <EdgeBack />
      <Suspense fallback={null}><NavProgress /></Suspense>
      <PendingRevealGate slug={slug} cycleId={pending?.id ?? null} />
      <div className="rx-page">{children}</div>
      <Suspense fallback={null}><RajaoSheet slug={slug} label={user.avatarColor ?? "#E5D79B"} /></Suspense>
      <Suspense fallback={null}><LiquidNav slug={slug} owner={ctx.role === "owner"} /></Suspense>
      <PullToRefresh />
    </div>
  );
}
