import "server-only";
import type { Db } from "../db";
import { aiEnabled } from "./budget";
import { researchAlbum } from "./research";
import { albumStory } from "./oido";
import { claimAiJob, completeAiJob, enqueueAlbumJob, retryAiJob } from "./workQueue";

/** One bounded job per invocation: safe for short serverless cron runs. */
export async function processOneAiJob(db: Db) {
  if (!aiEnabled()) return { status: "disabled" };
  const job = await claimAiJob(db);
  if (!job) return { status: "idle" };
  try {
    // Check current group membership: never use an actor who has left the club.
    const member = await db.query(`SELECT 1 FROM memberships WHERE group_id=$1 AND user_id=$2 AND status='active'`,[job.group_id,job.actor_id]);
    if (!member.length) throw new Error("actor_unavailable");
    if (job.kind === "album_research") {
      await researchAlbum(db,job.actor_id,job.album_id);
      await enqueueAlbumJob(db,job.group_id,job.album_id,job.actor_id,"album_story");
    } else await albumStory(db,job.actor_id,job.album_id);
    await completeAiJob(db,job.id);
    return { status: "done", kind: job.kind };
  } catch (error) {
    const reason = error instanceof Error && error.message === "actor_unavailable" ? "actor_unavailable" : "provider_or_processing_error";
    await retryAiJob(db,job,reason);
    return { status: "retry", kind: job.kind };
  }
}
