import { getDb } from "@/lib/db";
import { drainAiJobs } from "@/lib/ai/workRunner";
import { queueStats } from "@/lib/ai/workQueue";
export const dynamic = "force-dynamic";
export const maxDuration = 120;
/** Respaldo de la cola de Oído (cron diario de Vercel Hobby o planificador externo). Exige CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`)
    return Response.json({ error: "No autorizado" }, { status: 401 });
  const db = await getDb();
  const results = await drainAiJobs(db, { maxJobs: 4, budgetMs: 100_000 });
  return Response.json({ results, queue: await queueStats(db) }, { headers: { "Cache-Control": "no-store" } });
}
