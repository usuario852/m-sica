import { describe, expect, it, vi, beforeEach } from "vitest";
vi.mock("server-only", () => ({}));
import { setup, withAlbum, submitAs } from "./helpers";
import { remindMissing } from "@/lib/push";

async function scenario() {
  const { db, ids, g, cycle } = await setup(3);
  await withAlbum(db, cycle.id, ids[0]);
  const now = new Date("2026-10-23T23:00:00-05:00"); // viernes 23:00 Lima
  await db.query(`UPDATE cycles SET status='listening', target_at=$2 WHERE id=$1`, [cycle.id, new Date("2026-10-24T22:00:00-05:00")]);
  for (const u of ids) await db.query(`INSERT INTO push_subs (endpoint,user_id,p256dh,auth) VALUES ($1,$2,'k','a')`, [`https://fcm.googleapis.com/fcm/send/${u}`, u]);
  await submitAs(db, ids[0], cycle.id, 8); // ana ya entregó
  return { db, ids, g, cycle, now };
}

beforeEach(() => { delete process.env.REMINDER_FINAL_HOURS; });

describe("recordatorio 24 h (solo a quien no entregó)", () => {
  it("cinco invocaciones simultáneas envían UN aviso por persona pendiente", async () => {
    const { db, ids, now } = await scenario();
    const sent: string[] = [];
    const send = async (_db: unknown, uid: string) => { sent.push(uid); await new Promise((r) => setTimeout(r, 20)); return 1; };
    await Promise.all(Array.from({ length: 5 }, () => remindMissing(db, now, { send })));
    expect(sent.sort()).toEqual([ids[1], ids[2]].sort());
    await remindMissing(db, now, { send });
    expect(sent).toHaveLength(2);
  });
  it("si no se pudo entregar, se reintenta en la siguiente pasada", async () => {
    const { db, ids, now } = await scenario();
    let ok = false; const sent: string[] = [];
    const send = async (_db: unknown, uid: string) => { if (!ok) return 0; sent.push(uid); return 1; };
    await remindMissing(db, now, { send });
    expect(sent).toEqual([]);
    ok = true;
    await remindMissing(db, now, { send });
    expect(sent.sort()).toEqual([ids[1], ids[2]].sort());
  });
  it("no envía aviso de 4 h salvo configuración explícita", async () => {
    const { db, now } = await scenario();
    const late = new Date(now.getTime() + 21 * 3600_000); // faltan 2 h
    const kinds: string[] = [];
    const send = async (_db: unknown, _u: string, m: { tag?: string }) => { kinds.push(String(m.tag).split("-")[0]); return 1; };
    await remindMissing(db, late, { send });
    expect(kinds.every((k) => k === "missing_24h")).toBe(true);
    process.env.REMINDER_FINAL_HOURS = "4";
    await remindMissing(db, late, { send });
    expect(kinds).toContain("missing_4h");
  });
});
