import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { setup, withAlbum, submitAs } from "./helpers";
import { saveDraft, getMyReview } from "@/lib/domain/reviews";
import { savePrediction, getPredictions } from "@/lib/domain/predictions";
import { revealCycle } from "@/lib/domain/reveal";

describe("regresiones de la fusión con main", () => {
  it("autoguardar solo el texto conserva nota y top y no marca escuchado", async () => {
    const { db, ids, cycle } = await setup(2);
    await withAlbum(db, cycle.id, ids[0]);
    await saveDraft(db, ids[1], cycle.id, { body: "borrador", rating: "7.5", top: JSON.stringify(["A", "B"]) });
    const mine = await getMyReview(db, ids[1], cycle.id);
    // Lo mismo que hace autoSaveDraftAction:
    await saveDraft(db, ids[1], cycle.id, { body: "borrador ampliado", quote: null, rating: mine.rating, top: JSON.stringify(mine.top) }, true);
    const after = await getMyReview(db, ids[1], cycle.id);
    expect(after).toMatchObject({ body: "borrador ampliado", rating: 7.5, top: ["A", "B"] });
    const l = await db.query(`SELECT 1 FROM listening WHERE cycle_id=$1 AND user_id=$2 AND listened`, [cycle.id, ids[1]]);
    expect(l).toHaveLength(0);
  });
  it("quiniela: concurrente sin perder apuestas, cerrada tras revelar, solo integrantes", async () => {
    const { db, ids, cycle } = await setup(4);
    await withAlbum(db, cycle.id, ids[0]);
    await Promise.all(ids.map((u, i) => savePrediction(db, u, cycle.id, 5 + i)));
    expect((await getPredictions(db, cycle.id)).length).toBe(4);
    await expect(savePrediction(db, ids[0], cycle.id, 11)).rejects.toThrow(/1 al 10/);
    const other = await setup(1);
    await expect(savePrediction(other.db === db ? db : db, other.ids[0], cycle.id, 7)).rejects.toThrow();
    for (const u of ids) await submitAs(db, u, cycle.id, 7);
    await revealCycle(db, ids[0], cycle.id);
    await expect(savePrediction(db, ids[1], cycle.id, 7)).rejects.toThrow(/se cierra al revelar/);
  });
});
