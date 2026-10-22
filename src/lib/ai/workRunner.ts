import "server-only";
import type { Db } from "../db";
import { aiEnabled } from "./budget";
import { researchAlbum } from "./research";
import { albumStory } from "./oido";
import { claimAiJob, completeAiJob, enqueueAlbumJob, queueBreakerOpen, retryAiJob } from "./workQueue";

/** Un trabajo acotado por invocación: seguro para funciones serverless cortas. */
export async function processOneAiJob(db: Db) {
  if (!aiEnabled()) return { status: "disabled" as const };
  if (await queueBreakerOpen(db)) return { status: "paused" as const };
  const job = await claimAiJob(db);
  if (!job) return { status: "idle" as const };
  try {
    // Nunca actuar en nombre de alguien que ya salió del club.
    const member = await db.query(`SELECT 1 FROM memberships WHERE group_id=$1 AND user_id=$2 AND status='active'`, [job.group_id, job.actor_id]);
    if (!member.length) throw new Error("actor_unavailable");
    if (job.kind === "album_research") {
      await researchAlbum(db, job.actor_id, job.album_id);
      await enqueueAlbumJob(db, job.group_id, job.album_id, job.actor_id, "album_story", { rerun: true });
    } else await albumStory(db, job.actor_id, job.album_id);
    const owned = await completeAiJob(db, job);
    return { status: owned ? ("done" as const) : ("lease_lost" as const), kind: job.kind };
  } catch (error) {
    const reason = error instanceof Error && error.message === "actor_unavailable" ? "actor_unavailable" : "provider_or_processing_error";
    await retryAiJob(db, job, reason);
    return { status: "retry" as const, kind: job.kind };
  }
}

/**
 * Drena la cola mientras quede tiempo. Se llama tras eventos (revelación, importación, corrección) con `after()`,
 * y desde los crons/planificador externo como respaldo. Nunca empieza un trabajo si no hay margen para terminarlo.
 */
export async function drainAiJobs(db: Db, opts: { maxJobs?: number; budgetMs?: number; jobMs?: number } = {}) {
  const started = Date.now();
  const maxJobs = opts.maxJobs ?? 3, budget = opts.budgetMs ?? 50_000, perJob = opts.jobMs ?? 25_000;
  const results: Awaited<ReturnType<typeof processOneAiJob>>[] = [];
  while (results.length < maxJobs && Date.now() - started + perJob <= budget) {
    const r = await processOneAiJob(db);
    results.push(r);
    if (r.status !== "done" && r.status !== "retry") break;
  }
  return results;
}
