import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { setup } from "./helpers";
import { createSession, destroySession, sha256 } from "@/lib/domain/auth";
import { reconcileSub, saveSub } from "@/lib/push";

const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/dispositivo-compartido", keys: { p256dh: "BKey", auth: "Auth" } };
describe("cambio de cuenta en el mismo teléfono (push)", () => {
  it("cerrar sesión elimina la suscripción del dispositivo", async () => {
    const { db, ids } = await setup(2);
    const s = await createSession(db, ids[0]);
    await saveSub(db, ids[0], sub, sha256(s.token));
    expect(await db.query(`SELECT 1 FROM push_subs`)).toHaveLength(1);
    await destroySession(db, s.token);
    expect(await db.query(`SELECT 1 FROM push_subs`)).toHaveLength(0);
  });
  it("si B entra sin que A cierre sesión, al abrir la app el dispositivo deja de recibir avisos de A", async () => {
    const { db, ids } = await setup(2);
    const a = await createSession(db, ids[0]);
    await saveSub(db, ids[0], sub, sha256(a.token));
    expect(await reconcileSub(db, ids[1], sub.endpoint)).toBe(false);
    expect(await db.query(`SELECT 1 FROM push_subs WHERE user_id=$1`, [ids[0]])).toHaveLength(0);
    expect(await reconcileSub(db, ids[0], sub.endpoint)).toBe(false); // no se reasigna solo: B debe activarlo
  });
  it("el dueño legítimo sigue suscrito", async () => {
    const { db, ids } = await setup(1);
    await saveSub(db, ids[0], sub, null);
    expect(await reconcileSub(db, ids[0], sub.endpoint)).toBe(true);
  });
});
