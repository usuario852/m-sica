import { describe, expect, it } from "vitest";
import { pairAffinities, type Row } from "../src/lib/domain/games";
const row = (cycleId: string, userId: string, rating: number): Row => ({ cycleId, userId, rating, name: userId, title: cycleId, artist: "x", cover: null, revealedAt: new Date(), color: "#000", body: "Texto original de prueba", quote: null });
describe("afinidad histórica", () => {
  it("requiere al menos dos discos comunes", () => expect(pairAffinities([row("1","a",8),row("1","b",8)])).toEqual([]));
  it("usa solo ciclos comunes y mantiene el orden", () => { const p = pairAffinities([row("1","a",8),row("1","b",8),row("2","a",5),row("2","b",6),row("3","c",9)])[0]; expect(p.shared).toBe(2); expect(p.meanGap).toBe(0.5); expect(p.agreement).toBe(94); });
});
