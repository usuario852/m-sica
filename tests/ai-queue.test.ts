import { describe, expect, it, vi, beforeEach } from "vitest";
vi.mock("server-only", () => ({}));
const calls: string[] = [];
let failResearch = false;
vi.mock("@/lib/ai/research", () => ({ researchAlbum: async (_db: unknown, _u: string, albumId: string) => { calls.push(`research:${albumId}`); if (failResearch) throw new Error("provider down"); return {}; } }));
vi.mock("@/lib/ai/oido", () => ({ albumStory: async (_db: unknown, _u: string, albumId: string) => { calls.push(`story:${albumId}`); return {}; } }));
import { setup, withAlbum } from "./helpers";
import { claimAiJob, completeAiJob, enqueueAlbumJob, retryAiJob, queueBreakerOpen, requestAlbumResearch, MAX_ATTEMPTS } from "@/lib/ai/workQueue";
import { processOneAiJob, drainAiJobs } from "@/lib/ai/workRunner";

async function albumIn(db: any, groupId: string, title = "Cola") {
  const [a] = await db.query(`INSERT INTO albums (group_id,title,artist) VALUES ($1,$2,'Banda') RETURNING id`, [groupId, title]);
  return a.id as string;
}
const rows = (db: any) => db.query(`SELECT kind,status,attempts,rerun_requested FROM ai_work_queue ORDER BY id`);

beforeEach(() => { calls.length = 0; failResearch = false; process.env.OPENAI_API_KEY = "test-key-no-network"; });

describe("cola persistente de Oído", () => {
  it("deduplica, arrienda con token y un lease vencido no puede completar el trabajo de otro", async () => {
    const { db, ids, g } = await setup(2);
    const album = await albumIn(db, g.id);
    await enqueueAlbumJob(db, g.id, album, ids[0], "album_research");
    await enqueueAlbumJob(db, g.id, album, ids[0], "album_research");
    expect(await rows(db)).toHaveLength(1);
    const a = (await claimAiJob(db))!;
    expect(a.lease_id).toBeTruthy();
    expect(await claimAiJob(db)).toBeNull(); // arrendado
    await db.query(`UPDATE ai_work_queue SET locked_until=now()-interval '1 second'`);
    const b = (await claimAiJob(db))!;
    expect(b.lease_id).not.toBe(a.lease_id);
    expect(await completeAiJob(db, a)).toBe(false); // worker viejo pierde
    expect(await retryAiJob(db, a, "x")).toBe(false);
    expect(await completeAiJob(db, b)).toBe(true);
    expect((await rows(db))[0]).toMatchObject({ status: "done", attempts: 2 });
  });

  it("re-encolar por evento: terminado vuelve a pendiente; en curso se repite al terminar; sin rerun no cambia", async () => {
    const { db, ids, g } = await setup(2);
    const album = await albumIn(db, g.id);
    await enqueueAlbumJob(db, g.id, album, ids[0], "album_research");
    const j = (await claimAiJob(db))!;
    await enqueueAlbumJob(db, g.id, album, ids[1], "album_research", { rerun: true }); // llega evento mientras corre
    expect((await rows(db))[0]).toMatchObject({ status: "running", rerun_requested: true });
    await completeAiJob(db, j);
    expect((await rows(db))[0]).toMatchObject({ status: "pending", attempts: 0, rerun_requested: false });
    const k = (await claimAiJob(db))!; await completeAiJob(db, k);
    await enqueueAlbumJob(db, g.id, album, ids[0], "album_research"); // sin rerun: idempotente
    expect((await rows(db))[0]).toMatchObject({ status: "done" });
    await enqueueAlbumJob(db, g.id, album, ids[0], "album_research", { rerun: true });
    expect((await rows(db))[0]).toMatchObject({ status: "pending", attempts: 0 });
  });

  it("reintentos acotados: tras MAX_ATTEMPTS queda 'failed', también si el lease expira siempre", async () => {
    const { db, ids, g } = await setup(2);
    const album = await albumIn(db, g.id);
    await enqueueAlbumJob(db, g.id, album, ids[0], "album_research");
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      await db.query(`UPDATE ai_work_queue SET available_at=now()-interval '1 second'`);
      const j = (await claimAiJob(db))!;
      expect(j).not.toBeNull();
      await db.query(`UPDATE ai_work_queue SET locked_until=now()-interval '1 second'`); // simula timeout
    }
    expect(await claimAiJob(db)).toBeNull();
    expect((await rows(db))[0]).toMatchObject({ status: "failed" });
  });

  it("runner: investigación → historia; circuit breaker detiene el gasto tras fallos repetidos", async () => {
    const { db, ids, g } = await setup(2);
    const album = await albumIn(db, g.id);
    await enqueueAlbumJob(db, g.id, album, ids[0], "album_research");
    const out = await drainAiJobs(db, { maxJobs: 5, budgetMs: 60_000, jobMs: 1 });
    expect(out.map((r) => r.status)).toEqual(["done", "done", "idle"]);
    expect(calls).toEqual([`research:${album}`, `story:${album}`]);
    failResearch = true;
    for (let i = 0; i < 5; i++) {
      const al = await albumIn(db, g.id, `F${i}`);
      await enqueueAlbumJob(db, g.id, al, ids[0], "album_research");
      expect((await processOneAiJob(db)).status).toBe("retry");
    }
    expect(await queueBreakerOpen(db)).toBe(true);
    await db.query(`UPDATE ai_work_queue SET available_at=now()-interval '1 second' WHERE status='pending'`);
    calls.length = 0;
    expect((await processOneAiJob(db)).status).toBe("paused");
    expect(calls).toEqual([]); // ninguna llamada al proveedor con el breaker abierto
  });

  it("no actúa en nombre de quien salió del club; sin clave no procesa", async () => {
    const { db, ids, g } = await setup(2);
    const album = await albumIn(db, g.id);
    await enqueueAlbumJob(db, g.id, album, ids[1], "album_research");
    await db.query(`UPDATE memberships SET status='left' WHERE user_id=$1`, [ids[1]]);
    expect((await processOneAiJob(db)).status).toBe("retry");
    expect(calls).toEqual([]);
    delete process.env.OPENAI_API_KEY;
    expect((await processOneAiJob(db)).status).toBe("disabled");
  });

  it("solo se pide investigación de discos ya revelados", async () => {
    const { db, ids, g, cycle } = await setup(2);
    await withAlbum(db, cycle.id, ids[0]);
    const [c] = await db.query<any>(`SELECT album_id FROM cycles WHERE id=$1`, [cycle.id]);
    expect(await requestAlbumResearch(db, g.id, c.album_id, ids[0])).toBe(false);
    expect(await rows(db)).toHaveLength(0);
  });

  it("reclamos concurrentes: un solo worker obtiene el trabajo", async () => {
    const { db, ids, g } = await setup(2);
    await enqueueAlbumJob(db, g.id, await albumIn(db, g.id), ids[0], "album_research");
    const got = (await Promise.all(Array.from({ length: 6 }, () => claimAiJob(db)))).filter(Boolean);
    expect(got).toHaveLength(1);
  });
});
