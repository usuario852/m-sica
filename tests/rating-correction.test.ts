import { describe, expect, it } from "vitest";
import { setup, withAlbum, submitAs } from "./helpers";
import { correctImportedRating, ratingCorrections } from "@/lib/domain/reviews";
import { getRevealPayload, getRevealedReviews, revealCycle } from "@/lib/domain/reveal";
import { groupStats } from "@/lib/domain/archive";

async function importedCycle() {
  const { db, ids, g, cycle } = await setup(3);
  const [alb] = await db.query<any>(`INSERT INTO albums (group_id,title,artist,source) VALUES ($1,'Viejo','Banda','import') RETURNING id`, [g.id]);
  const [c] = await db.query<any>(`INSERT INTO cycles (group_id,ordinal,picker_id,album_id,status,starts_at,target_at,revealed_at,revealed_by)
    VALUES ($1,50,$2,$3,'revealed','2026-09-05T22:00-05:00','2026-09-12T22:00-05:00','2026-09-12T22:00-05:00',$2) RETURNING id`, [g.id, ids[0], alb.id]);
  await db.query(`INSERT INTO reviews (cycle_id,user_id,body,rating,submitted_at,imported) VALUES ($1,$2,'Texto ORIGINAL de whatsapp',5,'2026-09-12',true),($1,$3,'otra',7,'2026-09-12',true)`, [c.id, ids[1], ids[2]]);
  await db.query(`INSERT INTO ai_outputs (key,group_id,payload) VALUES ($1,$2,'{}'),($3,$2,'{}')`, [`sum:${c.id}`, g.id, `wrapped:${c.id}`]);
  return { db, ids, g, cycle, cid: c.id as string };
}

describe("corrección histórica de nota importada", () => {
  it("corrige la nota, recalcula media y estadísticas, conserva el texto y deja auditoría", async () => {
    const { db, ids, g, cid } = await importedCycle();
    expect((await getRevealPayload(db, ids[0], cid)).stats.mean).toBe(6);
    await correctImportedRating(db, ids[0], cid, ids[1], "8.5", "El chat decía 8.5/10 y se importó 5");
    expect((await getRevealPayload(db, ids[0], cid)).stats.mean).toBe(7.8); // (8.5+7)/2 = 7.75 → 7.8
    const full = await getRevealedReviews(db, ids[2], cid);
    const r = full.reviews.find((x: any) => x.user_id === ids[1]);
    expect(Number(r.rating)).toBe(8.5);
    expect(r.body).toBe("Texto ORIGINAL de whatsapp");
    expect((await groupStats(db, ids[0], g.id)).albums).toBe(1);
    const notes = await ratingCorrections(db, cid);
    expect(notes).toEqual([expect.objectContaining({ userId: ids[1], previous: 5, corrected: 8.5, source: "owner" })]);
    expect(await db.query(`SELECT 1 FROM review_revisions WHERE cycle_id=$1 AND user_id=$2 AND rating=5`, [cid, ids[1]])).toHaveLength(1);
    expect(await db.query(`SELECT 1 FROM audit_events WHERE action='imported_rating_corrected'`)).toHaveLength(1);
    expect(await db.query(`SELECT 1 FROM ai_outputs WHERE key = ANY($1::text[])`, [[`sum:${cid}`, `wrapped:${cid}`]])).toHaveLength(0);
  });
  it("rechaza: no propietario, reseña escrita en la app, ciclo sin revelar, nota fuera de escala, sin motivo", async () => {
    const { db, ids, cid, cycle } = await importedCycle();
    await expect(correctImportedRating(db, ids[1], cid, ids[1], 9, "motivo suficiente")).rejects.toThrow();
    await expect(correctImportedRating(db, ids[0], cid, ids[1], 11, "motivo suficiente")).rejects.toThrow(/1 al 10/);
    await expect(correctImportedRating(db, ids[0], cid, ids[1], 8.3, "motivo suficiente")).rejects.toThrow(/medio punto/);
    await expect(correctImportedRating(db, ids[0], cid, ids[1], 8, "corto")).rejects.toThrow(/motivo/);
    await expect(correctImportedRating(db, ids[0], cid, ids[1], 5, "misma nota que ya tiene")).rejects.toThrow(/ya es/);
    await withAlbum(db, cycle.id, ids[0]);
    await submitAs(db, ids[1], cycle.id, 6);
    await expect(correctImportedRating(db, ids[0], cycle.id, ids[1], 8, "antes de revelar")).rejects.toThrow(/Antes de la revelación/);
    await submitAs(db, ids[0], cycle.id, 6); await submitAs(db, ids[2], cycle.id, 6);
    await revealCycle(db, ids[0], cycle.id);
    await expect(correctImportedRating(db, ids[0], cycle.id, ids[1], 8, "reseña escrita en la app")).rejects.toThrow(/importadas/);
  });
});
