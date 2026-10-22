import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { getRevealPayload } from "@/lib/domain/reveal";
import { DomainError } from "@/lib/domain/errors";
import WrappedReveal from "@/components/WrappedReveal";
import { loadWrapped } from "@/lib/domain/wrapped";
import { canReadRevealedCycle } from "@/lib/domain/groups";
import { getPredictionResults } from "@/lib/domain/predictions";
import { getWrappedAI, wrappedInBackground } from "@/lib/ai/oido";
import { aiEnabled } from "@/lib/ai/budget";
import { after } from "next/server";

export const metadata = { title: "Revelación" };
export const maxDuration = 60;

export default async function RevealPage({ params }: { params: Promise<{ slug: string; cycleId: string }> }) {
  const { slug, cycleId } = await params;
  const { user, ctx } = await requireGroup(slug);
  const db = await getDb();
  if (!/^[0-9a-f-]{36}$/i.test(cycleId)) redirect(`/g/${slug}`);
  let payload;
  try {
    payload = await getRevealPayload(db, user.id, cycleId);
  } catch (e) {
    if (e instanceof DomainError) redirect(`/g/${slug}?e=${encodeURIComponent(e.code === "NOT_REVEALED" ? "La revelación aún no ocurrió." : e.message)}`);
    throw e;
  }
  const own = await db.query(`SELECT 1 FROM cycles WHERE id=$1 AND group_id=$2`, [cycleId, ctx.groupId]);
  if (!own[0] || !(await canReadRevealedCycle(db,ctx.groupId,user.id,cycleId))) redirect(`/g/${slug}`);
  const wrapped = await loadWrapped(db, cycleId, user.id);
  const [view] = await db.query<{ last_scene: number; completed_at: Date | null }>(`SELECT last_scene, completed_at FROM reveal_views WHERE cycle_id=$1 AND user_id=$2`, [cycleId, user.id]);
  // Repetir una revelación ya completada empieza desde el principio; una interrumpida se reanuda.
  const resumeAt = view && !view.completed_at ? Number(view.last_scene) : 0;
  const wai = await getWrappedAI(db, cycleId);
  if (wai?.coinciden) wrapped.coinciden = { tema: wai.coinciden.tema, citas: wai.coinciden.citas.map((c) => ({ ...c, color: payload.perspectives.find((p) => p.name === c.name)?.color ?? "#888" })) };
  if (wai?.pregunta && wrapped.choque) wrapped.choque.pregunta = wai.pregunta;
  if (!wai && aiEnabled() && payload.perspectives.length >= 2) after(() => wrappedInBackground(db, user.id, cycleId, wrapped.choque ? { a: wrapped.choque.a.name, b: wrapped.choque.b.name } : null));
  const predictionRes = await getPredictionResults(db, cycleId, payload.stats.mean);
  return (
    <WrappedReveal payload={payload} wrapped={wrapped} autoplay={user.autoplayReveal} resumeAt={resumeAt} exitHref={`/g/${slug}/archive/${cycleId}`} groupName={ctx.name} slug={slug} predictionWinner={predictionRes.winner} />
  );
}
