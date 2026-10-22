import { describe, expect, it } from "vitest";
import { setup, withAlbum, submitAs } from "./helpers";
import { setListened, submitReview, submitLateReview, parseTop } from "@/lib/domain/reviews";
import { getRevealPayload, groupTop, revealCycle } from "@/lib/domain/reveal";

describe("top y reseñas tardías", () => {
  it("guarda el top ordenado sin repetir y lo muestra al revelar", async () => {
    const { db, ids, cycle } = await setup(3);
    await withAlbum(db, cycle.id, ids[0]);
    await setListened(db, ids[0], cycle.id, true);
    await submitReview(db, ids[0], cycle.id, { body: "texto", rating: 8, top: JSON.stringify(["B", "A", "B"]) });
    await submitAs(db, ids[1], cycle.id, 7);
    await submitAs(db, ids[2], cycle.id, 6);
    await revealCycle(db, ids[0], cycle.id);
    const p = await getRevealPayload(db, ids[1], cycle.id);
    expect(p.perspectives.find((x) => x.userId === ids[0])?.top).toEqual(["B", "A"]);
    expect(groupTop([{ top: ["B", "A"] }, { top: ["A"] }])[0].title).toBe("A");
    expect(parseTop("no es json")).toEqual([]);
  });
  it("quien no reseñó puede sumarse después de revelar, una sola vez", async () => {
    const { db, ids, g, cycle } = await setup(3);
    await withAlbum(db, cycle.id, ids[0]);
    await submitAs(db, ids[0], cycle.id, 8);
    await submitAs(db, ids[1], cycle.id, 7);
    await expect(submitLateReview(db, ids[2], cycle.id, { body: "tarde", rating: 7 })).rejects.toThrow(/no se reveló/);
    const { grantException } = await import("@/lib/domain/reveal");
    await grantException(db, ids[0], cycle.id, ids[2], "viaje largo");
    await revealCycle(db, ids[0], cycle.id);
    await submitLateReview(db, ids[2], cycle.id, { body: "llegué tarde", rating: "6.5", top: ["X"] });
    await expect(submitLateReview(db, ids[2], cycle.id, { body: "otra", rating: 7 })).rejects.toThrow(/Ya tienes/);
    // Regla vigente: la reseña tardía se lee completa, marcada como tardía, pero NO altera la media histórica.
    const p = await getRevealPayload(db, ids[0], cycle.id);
    expect(p.perspectives.find((x) => x.userId === ids[2])).toBeUndefined();
    expect(p.stats.mean).toBe(7.5);
    const { getRevealedReviews } = await import("@/lib/domain/reveal");
    const full = await getRevealedReviews(db, ids[0], cycle.id);
    expect(full.reviews.find((r: any) => r.user_id === ids[2])).toMatchObject({ late: true });
    expect(Number(full.reviews.find((r: any) => r.user_id === ids[2]).rating)).toBe(6.5);
    void g;
  });
});
