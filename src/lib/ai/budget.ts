import type { Db } from "../db";
import { DomainError } from "../domain/errors";

export interface AiConfig {
  monthlyBudgetUsd: number;
  /** Fracción del presupuesto que no se puede superar con reservas (margen para latencia/facturación). */
  safety: number;
  dailyUserCapUsd: number;
  priceInPerM: number;
  priceOutPerM: number;
  model: string;
  chatModel: string;
}

function normalizeModel(m: string | undefined, fallback: string): string {
  if (!m) return fallback;
  const s = m.trim().toLowerCase();
  if (s.includes("sol")) return "gpt-6.1-sol";
  if (s.includes("luna")) return "gpt-6-luna";
  return m.trim();
}

export function aiConfig(env: NodeJS.ProcessEnv = process.env): AiConfig {
  const num = (v: string | undefined, d: number) => (v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
  const generalModel = normalizeModel(env.AI_MODEL, "gpt-6.1-sol");
  const chatModel = normalizeModel(env.AI_MODEL_CHAT, "gpt-6-luna");
  return {
    monthlyBudgetUsd: num(env.AI_MONTHLY_BUDGET_USD, 10),
    safety: 0.95,
    dailyUserCapUsd: num(env.AI_DAILY_USER_CAP_USD, 0.25),
    priceInPerM: num(env.AI_PRICE_INPUT_PER_M, 0.2),
    priceOutPerM: num(env.AI_PRICE_OUTPUT_PER_M, 1.2),
    model: generalModel,
    chatModel,
  };
}

export const aiEnabled = (env: NodeJS.ProcessEnv = process.env) => !!env.OPENAI_API_KEY;

export function costUsd(cfg: AiConfig, inputTokens: number, outputTokens: number) {
  return (inputTokens * cfg.priceInPerM + outputTokens * cfg.priceOutPerM) / 1e6;
}

const limaDay = (d: Date) => new Date(d.getTime() - 5 * 3600_000).toISOString().slice(0, 10);

/**
 * Reserva atómica de presupuesto ANTES de llamar al proveedor. El bloqueo asesor serializa reservas concurrentes,
 * así que varias solicitudes simultáneas no pueden sobrepasar el tope interno.
 */
export async function reserve(
  db: Db,
  cfg: AiConfig,
  input: { userId: string; groupId: string; fn: string; estInputTokens: number; estMaxOutputTokens: number },
  now = new Date(),
) {
  const est = costUsd(cfg, input.estInputTokens, input.estMaxOutputTokens);
  const day = limaDay(now);
  const month = day.slice(0, 7);
  return db.tx(async (t) => {
    await t.query(`SELECT pg_advisory_xact_lock(7001)`);
    const m = await t.query<{ s: string }>(
      `SELECT COALESCE(sum(COALESCE(actual_usd, reserved_usd)),0)::text AS s FROM ai_usage WHERE month=$1 AND status IN ('reserved','done')`,
      [month],
    );
    const spent = Number(m[0].s);
    if (spent + est > cfg.monthlyBudgetUsd * cfg.safety) {
      throw new DomainError("AI_BUDGET", "La IA está en pausa: se alcanzó el presupuesto mensual. El resto de la app sigue funcionando.");
    }
    const u = await t.query<{ s: string }>(
      `SELECT COALESCE(sum(COALESCE(actual_usd, reserved_usd)),0)::text AS s FROM ai_usage WHERE user_id=$1 AND day=$2 AND status IN ('reserved','done')`,
      [input.userId, day],
    );
    if (Number(u[0].s) + est > cfg.dailyUserCapUsd) {
      throw new DomainError("AI_DAILY", "Llegaste a tu límite diario de IA. Vuelve mañana.");
    }
    const r = await t.query<{ id: string }>(
      `INSERT INTO ai_usage (user_id, group_id, fn, model, month, day, reserved_usd) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [input.userId, input.groupId, input.fn, cfg.model, month, day, est],
    );
    return { id: r[0].id, estUsd: est };
  });
}

/** `extraUsd`: lo que se cobra aparte de los tokens (p. ej. cada búsqueda web). */
export async function settle(db: Db, cfg: AiConfig, id: string, tokens: { input: number; output: number }, extraUsd = 0) {
  await db.query(`UPDATE ai_usage SET actual_usd=$2, input_tokens=$3, output_tokens=$4, status='done' WHERE id=$1`, [id, costUsd(cfg, tokens.input, tokens.output) + extraUsd, tokens.input, tokens.output]);
}
export async function release(db: Db, id: string) {
  await db.query(`UPDATE ai_usage SET actual_usd=0, status='failed' WHERE id=$1`, [id]);
}

export async function usageSummary(db: Db, cfg: AiConfig, now = new Date()) {
  const month = limaDay(now).slice(0, 7);
  const r = await db.query<{ s: string; n: number }>(
    `SELECT COALESCE(sum(COALESCE(actual_usd, reserved_usd)),0)::text AS s, count(*)::int AS n FROM ai_usage WHERE month=$1 AND status IN ('reserved','done')`,
    [month],
  );
  const spent = Number(r[0].s);
  return { month, spent, calls: r[0].n, budget: cfg.monthlyBudgetUsd, remaining: Math.max(0, cfg.monthlyBudgetUsd * cfg.safety - spent) };
}
