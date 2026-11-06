import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { setup, withAlbum, submitAs, watched } from "./helpers";
import type { Db } from "@/lib/db";
import { ensureOpenCycle } from "@/lib/domain/cycles";
import { revealCycle, getRevealPayload, getRevealedReviews, grantException } from "@/lib/domain/reveal";
import { listArchive, groupStats } from "@/lib/domain/archive";
import { revealedRows } from "@/lib/domain/games";
import { records } from "@/lib/domain/insights";
import { getMemberTrajectory } from "@/lib/domain/memberTrajectory";
import { canReadRevealedCycle, leaveGroup, requestJoin, decideJoin } from "@/lib/domain/groups";
import { loadWrapped } from "@/lib/domain/wrapped";
import { cycleVisible } from "@/lib/domain/visibility";

/** Revela el ciclo abierto con un álbum de título dado; reseñan los activos indicados. */
async function revealWith(db: Db, ownerId: string, groupId: string, title: string, voters: string[], excepted: string[] = []) {
  const c = await ensureOpenCycle(db, groupId);
  await withAlbum(db, c.id, c.picker_id, { title });
  for (const v of voters) await submitAs(db, v, c.id, 7, `Reseña de ${title} con suficiente texto`);
  for (const e of excepted) await grantException(db, ownerId, c.id, e, "fuera");
  await revealCycle(db, ownerId, c.id);
  // Estas pruebas tratan de periodos de membresía: todos los integrantes activos ya vieron la revelación.
  const act = await db.query<{ user_id: string }>(`SELECT user_id FROM memberships WHERE group_id=$1 AND status='active'`, [groupId]);
  await watched(db, c.id, act.map((a) => a.user_id));
  return c.id;
}

async function surfaces(db: Db, userId: string, groupId: string) {
  const titles = (xs: { title: string }[]) => [...new Set(xs.map((x) => x.title))].sort();
  return {
    archive: titles(await listArchive(db, userId, groupId)),
    games: titles(await revealedRows(db, userId, groupId)),
    stats: (await groupStats(db, userId, groupId)).albums,
  };
}

describe("visibilidad histórica: todo lo previo + periodos, sin huecos", () => {
  it("historial importado (anterior al ingreso de todos) es visible para los integrantes", async () => {
    const { db, ids, g } = await setup(3);
    const [alb] = await db.query<any>(`INSERT INTO albums (group_id,title,artist,source) VALUES ($1,'Importado','Banda','import') RETURNING id`, [g.id]);
    const [old] = await db.query<any>(`INSERT INTO cycles (group_id,ordinal,picker_id,album_id,status,starts_at,target_at,revealed_at,revealed_by)
      VALUES ($1,99,$2,$3,'revealed','2026-09-05T22:00-05:00','2026-09-12T22:00-05:00','2026-09-12T22:00-05:00',$2) RETURNING id`, [g.id, ids[1], alb.id]);
    await db.query(`INSERT INTO reviews (cycle_id,user_id,body,rating,submitted_at,imported) VALUES ($1,$2,'importada de whatsapp',8,'2026-09-12T22:00-05:00',true)`, [old.id, ids[2]]);
    for (const viewer of ids) {
      expect((await surfaces(db, viewer, g.id)).archive).toEqual(["Importado"]);
      expect((await getRevealPayload(db, viewer, old.id)).stats.mean).toBe(8);
      expect(await canReadRevealedCycle(db, g.id, viewer, old.id)).toBe(true);
    }
  });

  it("reingreso: ve lo previo y su periodo actual, NO lo revelado mientras estuvo fuera; no ve nada tras salir", async () => {
    const { db, ids, g, code } = await setup(4); // ana dueña, beto, caro, dani
    const [ana, beto, caro, dani] = ids;
    const before = await revealWith(db, ana, g.id, "Antes", [ana, beto, caro, dani]);
    await leaveGroup(db, caro, g.id);
    const gap = await revealWith(db, ana, g.id, "Hueco", [ana, beto, dani]);
    // caro (exintegrante) no ve el hueco
    await expect(getRevealPayload(db, caro, gap)).rejects.toThrow(/acceso/);
    await requestJoin(db, caro, code);
    await decideJoin(db, ana, g.id, caro, true);
    const after = await revealWith(db, ana, g.id, "Después", [ana, beto, caro, dani]);

    const s = await surfaces(db, caro, g.id);
    expect(s.archive).toEqual(["Antes", "Después"]);
    expect(s.games).toEqual(["Antes", "Después"]);
    expect(s.stats).toBe(2);
    await expect(getRevealPayload(db, caro, gap)).rejects.toThrow(/acceso/);
    await expect(getRevealedReviews(db, caro, gap)).rejects.toThrow(/acceso/);
    expect(await canReadRevealedCycle(db, g.id, caro, gap)).toBe(false);
    expect(await canReadRevealedCycle(db, g.id, caro, before)).toBe(true);
    expect(await canReadRevealedCycle(db, g.id, caro, after)).toBe(true);
    // récords y trayectorias de terceros tampoco filtran el hueco
    const rec = JSON.stringify(await records(db, caro, g.id));
    expect(rec).not.toContain(gap);
    const traj = await getMemberTrajectory(db, caro, g.id, beto);
    expect(traj.entries.map((e) => e.albumTitle)).toEqual(["Antes", "Después"]);
    // el ranking mensual del Wrapped no menciona el disco del hueco
    expect(JSON.stringify(await loadWrapped(db, after, caro))).not.toContain("Hueco");
    // los demás sí ven los tres
    expect((await surfaces(db, beto, g.id)).archive).toEqual(["Antes", "Después", "Hueco"]);

    // dani sale ANTES de una revelación en la que participó: no accede a ese disco
    const c = await ensureOpenCycle(db, g.id);
    await withAlbum(db, c.id, c.picker_id, { title: "Salió antes" });
    await submitAs(db, dani, c.id, 9, "Escuché y reseñé, pero me voy antes de revelar");
    await leaveGroup(db, dani, g.id);
    for (const v of [ana, beto, caro]) await submitAs(db, v, c.id, 6).catch(() => {});
    await revealCycle(db, ana, c.id);
    await expect(getRevealPayload(db, dani, c.id)).rejects.toThrow(/acceso/);
    expect(await canReadRevealedCycle(db, g.id, dani, before)).toBe(true);
  });

  it("quien nunca fue integrante no ve nada", async () => {
    const { db, ids, g } = await setup(2);
    const x = await revealWith(db, ids[0], g.id, "Privado", [ids[0], ids[1]]);
    const other = await setup(1);
    await expect(getRevealPayload(db, other.ids[0], x)).rejects.toThrow(/acceso/);
  });

  it("la regla TS coincide con la SQL en los bordes (intervalo semiabierto)", () => {
    const d = (s: string) => new Date(s);
    const p = [{ joinedAt: d("2026-10-01"), leftAt: d("2026-10-10") }, { joinedAt: d("2026-10-20"), leftAt: null }];
    expect(cycleVisible(p, d("2026-09-01"))).toBe(true);   // previo
    expect(cycleVisible(p, d("2026-10-01"))).toBe(true);   // al entrar
    expect(cycleVisible(p, d("2026-10-10"))).toBe(false);  // al salir: ya fuera
    expect(cycleVisible(p, d("2026-10-15"))).toBe(false);  // hueco
    expect(cycleVisible(p, d("2026-10-21"))).toBe(true);   // reingreso
    expect(cycleVisible([], d("2026-09-01"))).toBe(false); // nunca integrante
  });
});
