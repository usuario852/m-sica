import { getDb } from "@/lib/db";
import { drainAiJobs } from "@/lib/ai/workRunner";
import { enqueueAlbumJob, queueStats } from "@/lib/ai/workQueue";
import { aiEnabled } from "@/lib/ai/budget";
import { extrasInBackground } from "@/lib/music/extras";
import { criticsInBackground } from "@/lib/ai/critics";
import { trajectoriesInBackground } from "@/lib/ai/trajectory";
import { blurbsInBackground } from "@/lib/ai/moods";
import { genresInBackground } from "@/lib/music/genres";
export const dynamic = "force-dynamic";
export const maxDuration = 300;
/**
 * Todos los días, sin que nadie toque nada: deja al día la investigación de cada disco (con la versión nueva),
 * los créditos y datos, la crítica y la lectura de cada perfil. Exige CRON_SECRET.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`)
    return Response.json({ error: "No autorizado" }, { status: 401 });
  const db = await getDb();
  const started = Date.now();
  const left = () => 280_000 - (Date.now() - started);
  if (aiEnabled()) {
    // Discos de la semana o ya revelados cuya investigación es de la versión anterior: a la cola (una vez).
    const stale = await db.query<{ group_id: string; album_id: string; owner: string }>(
      `SELECT DISTINCT c.group_id, c.album_id, (SELECT m.user_id FROM memberships m WHERE m.group_id=c.group_id AND m.role='owner' AND m.status='active' LIMIT 1) AS owner
         FROM cycles c JOIN albums a ON a.id=c.album_id
        WHERE c.status IN ('listening','revealed') AND NOT a.is_fixture
          AND NOT EXISTS (SELECT 1 FROM ai_outputs o WHERE o.key = 'research3:' || c.album_id::text)
        LIMIT 30`);
    for (const s of stale) if (s.owner) await enqueueAlbumJob(db, s.group_id, s.album_id, s.owner, "album_research", { rerun: true }).catch(() => {});
    const done = await db.query<{ group_id: string; album_id: string; owner: string }>(
      `SELECT DISTINCT c.group_id, c.album_id, (SELECT m.user_id FROM memberships m WHERE m.group_id=c.group_id AND m.role='owner' AND m.status='active' LIMIT 1) AS owner
         FROM cycles c JOIN albums a ON a.id=c.album_id WHERE c.status='revealed' AND NOT a.is_fixture LIMIT 40`);
    for (const d of done) {
      if (left() < 200_000 || !d.owner) break;
      await extrasInBackground(db, d.owner, d.group_id, d.album_id).catch(() => {});
      await criticsInBackground(db, d.owner, d.group_id, d.album_id).catch(() => {});
      await genresInBackground(db, d.owner, d.group_id, d.album_id).catch(() => {});
    }
    const groups = [...new Set(done.map((d) => `${d.group_id}|${d.owner}`))];
    for (const g of groups) {
      if (left() < 190_000) break;
      const [groupId, owner] = g.split("|");
      if (owner) await trajectoriesInBackground(db, owner, groupId).catch(() => {});
      if (owner) await blurbsInBackground(db, owner, groupId).catch(() => {});
    }
  }
  const results = await drainAiJobs(db, { maxJobs: 6, budgetMs: Math.max(0, left()), jobMs: 170_000 });
  return Response.json({ results, queue: await queueStats(db) }, { headers: { "Cache-Control": "no-store" } });
}
