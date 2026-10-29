import { isCrossOrigin } from "@/lib/http/origin";
import { getDb } from "@/lib/db";
import { readJsonLimited } from "@/lib/http/readJsonLimited";
import { currentUser } from "@/lib/session";
import { memberContext } from "@/lib/domain/groups";
import { aiEnabled } from "@/lib/ai/budget";
import { aiInBackground, summarize } from "@/lib/ai/oido";
import { blurbsInBackground, moodsInBackground, nicksInBackground } from "@/lib/ai/moods";
import { extrasInBackground } from "@/lib/music/extras";
import { criticsInBackground } from "@/lib/ai/critics";
import { enqueueAlbumJob } from "@/lib/ai/workQueue";
import { drainAiJobs } from "@/lib/ai/workRunner";

/**
 * Solo el admin: deja listo lo que El Rajao escribe sobre los discos pasados (caras, apodos, resumen del club,
 * créditos, historia de las canciones) y vuelve a investigar las fichas. Cada pieza tiene candado y caché:
 * si no alcanza el tiempo, volver a tocar el botón sigue donde quedó sin repetir ni gastar de más.
 */
export const maxDuration = 300;

export async function POST(req: Request) {
  if (isCrossOrigin(req)) return Response.json({ error: "Origen no autorizado" }, { status: 403 });
  const user = await currentUser();
  if (!user) return Response.json({ error: "No autorizado" }, { status: 401 });
  let data: any;
  try { data = await readJsonLimited<any>(req, 2000); } catch { return Response.json({ error: "Formato incorrecto" }, { status: 400 }); }
  const db = await getDb();
  const ctx = await memberContext(db, user.id, String(data?.slug ?? ""));
  if (!ctx || ctx.role !== "owner") return Response.json({ error: "Solo el admin" }, { status: 403 });
  if (!aiEnabled()) return Response.json({ error: "El Rajao no está conectado en este servidor." }, { status: 400 });
  const started = Date.now();
  const left = () => 270_000 - (Date.now() - started);
  const cycles = await db.query<any>(`SELECT c.id, c.album_id FROM cycles c WHERE c.group_id=$1 AND c.status='revealed' ORDER BY c.ordinal DESC`, [ctx.groupId]);
  const done: string[] = [];
  // 1) Rehacer la investigación (con citas de otros músicos): se encola una sola vez por pedido.
  if (data?.research) {
    for (const c of cycles) {
      await db.query(`DELETE FROM ai_outputs WHERE group_id=$1 AND key = ANY($2::text[])`, [ctx.groupId, [`research3:${c.album_id}`, `fail:webresearch:${c.album_id}`]]);
      await enqueueAlbumJob(db, ctx.groupId, c.album_id, user.id, "album_research", { rerun: true });
    }
    done.push(`investigación encolada (${cycles.length})`);
  }
  // 2) Lo rápido: caras, resumen del club y apodos.
  for (const c of cycles) {
    if (left() < 30_000) break;
    await moodsInBackground(db, user.id, ctx.groupId, c.id).catch(() => {});
    await aiInBackground(db, ctx.groupId, `sum:${c.id}`, () => summarize(db, user.id, c.id)).catch(() => {});
  }
  done.push("caras y resúmenes");
  await nicksInBackground(db, user.id, ctx.groupId).catch(() => {});
  await blurbsInBackground(db, user.id, ctx.groupId).catch(() => {});
  done.push("apodos");
  // 3) Créditos, historia de cada canción y qué escuchar después.
  for (const c of cycles) {
    if (left() < 40_000) break;
    await extrasInBackground(db, user.id, ctx.groupId, c.album_id).catch(() => {});
    await criticsInBackground(db, user.id, ctx.groupId, c.album_id).catch(() => {});
  }
  done.push("fichas y crítica");
  // 4) Con el tiempo que quede, avanzar la cola de investigación.
  if (left() > 60_000) await drainAiJobs(db, { maxJobs: 6, budgetMs: left() - 10_000, jobMs: 50_000 }).catch(() => {});
  const pending = Number((await db.query<any>(`SELECT count(*)::int AS n FROM ai_work_queue WHERE group_id=$1 AND status IN ('pending','running')`, [ctx.groupId]))[0]?.n ?? 0);
  return Response.json({ ok: true, done, pending, seconds: Math.round((Date.now() - started) / 1000) });
}
