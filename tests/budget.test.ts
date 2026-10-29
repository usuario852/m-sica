import { describe, expect, it } from "vitest";
import { setup } from "./helpers";
import { aiConfig, release, reserve, settle, usageSummary } from "@/lib/ai/budget";

const cfg = { ...aiConfig({} as any), monthlyBudgetUsd: 0.01, dailyUserCapUsd: 0.004, safety: 1, priceInPerM: 100, priceOutPerM: 100, prices: {} };

describe("presupuesto de IA", () => {
  it("reservas concurrentes no sobrepasan el tope mensual", async () => {
    const { db, ids, g } = await setup(2);
    // cada reserva cuesta 0.003 (30 tokens a $100/M) -> caben 3 de 0.01
    const reqs = Array.from({ length: 8 }, (_, i) => reserve(db, { ...cfg, dailyUserCapUsd: 1 }, { userId: ids[i % 2], groupId: g.id, fn: "t", estInputTokens: 20, estMaxOutputTokens: 10 }));
    const out = await Promise.allSettled(reqs);
    expect(out.filter((o) => o.status === "fulfilled")).toHaveLength(3);
    const s = await usageSummary(db, cfg);
    expect(s.spent).toBeLessThanOrEqual(0.01 + 1e-9);
  });

  it("reserva tambien el coste fijo de una llamada de busqueda web", async () => {
    const { db, ids, g } = await setup(2);
    const tiny = { ...cfg, dailyUserCapUsd: 1 };
    await expect(reserve(db, tiny, { userId: ids[0], groupId: g.id, fn: "research", estInputTokens: 20, estMaxOutputTokens: 10, fixedCostUsd: 0.02 })).rejects.toThrow(/presupuesto mensual/);
  });

  it("tope diario por usuario y liberación al fallar", async () => {
    const { db, ids, g } = await setup(2);
    const a = await reserve(db, cfg, { userId: ids[0], groupId: g.id, fn: "t", estInputTokens: 20, estMaxOutputTokens: 10 });
    await expect(reserve(db, cfg, { userId: ids[0], groupId: g.id, fn: "t", estInputTokens: 20, estMaxOutputTokens: 10 })).rejects.toThrow(/límite diario/);
    await release(db, a.id);
    await reserve(db, cfg, { userId: ids[0], groupId: g.id, fn: "t", estInputTokens: 20, estMaxOutputTokens: 10 });
  });

  it("al liquidar se usa el costo real y al agotar el presupuesto la IA se pausa con mensaje claro", async () => {
    const { db, ids, g } = await setup(2);
    const c2 = { ...cfg, dailyUserCapUsd: 1 };
    const r = await reserve(db, c2, { userId: ids[0], groupId: g.id, fn: "t", estInputTokens: 20, estMaxOutputTokens: 10 });
    await settle(db, c2, r.id, { input: 5, output: 5 }); // 0.001
    expect((await usageSummary(db, c2)).spent).toBeCloseTo(0.001, 6);
    for (let i = 0; i < 3; i++) await reserve(db, c2, { userId: ids[1], groupId: g.id, fn: "t", estInputTokens: 20, estMaxOutputTokens: 10 });
    await expect(reserve(db, c2, { userId: ids[1], groupId: g.id, fn: "t", estInputTokens: 20, estMaxOutputTokens: 10 })).rejects.toThrow(/presupuesto mensual/);
  });
});
