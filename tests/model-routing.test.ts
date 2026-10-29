import { describe, expect, it } from "vitest";
import { aiConfig, costUsd, modelFor, reserve, roleFor } from "@/lib/ai/budget";
import { setup } from "./helpers";

describe("modelo manual por función de Oído", () => {
  it("todas las funciones usan GPT-6 Luna, aunque haya variables viejas por rol", () => {
    const cfg = aiConfig({ AI_MODEL: "gen", AI_MODEL_WHATSAPP: "wa-m", AI_MODEL_RESEARCH: "res-m", AI_MODEL_WRITING: "wri-m" } as any);
    for (const fn of ["import", "album-research", "story", "polish", "chat-web", "función-desconocida"]) expect(modelFor(cfg, fn)).toBe("gpt-6-luna");
    expect(roleFor("función-desconocida")).toBe("light");
  });
  it("AI_MODEL_CHAT permite cambiar el modelo de todo a mano", () => {
    expect(modelFor(aiConfig({ AI_MODEL_CHAT: "otro-m" } as any), "story")).toBe("otro-m");
  });
  it("precios por modelo desde AI_PRICES_JSON; JSON inválido no rompe", () => {
    const cfg = aiConfig({ AI_PRICES_JSON: '{"cheap":{"in":0.1,"out":0.4}}', AI_PRICE_INPUT_PER_M: "2", AI_PRICE_OUTPUT_PER_M: "8" } as any);
    expect(costUsd(cfg, 1e6, 1e6, "cheap")).toBeCloseTo(0.5);
    expect(costUsd(cfg, 1e6, 1e6, "otro")).toBeCloseTo(10);
    expect(aiConfig({ AI_PRICES_JSON: "{no json" } as any).prices.cheap).toBeUndefined();
  });
  it("el registro de consumo guarda el modelo realmente usado", async () => {
    const { db, ids, g } = await setup(2);
    const cfg = aiConfig({} as any);
    const t = await reserve(db, cfg, { userId: ids[0], groupId: g.id, fn: "import", estInputTokens: 10, estMaxOutputTokens: 10 });
    expect(t.model).toBe("gpt-6-luna");
    const row = await db.query<any>(`SELECT model FROM ai_usage WHERE id=$1`, [t.id]);
    expect(row[0].model).toBe("gpt-6-luna");
  });
});
