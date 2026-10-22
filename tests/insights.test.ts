import { describe, it, expect } from "vitest";
import { computeRecords } from "@/lib/domain/insights";

const row = (cycleId: string, pickerId: string, userId: string, rating: number) => ({ cycleId, title: `T${cycleId}`, cover: null, pickerId, pickerName: pickerId.toUpperCase(), pickerColor: "#000", userId, name: userId.toUpperCase(), color: "#111", rating });

describe("computeRecords", () => {
  const rows = [
    row("1", "a", "a", 9), row("1", "a", "b", 8), row("1", "a", "c", 9),
    row("2", "b", "a", 3), row("2", "b", "b", 9), row("2", "b", "c", 4),
    row("3", "c", "a", 6), row("3", "c", "b", 6), row("3", "c", "c", 6),
  ];
  const r = computeRecords(rows, "a");
  it("ordena a quien trae los mejores discos por la media de sus discos", () => {
    expect(r.pickers.map((p) => p.name)).toEqual(["A", "C", "B"]);
  });
  it("encuentra el disco que más los dividió y el de más consenso", () => {
    expect(r.divided?.cycleId).toBe("2");
    expect(r.consensus?.cycleId).toBe("3");
  });
  it("alma gemela: con quién coincides más y menos", () => {
    expect(r.soul?.best?.name).toBe("C");
    expect(r.soul?.best?.userId).toBe("c");
    expect(r.soul?.worst?.name).toBe("B");
    expect(r.soul?.worst?.userId).toBe("b");
  });
});
