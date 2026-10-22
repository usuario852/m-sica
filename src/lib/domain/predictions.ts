import "server-only";
import type { Db } from "../db";
import { invalid, notFound } from "./errors";
import { requireMember } from "./groups";

export interface PredictionBet {
  userId: string;
  guess: number;
  at: string;
}

const KEY = (cycleId: string) => `bets:${cycleId}`;

export async function getPredictions(db: Db, cycleId: string): Promise<PredictionBet[]> {
  const r = await db.query<any>(`SELECT value FROM app_kv WHERE key=$1`, [KEY(cycleId)]);
  const val = r[0]?.value;
  return Array.isArray(val?.bets) ? val.bets : [];
}

/**
 * Quiniela: solo integrantes activos del club del ciclo, solo ANTES de revelar (después se sabría la media),
 * nota de 1 a 10. Serializada por ciclo para que dos apuestas simultáneas no se pisen.
 */
export async function savePrediction(db: Db, userId: string, cycleId: string, guess: number): Promise<void> {
  if (!Number.isFinite(guess) || guess < 1 || guess > 10) throw invalid("El pronóstico va del 1 al 10.");
  const g = Math.round(guess * 10) / 10;
  await db.tx(async (t) => {
    const [c] = await t.query<{ group_id: string; status: string }>(`SELECT group_id, status FROM cycles WHERE id=$1 FOR UPDATE`, [cycleId]);
    if (!c) throw notFound("Ese ciclo no existe.");
    await requireMember(t, userId, c.group_id);
    if (c.status === "revealed") throw invalid("La quiniela se cierra al revelar.");
    const current = await getPredictions(t, cycleId);
    const updated = current.filter((b) => b.userId !== userId);
    updated.push({ userId, guess: g, at: new Date().toISOString() });
    await t.query(
      `INSERT INTO app_kv (key, value, created_at)
       VALUES ($1, $2, now())
       ON CONFLICT (key) DO UPDATE SET value=$2, created_at=now()`,
      [KEY(cycleId), JSON.stringify({ bets: updated })],
    );
  });
}

export async function getPredictionResults(db: Db, cycleId: string, mean: number): Promise<{
  winner: { userId: string; name: string; color: string; guess: number; diff: number } | null;
  furthest: { userId: string; name: string; color: string; guess: number; diff: number } | null;
  totalBets: number;
}> {
  const bets = await getPredictions(db, cycleId);
  if (!bets.length) return { winner: null, furthest: null, totalBets: 0 };

  const users = await db.query<any>(`SELECT id, display_name, avatar_color FROM users WHERE id = ANY($1)`, [
    bets.map((b) => b.userId),
  ]);
  const userMap = new Map(users.map((u: any) => [u.id, u]));

  const scored = bets
    .map((b) => {
      const u = userMap.get(b.userId);
      return {
        userId: b.userId,
        name: u?.display_name ?? "Alguien",
        color: u?.avatar_color ?? "#888",
        guess: b.guess,
        diff: Math.round(Math.abs(b.guess - mean) * 10) / 10,
      };
    })
    .sort((a, b) => a.diff - b.diff);

  const winner = scored[0] ?? null;
  const furthest = scored.length >= 2 ? scored[scored.length - 1] : null;

  return {
    winner,
    furthest: furthest && furthest.diff > (winner?.diff ?? 0) ? furthest : null,
    totalBets: bets.length,
  };
}
