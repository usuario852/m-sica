import { describe, expect, it } from "vitest";
import { setup } from "./helpers";
import { limaToUtc, setTarget } from "@/lib/domain/cycles";

describe("hora de cierre", () => {
  it("convierte la hora de Lima a UTC", () => {
    expect(limaToUtc("2026-10-17", "22:00")?.toISOString()).toBe("2026-10-18T03:00:00.000Z");
    expect(limaToUtc("2026-13-01", "22:00")).toBeNull();
  });
  it("solo el propietario la cambia, en el futuro y sin pasar de 60 días", async () => {
    const { db, ids, cycle } = await setup();
    const now = new Date("2026-10-17T15:00:00Z");
    const tonight = new Date("2026-10-18T03:00:00Z");
    await expect(setTarget(db, ids[1], cycle.id, tonight, now)).rejects.toThrow();
    await expect(setTarget(db, ids[0], cycle.id, new Date("2026-10-17T15:01:00Z"), now)).rejects.toThrow(/5 minutos/);
    await expect(setTarget(db, ids[0], cycle.id, new Date("2027-02-01T03:00:00Z"), now)).rejects.toThrow(/60 días/);
    await setTarget(db, ids[0], cycle.id, tonight, now);
    const r = await db.query<any>(`SELECT target_at FROM cycles WHERE id=$1`, [cycle.id]);
    expect(new Date(r[0].target_at).toISOString()).toBe(tonight.toISOString());
    const n = await db.query<any>(`SELECT count(*)::int AS n FROM notifications WHERE kind='deadline_changed'`);
    expect(n[0].n).toBe(3);
  });
});
