import { describe, expect, it } from "vitest";
import { setup } from "./helpers";
import { aiConfig, release, reserve, settle, usageSummary } from "@/lib/ai/budget";

const cfg = { ...aiConfig({} as any), monthlyBudgetUsd: 0.01, dailyUserCapUsd: 0.004, safety: 1, priceInPerM: 100, priceOutPerM: 100, prices: {} };

describe("presupuesto de IA", () => {
  it("cada club tiene su propio tope mensual, además del global", async () => {
    const { db, ids, g } = await setup(2);
    const { createGroup } = await import("@/lib/domain/groups");
    const g2 = await createGroup(db, ids[1], "Otro club");
    // global 1 USD, por club 0.006 → caben 2 reservas de 0.003 por club
    const c = { ...cfg, monthlyBudgetUsd: 1, clubMonthlyBudgetUsd: 0.006, dailyUserCapUsd: 1 };
    const one = (gid: string) => reserve(db, c, { userId: ids[0], groupId: gid, fn: "t", estInputTokens: 20, estMaxOutputTokens: 10 });
    await one(g.id); await one(g.id);
    await expect(one(g.id)).rejects.toThrow(/este club está en pausa/);
    await one(g2.id); // el otro club no se ve afectado
    const s1 = await usageSummary(db, c, new Date(), g.id);
    expect(s1).toMatchObject({ budget: 0.006, calls: 2 });
    expect(s1.spent).toBeCloseTo(0.006, 9);
    expect(s1.remaining).toBeCloseTo(0, 9);
    const s2 = await usageSummary(db, c, new Date(), g2.id);
    expect(s2.remaining).toBeCloseTo(0.003, 9);
    expect((await usageSummary(db, c)).spent).toBeCloseTo(0.009, 9);
  });

  it("el tope por club es de US$10 por defecto y se puede cambiar por variable", () => {
    expect(aiConfig({} as any).clubMonthlyBudgetUsd).toBe(10);
    expect(aiConfig({ AI_CLUB_MONTHLY_BUDGET_USD: "4" } as any).clubMonthlyBudgetUsd).toBe(4);
  });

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
