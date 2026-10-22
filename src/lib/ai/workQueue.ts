import type { Db } from "../db";

export type AiJobKind = "album_research" | "album_story";
/** Transaction-safe, deduplicated queue. Never triggers a model call inside the transaction. */
export async function enqueueAlbumJob(db: Db, groupId: string, albumId: string, actorId: string, kind: AiJobKind) {
  await db.query(`INSERT INTO ai_work_queue(job_key,group_id,album_id,actor_id,kind)
    VALUES($1,$2,$3,$4,$5) ON CONFLICT(job_key) DO NOTHING`,
    [`${kind}:${groupId}:${albumId}`,groupId,albumId,actorId,kind]);
}
export interface AiWorkItem { id: number; group_id: string; album_id: string; actor_id: string; kind: AiJobKind; attempts: number }
/** Atomic lease prevents two cron workers from claiming the same job. */
export async function claimAiJob(db: Db): Promise<AiWorkItem | null> {
  return db.tx(async t => {
    const rows = await t.query<AiWorkItem>(`SELECT id,group_id,album_id,actor_id,kind,attempts
      FROM ai_work_queue
      WHERE (status='pending' AND available_at<=now()) OR (status='running' AND locked_until<now())
      ORDER BY available_at,id LIMIT 1 FOR UPDATE SKIP LOCKED`);
    const job = rows[0];
    if (!job) return null;
    await t.query(`UPDATE ai_work_queue SET status='running', attempts=attempts+1,
      locked_until=now()+interval '4 minutes' WHERE id=$1`,[job.id]);
    return {...job,attempts:job.attempts+1};
  });
}
export async function completeAiJob(db: Db, id: number) {
  await db.query(`UPDATE ai_work_queue SET status='done',locked_until=NULL,finished_at=now(),last_error=NULL WHERE id=$1`,[id]);
}
export async function retryAiJob(db: Db, job: AiWorkItem, reason: string) {
  const terminal = job.attempts >= 4;
  // Bound backoff, and do not persist private provider error details.
  await db.query(`UPDATE ai_work_queue SET status=$2,locked_until=NULL,
    available_at=now()+($3::int * interval '1 minute'),last_error=$4 WHERE id=$1`,
    [job.id,terminal?'failed':'pending',Math.min(60,5*2**(job.attempts-1)),reason.slice(0,100)]);
}
