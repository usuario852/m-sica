import { createHash, randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import type { Db } from "../db";
import { DomainError, invalid } from "./errors";

const SESSION_DAYS = 30;
import { PEOPLE_PALETTE, isPaletteColor } from "../people";
const AVATARS = PEOPLE_PALETTE.map((p) => p.c);

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const randomToken = (bytes = 32) => randomBytes(bytes).toString("base64url");

export function normalizeUsername(raw: string): string {
  const u = raw.trim().toLowerCase();
  if (!/^[a-z0-9_.-]{3,24}$/.test(u)) {
    throw invalid("El usuario debe tener 3 a 24 caracteres: letras, números, punto, guion o guion bajo.");
  }
  return u;
}

export function checkPassword(pw: string) {
  if (pw.length < 8) throw invalid("La contraseña debe tener al menos 8 caracteres.");
  if (pw.length > 200) throw invalid("La contraseña es demasiado larga.");
}

export interface SessionUser {
  id: string;
  username: string;
  displayName: string;
  avatarColor: string;
  theme: "system" | "light" | "dark";
  autoplayReveal: boolean;
}

/** Límite de intentos por clave (usuario o IP) en una ventana de 15 minutos. */
async function assertNotThrottled(db: Db, key: string, max: number) {
  const r = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM auth_attempts WHERE key = $1 AND at > now() - interval '15 minutes'`,
    [key],
  );
  if (r[0].n >= max) throw new DomainError("RATE_LIMITED", "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.");
}
const recordAttempt = (db: Db, key: string) => db.query(`INSERT INTO auth_attempts (key) VALUES ($1)`, [key]);

export async function register(db: Db, input: { username: string; displayName: string; password: string }) {
  const username = normalizeUsername(input.username);
  const displayName = input.displayName.trim();
  if (!displayName || displayName.length > 40) throw invalid("El nombre visible debe tener entre 1 y 40 caracteres.");
  checkPassword(input.password);
  const pwHash = await hash(input.password);
  const color = AVATARS[Math.floor(Math.random() * AVATARS.length)];
  try {
    const r = await db.query<{ id: string }>(
      `INSERT INTO users (username, display_name, avatar_color, password_hash) VALUES ($1,$2,$3,$4) RETURNING id`,
      [username, displayName, color, pwHash],
    );
    return r[0].id;
  } catch (e: any) {
    if (String(e?.message).includes("users_username_key") || e?.code === "23505") {
      throw new DomainError("CONFLICT", "Ese nombre de usuario ya existe.");
    }
    throw e;
  }
}

let dummyHash: Promise<string> | null = null;
const getDummyHash = () => (dummyHash ??= hash("contraseña-ficticia-para-igualar-tiempos"));

export async function login(db: Db, input: { username: string; password: string; ip?: string }) {
  const username = input.username.trim().toLowerCase();
  await assertNotThrottled(db, `login:u:${username}`, 5);
  if (input.ip) await assertNotThrottled(db, `login:ip:${input.ip}`, 30);
  const rows = await db.query<{ id: string; password_hash: string }>(`SELECT id, password_hash FROM users WHERE username = $1`, [username]);
  const user = rows[0];
  let ok = false;
  try {
    ok = await verify(user?.password_hash ?? (await getDummyHash()), input.password);
  } catch {
    ok = false;
  }
  if (!user || !ok) {
    await recordAttempt(db, `login:u:${username}`);
    if (input.ip) await recordAttempt(db, `login:ip:${input.ip}`);
    throw new DomainError("BAD_CREDENTIALS", "Usuario o contraseña incorrectos.");
  }
  await db.query(`DELETE FROM auth_attempts WHERE key = $1`, [`login:u:${username}`]);
  return createSession(db, user.id);
}

export async function createSession(db: Db, userId: string) {
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.query(`INSERT INTO sessions (id, user_id, expires_at) VALUES ($1,$2,$3)`, [sha256(token), userId, expires]);
  return { token, expires };
}

export async function destroySession(db: Db, token: string) {
  await db.query(`DELETE FROM sessions WHERE id = $1`, [sha256(token)]);
}

export async function userFromToken(db: Db, token: string | undefined): Promise<SessionUser | null> {
  if (!token) return null;
  const r = await db.query<any>(
    `SELECT u.id, u.username, u.display_name, u.avatar_color, u.theme, u.autoplay_reveal
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = $1 AND s.expires_at > now()`,
    [sha256(token)],
  );
  if (!r[0]) return null;
  const u = r[0];
  return { id: u.id, username: u.username, displayName: u.display_name, avatarColor: u.avatar_color, theme: u.theme, autoplayReveal: u.autoplay_reveal };
}

export async function changePassword(db: Db, userId: string, current: string, next: string) {
  checkPassword(next);
  const r = await db.query<{ password_hash: string }>(`SELECT password_hash FROM users WHERE id = $1`, [userId]);
  if (!r[0] || !(await verify(r[0].password_hash, current))) throw new DomainError("BAD_CREDENTIALS", "La contraseña actual no es correcta.");
  await db.tx(async (t) => {
    await t.query(`UPDATE users SET password_hash = $2 WHERE id = $1`, [userId, await hash(next)]);
    await t.query(`DELETE FROM sessions WHERE user_id = $1`, [userId]);
  });
}

/** Colores que ya usan otras personas de tus grupos activos (para no repetir dentro de un grupo). */
export async function takenColors(db: Db, userId: string): Promise<Map<string, string>> {
  const rows = await db.query<{ avatar_color: string; display_name: string }>(
    `SELECT DISTINCT u.avatar_color, u.display_name FROM memberships m JOIN memberships mine ON mine.group_id=m.group_id AND mine.user_id=$1 AND mine.status='active'
       JOIN users u ON u.id=m.user_id WHERE m.status='active' AND m.user_id<>$1`,
    [userId],
  );
  return new Map(rows.map((r) => [r.avatar_color.toLowerCase(), r.display_name]));
}

export async function setColor(db: Db, userId: string, color: string) {
  if (!isPaletteColor(color)) throw invalid("Elige uno de los colores de la paleta.");
  const taken = await takenColors(db, userId);
  if (taken.has(color.toLowerCase())) throw new DomainError("CONFLICT", `Ese color ya lo tiene ${taken.get(color.toLowerCase())}.`);
  await db.query(`UPDATE users SET avatar_color=$2 WHERE id=$1`, [userId, color]);
}

export async function updatePrefs(db: Db, userId: string, p: { theme?: string; autoplayReveal?: boolean; displayName?: string }) {
  if (p.theme && !["system", "light", "dark"].includes(p.theme)) throw invalid("Tema no válido.");
  if (p.displayName !== undefined && (!p.displayName.trim() || p.displayName.length > 40)) throw invalid("Nombre no válido.");
  await db.query(
    `UPDATE users SET theme = COALESCE($2, theme), autoplay_reveal = COALESCE($3, autoplay_reveal), display_name = COALESCE($4, display_name) WHERE id = $1`,
    [userId, p.theme ?? null, p.autoplayReveal ?? null, p.displayName?.trim() ?? null],
  );
}

/** El propietario del grupo emite un código de un solo uso; nunca obtiene sesión ni contraseña ajena. */
export async function issueResetCode(db: Db, ownerId: string, groupId: string, targetUserId: string) {
  const own = await db.query(`SELECT 1 FROM memberships WHERE group_id=$1 AND user_id=$2 AND role='owner' AND status='active'`, [groupId, ownerId]);
  if (!own[0]) throw new DomainError("FORBIDDEN", "Solo el propietario puede emitir códigos de recuperación.");
  const tgt = await db.query(`SELECT 1 FROM memberships WHERE group_id=$1 AND user_id=$2 AND status='active'`, [groupId, targetUserId]);
  if (!tgt[0]) throw new DomainError("NOT_FOUND", "Esa persona no es miembro activo del grupo.");
  if (targetUserId === ownerId) throw invalid("Para tu propia cuenta usa «Cambiar contraseña» en Ajustes.");
  const code = randomToken(9);
  await db.tx(async (t) => {
    await t.query(`UPDATE password_resets SET used_at = now() WHERE user_id = $1 AND used_at IS NULL`, [targetUserId]);
    await t.query(
      `INSERT INTO password_resets (user_id, group_id, token_hash, issued_by, expires_at) VALUES ($1,$2,$3,$4, now() + interval '30 minutes')`,
      [targetUserId, groupId, sha256(code), ownerId],
    );
    await t.query(`INSERT INTO audit_events (group_id, actor_id, action, detail) VALUES ($1,$2,'reset_code_issued',$3)`, [groupId, ownerId, JSON.stringify({ target: targetUserId })]);
  });
  return code;
}

export async function redeemResetCode(db: Db, input: { username: string; code: string; newPassword: string; ip?: string }) {
  const username = input.username.trim().toLowerCase();
  checkPassword(input.newPassword);
  await assertNotThrottled(db, `reset:u:${username}`, 5);
  const u = await db.query<{ id: string }>(`SELECT id FROM users WHERE username = $1`, [username]);
  const fail = async () => {
    await recordAttempt(db, `reset:u:${username}`);
    throw new DomainError("BAD_CODE", "Código no válido, caducado o ya usado.");
  };
  if (!u[0]) return fail();
  const r = await db.query<{ id: string; group_id: string }>(
    `SELECT id, group_id FROM password_resets WHERE user_id=$1 AND token_hash=$2 AND used_at IS NULL AND expires_at > now()`,
    [u[0].id, sha256(input.code.trim())],
  );
  if (!r[0]) return fail();
  const newHash = await hash(input.newPassword);
  await db.tx(async (t) => {
    const upd = await t.query(`UPDATE password_resets SET used_at = now() WHERE id = $1 AND used_at IS NULL RETURNING id`, [r[0].id]);
    if (!upd[0]) throw new DomainError("BAD_CODE", "Código no válido, caducado o ya usado.");
    await t.query(`UPDATE users SET password_hash = $2 WHERE id = $1`, [u[0].id, newHash]);
    await t.query(`DELETE FROM sessions WHERE user_id = $1`, [u[0].id]);
    await t.query(`INSERT INTO audit_events (group_id, actor_id, action, detail) VALUES ($1,$2,'reset_code_redeemed',$3)`, [r[0].group_id, u[0].id, "{}"]);
  });
}
