import type { Db } from "../db";

export type AiJobKind = "album_research" | "album_story";

/**
 * Cola persistente e idempotente. Nunca llama a un modelo dentro de la transacción que encola.
 * - Sin `rerun`: un trabajo ya existente (pendiente, en curso o terminado) no se duplica.
 * - Con `rerun` (evento que invalida el resultado: corrección histórica, edición de álbum, importación):
 *   un trabajo terminado/fallido vuelve a pendiente con intentos a cero; uno en curso queda marcado
 *   para repetirse al terminar. Nunca hay dos filas para el mismo trabajo.
 */
export async function enqueueAlbumJob(db: Db, groupId: string, albumId: string, actorId: string, kind: AiJobKind, opts: { rerun?: boolean } = {}) {
  await db.query(`INSERT INTO ai_work_queue(job_key,group_id,album_id,actor_id,kind)
    VALUES($1,$2,$3,$4,$5)
    ON CONFLICT(job_key) DO UPDATE SET
      status = CASE WHEN ai_work_queue.status IN ('done','failed') THEN 'pending' ELSE ai_work_queue.status END,
      attempts = CASE WHEN ai_work_queue.status IN ('done','failed') THEN 0 ELSE ai_work_queue.attempts END,
      available_at = CASE WHEN ai_work_queue.status IN ('done','failed') THEN now() ELSE ai_work_queue.available_at END,
      rerun_requested = (ai_work_queue.status = 'running'),
      actor_id = EXCLUDED.actor_id, updated_at = now()
    WHERE $6::boolean`,
    [`${kind}:${groupId}:${albumId}`, groupId, albumId, actorId, kind, opts.rerun === true]);
}

/** Encola (o re-encola) la investigación solo si el álbum ya tiene un ciclo revelado: antes no hay nada que investigar. */
export async function requestAlbumResearch(db: Db, groupId: string, albumId: string, actorId: string) {
  const revealed = await db.query(`SELECT 1 FROM cycles WHERE group_id=$1 AND album_id=$2 AND status='revealed' LIMIT 1`, [groupId, albumId]);
  if (!revealed.length) return false;
  await enqueueAlbumJob(db, groupId, albumId, actorId, "album_research", { rerun: true });
  return true;
}

export interface AiWorkItem { id: number; group_id: string; album_id: string; actor_id: string; kind: AiJobKind; attempts: number; lease_id: string }

export const LEASE_MINUTES = 4;
export const MAX_ATTEMPTS = 4;

/** Lease atómico con token: dos workers no pueden reclamar el mismo trabajo. */
export async function claimAiJob(db: Db): Promise<AiWorkItem | null> {
  return db.tx(async (t) => {
    const rows = await t.query<Omit<AiWorkItem, "lease_id">>(`SELECT id,group_id,album_id,actor_id,kind,attempts
      FROM ai_work_queue
      WHERE (status='pending' AND available_at<=now()) OR (status='running' AND locked_until<now())
      ORDER BY available_at,id LIMIT 1 FOR UPDATE SKIP LOCKED`);
    const job = rows[0];
    if (!job) return null;
    // Un lease expirado cuenta como intento: un trabajo que siempre agota el tiempo termina en 'failed'.
    if (job.attempts >= MAX_ATTEMPTS) {
      await t.query(`UPDATE ai_work_queue SET status='failed', locked_until=NULL, lease_id=NULL, last_error='lease_expired', updated_at=now() WHERE id=$1`, [job.id]);
      return null;
    }
    const [lease] = await t.query<{ lease_id: string }>(`UPDATE ai_work_queue SET status='running', attempts=attempts+1,
      locked_until=now()+($2::int * interval '1 minute'), lease_id=gen_random_uuid(), rerun_requested=false, updated_at=now()
      WHERE id=$1 RETURNING lease_id`, [job.id, LEASE_MINUTES]);
    return { ...job, id: Number(job.id), attempts: job.attempts + 1, lease_id: lease.lease_id };
  });
}

/** true si este worker todavía tenía el lease. Si llegó una nueva petición mientras corría, vuelve a pendiente. */
export async function completeAiJob(db: Db, job: Pick<AiWorkItem, "id" | "lease_id">): Promise<boolean> {
  const rows = await db.query(`UPDATE ai_work_queue SET
      status = CASE WHEN rerun_requested THEN 'pending' ELSE 'done' END,
      attempts = CASE WHEN rerun_requested THEN 0 ELSE attempts END,
      available_at = now(),
      finished_at = CASE WHEN rerun_requested THEN finished_at ELSE now() END,
      rerun_requested = false, locked_until=NULL, lease_id=NULL, last_error=NULL, updated_at=now()
    WHERE id=$1 AND lease_id=$2 RETURNING id`, [job.id, job.lease_id]);
  return rows.length > 0;
}

export async function retryAiJob(db: Db, job: Pick<AiWorkItem, "id" | "lease_id" | "attempts">, reason: string): Promise<boolean> {
  const terminal = job.attempts >= MAX_ATTEMPTS;
  // Backoff acotado; no se guardan detalles privados del proveedor.
  const rows = await db.query(`UPDATE ai_work_queue SET status=$3,locked_until=NULL,lease_id=NULL,
    available_at=now()+($4::int * interval '1 minute'),last_error=$5,updated_at=now() WHERE id=$1 AND lease_id=$2 RETURNING id`,
    [job.id, job.lease_id, terminal ? "failed" : "pending", Math.min(60, 5 * 2 ** (job.attempts - 1)), reason.slice(0, 100)]);
  return rows.length > 0;
}

/**
 * Circuit breaker: si en la última media hora fallaron varios trabajos (clave inválida, caída del proveedor,
 * presupuesto agotado), se deja de reclamar trabajo hasta que la ventana se enfríe. Evita bucles de gasto.
 */
export const BREAKER_FAILURES = 5;
export async function queueBreakerOpen(db: Db): Promise<boolean> {
  const [r] = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ai_work_queue
    WHERE last_error IS NOT NULL AND last_error<>'actor_unavailable' AND updated_at > now() - interval '30 minutes'`);
  return Number(r?.n ?? 0) >= BREAKER_FAILURES;
}

export async function queueStats(db: Db) {
  const rows = await db.query<{ status: string; n: number }>(`SELECT status, count(*)::int AS n FROM ai_work_queue GROUP BY status`);
  return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)])) as Record<string, number>;
}
