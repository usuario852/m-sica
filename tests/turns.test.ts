import { describe, expect, it } from "vitest";
import { setup, withAlbum, submitAs } from "./helpers";
import { ensureOpenCycle, pickDeadline, setPickHours, skipAllExpiredPicks, skipExpiredPick } from "@/lib/domain/cycles";
import { revealCycle } from "@/lib/domain/reveal";
import { setCyclePicker } from "@/lib/domain/groups";

const H = 3_600_000;

describe("turnos estrictos con plazo para elegir", () => {
  it("el plazo inicial es de 72 h desde que empieza el turno (la revelación anterior)", async () => {
    const { db, g, cycle } = await setup();
    const row = (await db.query<any>(`SELECT pick_hours FROM groups WHERE id=$1`, [g.id]))[0];
    expect(Number(row.pick_hours)).toBe(72);
    expect(pickDeadline(cycle, 72).getTime() - new Date(cycle.starts_at).getTime()).toBe(72 * H);
  });

  it("antes del plazo no pasa nada; vencido, pierde el turno y elige el siguiente", async () => {
    const { db, ids, g, cycle } = await setup();
    const start = new Date(cycle.starts_at).getTime();
    expect(await skipExpiredPick(db, g.id, new Date(start + 71 * H))).toBeNull();
    const skipped = await skipExpiredPick(db, g.id, new Date(start + 72 * H));
    expect(skipped?.picker_id).toBe(ids[1]);
    expect(skipped?.id).toBe(cycle.id);
    // Idempotente: el turno nuevo tiene su propio plazo completo desde el cambio.
    expect(await skipExpiredPick(db, g.id, new Date(start + 72 * H + 1000))).toBeNull();
    const audit = await db.query<any>(`SELECT detail FROM audit_events WHERE group_id=$1 AND action='turn_skipped'`, [g.id]);
    expect(audit).toHaveLength(1);
    const notes = await db.query<any>(`SELECT body FROM notifications WHERE group_id=$1 AND body LIKE '%pierde el turno%'`, [g.id]);
    expect(notes.length).toBe(ids.length);
  });

  it("quien perdió el turno vuelve a elegir al final de la vuelta", async () => {
    const { db, ids, g, cycle } = await setup(); // orden: ana(0) beto(1) caro(2) dani(3)
    const start = new Date(cycle.starts_at).getTime();
    await skipExpiredPick(db, g.id, new Date(start + 73 * H)); // ana pierde → beto
    const order: string[] = [];
    let c = (await db.query<any>(`SELECT * FROM cycles WHERE id=$1`, [cycle.id]))[0];
    for (let k = 0; k < 4; k++) {
      order.push(c.picker_id);
      await withAlbum(db, c.id, c.picker_id);
      for (const id of ids) await submitAs(db, id, c.id, 7);
      await revealCycle(db, ids[0], c.id);
      c = await ensureOpenCycle(db, g.id);
    }
    order.push(c.picker_id);
    expect(order).toEqual([ids[1], ids[2], ids[3], ids[0], ids[1]]);
  });

  it("no salta si ya hay disco o si el club tiene una sola persona", async () => {
    const { db, ids, g, cycle } = await setup();
    await withAlbum(db, cycle.id, ids[0]);
    expect(await skipExpiredPick(db, g.id, new Date(Date.now() + 500 * H))).toBeNull();
    const solo = await setup(1);
    expect(await skipExpiredPick(solo.db, solo.g.id, new Date(Date.now() + 500 * H))).toBeNull();
  });

  it("el propietario ajusta el plazo (12–336 h) y reasignar a mano reinicia el plazo", async () => {
    const { db, ids, g, cycle } = await setup();
    await expect(setPickHours(db, ids[1], g.id, 24)).rejects.toThrow(/propietario/);
    await expect(setPickHours(db, ids[0], g.id, 6)).rejects.toThrow(/12 a 336/);
    await expect(setPickHours(db, ids[0], g.id, "abc")).rejects.toThrow(/12 a 336/);
    await setPickHours(db, ids[0], g.id, "24");
    const start = new Date(cycle.starts_at).getTime();
    expect((await skipExpiredPick(db, g.id, new Date(start + 25 * H)))?.picker_id).toBe(ids[1]);
    await setCyclePicker(db, ids[0], g.id, cycle.id, ids[3]);
    const c = (await db.query<any>(`SELECT * FROM cycles WHERE id=$1`, [cycle.id]))[0];
    expect(c.picker_id).toBe(ids[3]);
    expect(Math.abs(new Date(c.pick_since).getTime() - Date.now())).toBeLessThan(60_000);
  });

  it("el cron recorre todos los clubes", async () => {
    const a = await setup();
    const start = new Date(a.cycle.starts_at).getTime();
    expect(await skipAllExpiredPicks(a.db, new Date(start + 80 * H))).toBe(1);
    expect(await skipAllExpiredPicks(a.db, new Date(start + 80 * H))).toBe(0);
  });
});
