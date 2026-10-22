import { describe, expect, it } from "vitest";
import { createMemoryDb } from "@/lib/db";
import { register, login, userFromToken, issueResetCode, redeemResetCode } from "@/lib/domain/auth";
import { createGroup, currentInvite, decideJoin, requestJoin, memberContext } from "@/lib/domain/groups";

describe("autenticación", () => {
  it("usuario único, sin email, contraseña mínima", async () => {
    const db = await createMemoryDb();
    await register(db, { username: "Ana", displayName: "Ana", password: "contraseña-1" });
    await expect(register(db, { username: "ana", displayName: "Otra", password: "contraseña-2" })).rejects.toThrow(/ya existe/);
    await expect(register(db, { username: "x", displayName: "X", password: "contraseña-2" })).rejects.toThrow();
    await expect(register(db, { username: "nuevo", displayName: "N", password: "corta" })).rejects.toThrow(/8 caracteres/);
  });

  it("la contraseña no se guarda en claro y el login crea sesión válida", async () => {
    const db = await createMemoryDb();
    const id = await register(db, { username: "ana", displayName: "Ana", password: "contraseña-1" });
    const row = await db.query<any>(`SELECT password_hash FROM users WHERE id=$1`, [id]);
    expect(row[0].password_hash).toMatch(/^\$argon2id\$/);
    const s = await login(db, { username: "ANA", password: "contraseña-1" });
    expect((await userFromToken(db, s.token))?.id).toBe(id);
    expect(await userFromToken(db, "token-falso")).toBeNull();
  });

  it("bloquea por intentos fallidos (rate limit)", async () => {
    const db = await createMemoryDb();
    await register(db, { username: "ana", displayName: "Ana", password: "contraseña-1" });
    for (let i = 0; i < 5; i++) await expect(login(db, { username: "ana", password: "mala" })).rejects.toThrow(/incorrectos/);
    await expect(login(db, { username: "ana", password: "contraseña-1" })).rejects.toThrow(/Demasiados intentos/);
  });

  it("el propietario emite un código de un solo uso y NO obtiene sesión ni contraseña del otro", async () => {
    const db = await createMemoryDb();
    const owner = await register(db, { username: "due", displayName: "Dueño", password: "contraseña-1" });
    const other = await register(db, { username: "otro", displayName: "Otro", password: "contraseña-2" });
    const g = await createGroup(db, owner, "Club");
    await requestJoin(db, other, (await currentInvite(db, owner, g.id))!);
    await decideJoin(db, owner, g.id, other, true);
    const old = await login(db, { username: "otro", password: "contraseña-2" });
    const code = await issueResetCode(db, owner, g.id, other);
    // el propietario no puede iniciar sesión como el otro con el código
    await expect(login(db, { username: "otro", password: code })).rejects.toThrow();
    // la persona usa el código para fijar su propia contraseña
    await redeemResetCode(db, { username: "otro", code, newPassword: "nueva-contraseña-3" });
    expect(await userFromToken(db, old.token)).toBeNull(); // sesiones anteriores invalidadas
    await login(db, { username: "otro", password: "nueva-contraseña-3" });
    // reutilizar el código falla
    await expect(redeemResetCode(db, { username: "otro", code, newPassword: "otra-cosa-123" })).rejects.toThrow(/no válido/);
    // un miembro cualquiera no puede emitir códigos
    await expect(issueResetCode(db, other, g.id, owner)).rejects.toThrow(/propietario/);
  });

  it("un código vencido no sirve", async () => {
    const db = await createMemoryDb();
    const owner = await register(db, { username: "due", displayName: "D", password: "contraseña-1" });
    const other = await register(db, { username: "otro", displayName: "O", password: "contraseña-2" });
    const g = await createGroup(db, owner, "Club");
    await requestJoin(db, other, (await currentInvite(db, owner, g.id))!);
    await decideJoin(db, owner, g.id, other, true);
    const code = await issueResetCode(db, owner, g.id, other);
    await db.query(`UPDATE password_resets SET expires_at = now() - interval '1 minute'`);
    await expect(redeemResetCode(db, { username: "otro", code, newPassword: "nueva-contraseña-3" })).rejects.toThrow(/caducado|no válido/);
  });

  it("limita a 15 integrantes activos incluso con aprobaciones sucesivas", async () => {
    const db = await createMemoryDb();
    const owner = await register(db, { username: "due", displayName: "Dueño", password: "contraseña-1" });
    const g = await createGroup(db, owner, "Club máximo");
    const code = (await currentInvite(db, owner, g.id))!;
    const ids: string[] = [];
    for (let i = 1; i <= 15; i++) {
      const rows = await db.query<{ id: string }>(
        `INSERT INTO users (username, display_name, password_hash) VALUES ($1,$2,'test-hash') RETURNING id`,
        [`miembro${i}`, `Miembro ${i}`],
      );
      ids.push(rows[0].id);
      await requestJoin(db, rows[0].id, code);
      if (i <= 14) await decideJoin(db, owner, g.id, rows[0].id, true);
    }
    const active = await db.query<{ count: number }>(`SELECT count(*)::int AS count FROM memberships WHERE group_id=$1 AND status='active'`, [g.id]);
    expect(Number(active[0].count)).toBe(15);
    await expect(decideJoin(db, owner, g.id, ids[14], true)).rejects.toThrow(/límite provisional de 15/);
    const after = await db.query<{ count: number }>(`SELECT count(*)::int AS count FROM memberships WHERE group_id=$1 AND status='active'`, [g.id]);
    expect(Number(after[0].count)).toBe(15);
  });

  it("registro abierto no da acceso a grupos; ingreso requiere aprobación", async () => {
    const db = await createMemoryDb();
    const owner = await register(db, { username: "due", displayName: "D", password: "contraseña-1" });
    const stranger = await register(db, { username: "ext", displayName: "E", password: "contraseña-2" });
    const g = await createGroup(db, owner, "Club");
    expect(await memberContext(db, stranger, g.slug)).toBeNull();
    await requestJoin(db, stranger, (await currentInvite(db, owner, g.id))!);
    expect(await memberContext(db, stranger, g.slug)).toBeNull(); // pendiente
    await decideJoin(db, owner, g.id, stranger, true);
    expect((await memberContext(db, stranger, g.slug))?.role).toBe("member");
    await expect(requestJoin(db, stranger, "CODIGOMALO")).rejects.toThrow(/no válido/);
  });
});
