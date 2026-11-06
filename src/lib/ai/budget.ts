import type { Db } from "../db";
import { DomainError } from "../domain/errors";

export interface AiConfig {
  monthlyBudgetUsd: number;
  /** Tope mensual por club (PRODUCT_SPEC: hasta US$10 al mes por club). Se aplica además del tope global. */
  clubMonthlyBudgetUsd: number;
  /** Fracción del presupuesto que no se puede superar con reservas (margen para latencia/facturación). */
  safety: number;
  dailyUserCapUsd: number;
  priceInPerM: number;
  priceOutPerM: number;
  model: string;
  chatModel: string;
  /** Modelo elegido manualmente para cada función de Oído (ver modelFor). */
  models: Record<AiRole, string>;
  /** Precios opcionales por modelo (USD por millón de tokens) desde AI_PRICES_JSON. */
  prices: Record<string, { in: number; out: number }>;
}

/**
 * Funciones de Oído con modelo configurable a mano. No se asume ningún nombre comercial como ID de API:
 * cada variable debe contener un ID que la cuenta de OpenAI tenga habilitado (GET /v1/models).
 */
export type AiRole = "whatsapp" | "research" | "writing" | "light" | "chat";
const ROLE_BY_FN: Record<string, AiRole> = {
  import: "whatsapp", import_review: "whatsapp", wa: "whatsapp",
  "album-research": "research",
  story: "writing", summary: "writing", wrapped: "writing", trajectory: "writing", recs: "writing", trivia: "writing",
  "review-reading": "writing", "review-reading-people": "writing", "review-reading-group": "writing",
  polish: "light", quote: "light", chat: "chat", "chat-web": "chat",
};
/** El chat del Rajao usa el modelo más barato de la familia GPT-6 (salvo que se configure otro en AI_MODEL_CHAT). */
export const CHAT_DEFAULT = "gpt-6-luna";
/** Precios de lista conocidos (USD por millón); AI_PRICES_JSON los puede pisar. */
const KNOWN_PRICES: Record<string, { in: number; out: number }> = { "gpt-6-luna": { in: 0.10, out: 0.50 } };
export const isReasoningModel = (m: string) => /^(gpt-6|gpt-5|o\d)/.test(m);
export function roleFor(fn: string): AiRole { return ROLE_BY_FN[fn] ?? "light"; }
export function modelFor(cfg: AiConfig, fn: string): string { return cfg.models[roleFor(fn)]; }

function parsePrices(raw: string | undefined): Record<string, { in: number; out: number }> {
  if (!raw) return {};
  try {
    const j = JSON.parse(raw);
    const out: Record<string, { in: number; out: number }> = {};
    if (j && typeof j === "object") for (const [k, v] of Object.entries(j as Record<string, any>)) {
      const i = Number(v?.in), o = Number(v?.out);
      if (Number.isFinite(i) && Number.isFinite(o) && i >= 0 && o >= 0) out[k] = { in: i, out: o };
    }
    return out;
  } catch { return {}; }
}

export function aiConfig(env: NodeJS.ProcessEnv = process.env): AiConfig {
  const num = (v: string | undefined, d: number) => (v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
  // Todo El Rajao usa el modelo más barato de GPT-6 (Luna). AI_MODEL_CHAT solo existe para cambiarlo a mano.
  const generalModel = env.AI_MODEL_CHAT || CHAT_DEFAULT;
  const chatModel = generalModel;
  const chatOnly = generalModel;
  return {
    monthlyBudgetUsd: num(env.AI_MONTHLY_BUDGET_USD, 15),
    clubMonthlyBudgetUsd: num(env.AI_CLUB_MONTHLY_BUDGET_USD, 10),
    safety: 0.95,
    // Sin límite diario por persona en la práctica: el único tope es el mensual del club.
    dailyUserCapUsd: num(env.AI_DAILY_USER_CAP_USD, 1000),
    priceInPerM: num(env.AI_PRICE_INPUT_PER_M, 2.50),
    priceOutPerM: num(env.AI_PRICE_OUTPUT_PER_M, 10.00),
    model: generalModel,
    chatModel,
    models: {
      whatsapp: generalModel,
      research: generalModel,
      writing: generalModel,
      light: generalModel,
      chat: chatOnly,
    },
    prices: { ...KNOWN_PRICES, ...parsePrices(env.AI_PRICES_JSON) },
  };
}

export const aiEnabled = (env: NodeJS.ProcessEnv = process.env) => !!env.OPENAI_API_KEY;

export function costUsd(cfg: AiConfig, inputTokens: number, outputTokens: number, model?: string) {
  const p = (model && cfg.prices[model]) || { in: cfg.priceInPerM, out: cfg.priceOutPerM };
  return (inputTokens * p.in + outputTokens * p.out) / 1e6;
}

const limaDay = (d: Date) => new Date(d.getTime() - 5 * 3600_000).toISOString().slice(0, 10);

/**
 * Reserva atómica de presupuesto ANTES de llamar al proveedor. El bloqueo asesor serializa reservas concurrentes,
 * así que varias solicitudes simultáneas no pueden sobrepasar el tope interno.
 */
export async function reserve(
  db: Db,
  cfg: AiConfig,
  input: { userId: string; groupId: string; fn: string; estInputTokens: number; estMaxOutputTokens: number; fixedCostUsd?: number; model?: string },
  now = new Date(),
) {
  const model = input.model ?? modelFor(cfg, input.fn);
  const est = costUsd(cfg, input.estInputTokens, input.estMaxOutputTokens, model) + Math.max(0, input.fixedCostUsd ?? 0);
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
    const g = await t.query<{ s: string }>(
      `SELECT COALESCE(sum(COALESCE(actual_usd, reserved_usd)),0)::text AS s FROM ai_usage WHERE month=$1 AND group_id=$2 AND status IN ('reserved','done')`,
      [month, input.groupId],
    );
    if (Number(g[0].s) + est > cfg.clubMonthlyBudgetUsd * cfg.safety) {
      throw new DomainError("AI_BUDGET", "La IA de este club está en pausa: se alcanzó su presupuesto del mes. El resto de la app sigue funcionando.");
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
      [input.userId, input.groupId, input.fn, model, month, day, est],
    );
    return { id: r[0].id, estUsd: est, model };
  });
}

/** `extraUsd`: lo que se cobra aparte de los tokens (p. ej. cada búsqueda web). */
export async function settle(db: Db, cfg: AiConfig, ticket: string | number | { id: string | number; model?: string }, tokens: { input: number; output: number }, extraUsd = 0) {
  // El id puede llegar como string (postgres) o number (PGlite): solo un objeto es un ticket.
  const isTicket = typeof ticket === "object" && ticket !== null;
  const id = isTicket ? ticket.id : ticket;
  const model = isTicket ? ticket.model : undefined;
  await db.query(`UPDATE ai_usage SET actual_usd=$2, input_tokens=$3, output_tokens=$4, status='done' WHERE id=$1`, [id, costUsd(cfg, tokens.input, tokens.output, model) + extraUsd, tokens.input, tokens.output]);
}
export async function release(db: Db, id: string) {
  await db.query(`UPDATE ai_usage SET actual_usd=0, status='failed' WHERE id=$1`, [id]);
}

/**
 * Gasto del mes. Con `groupId`, el del club frente a su tope; sin él, el total frente al tope global.
 * `remaining` es lo que aún se puede reservar teniendo en cuenta ambos topes.
 */
export async function usageSummary(db: Db, cfg: AiConfig, now = new Date(), groupId?: string) {
  const month = limaDay(now).slice(0, 7);
  const q = (club: boolean) => db.query<{ s: string; n: number }>(
    `SELECT COALESCE(sum(COALESCE(actual_usd, reserved_usd)),0)::text AS s, count(*)::int AS n FROM ai_usage WHERE month=$1 AND status IN ('reserved','done')${club ? " AND group_id=$2" : ""}`,
    club ? [month, groupId] : [month],
  );
  const all = (await q(false))[0];
  const total = Number(all.s);
  const globalLeft = Math.max(0, cfg.monthlyBudgetUsd * cfg.safety - total);
  if (!groupId) return { month, spent: total, calls: all.n, budget: cfg.monthlyBudgetUsd, remaining: globalLeft };
  const mine = (await q(true))[0];
  const spent = Number(mine.s);
  const clubLeft = Math.max(0, cfg.clubMonthlyBudgetUsd * cfg.safety - spent);
  return { month, spent, calls: mine.n, budget: cfg.clubMonthlyBudgetUsd, remaining: Math.min(globalLeft, clubLeft) };
}
