import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { getRevealPayload } from "@/lib/domain/reveal";
import { DomainError } from "@/lib/domain/errors";
import FourPerspectives from "@/components/FourPerspectives";

export const metadata = { title: "Revelación" };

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
  if (!own[0]) redirect(`/g/${slug}`);
  return (
    <FourPerspectives payload={payload} autoplay={user.autoplayReveal} exitHref={`/g/${slug}/archive/${cycleId}`} groupName={ctx.name} />
  );
}
