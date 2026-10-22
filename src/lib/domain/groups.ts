import type { Db } from "../db";
import { randomToken } from "./auth";
import { DomainError, conflict, forbidden, invalid, notFound } from "./errors";
import { boundaryAtLeast, firstTarget } from "../time";
import { PEOPLE_PALETTE } from "../people";

/** Límite provisional acordado para la versión actual; cambiar aquí si se habilitan grupos mayores. */
export const MAX_ACTIVE_GROUP_MEMBERS = 15;

export interface GroupCtx {
  groupId: string;
  slug: string;
  name: string;
  role: "owner" | "member";
  cycleDays: number;
  anchorAt: Date;
}

function slugify(s: string) {
  return (
    s
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 30) || "club"
  );
}

export async function audit(db: Db, groupId: string | null, actorId: string | null, action: string, detail: object = {}) {
  await db.query(`INSERT INTO audit_events (group_id, actor_id, action, detail) VALUES ($1,$2,$3,$4)`, [groupId, actorId, action, JSON.stringify(detail)]);
}

export async function notify(db: Db, groupId: string, userIds: string[], kind: string, body: string) {
  for (const uid of userIds) {
    await db.query(`INSERT INTO notifications (user_id, group_id, kind, body) VALUES ($1,$2,$3,$4)`, [uid, groupId, kind, body]);
  }
}

export async function activeMemberIds(db: Db, groupId: string): Promise<string[]> {
  const r = await db.query<{ user_id: string }>(`SELECT user_id FROM memberships WHERE group_id=$1 AND status='active' ORDER BY position, created_at`, [groupId]);
  return r.map((x) => x.user_id);
}

export async function createGroup(db: Db, userId: string, name: string) {
  const n = name.trim();
  if (!n || n.length > 60) throw invalid("El nombre del grupo debe tener entre 1 y 60 caracteres.");
  const slug = `${slugify(n)}-${randomToken(3).toLowerCase().replace(/[^a-z0-9]/g, "x")}`;
  const now = new Date();
  const target = firstTarget(now);
  const anchor = new Date(target.getTime() - 7 * 86_400_000);
  return db.tx(async (t) => {
    const g = await t.query<{ id: string }>(`INSERT INTO groups (slug, name, anchor_at) VALUES ($1,$2,$3) RETURNING id`, [slug, n, anchor]);
    await t.query(`INSERT INTO memberships (group_id, user_id, role, status, position, joined_at) VALUES ($1,$2,'owner','active',0, now())`, [g[0].id, userId]);
    await t.query(`INSERT INTO membership_periods(group_id,user_id,joined_at) VALUES ($1,$2,now())`, [g[0].id,userId]);
    await t.query(`INSERT INTO invitations (group_id, code, created_by) VALUES ($1,$2,$3)`, [g[0].id, newInviteCode(), userId]);
    await audit(t, g[0].id, userId, "group_created", { name: n });
    return { id: g[0].id, slug };
  });
}

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function newInviteCode() {
  const bytes = randomToken(10);
  let out = "";
  for (let i = 0; i < 8; i++) out += CODE_ALPHABET[bytes.charCodeAt(i) % CODE_ALPHABET.length];
  return out;
}

export async function memberContext(db: Db, userId: string, slug: string): Promise<GroupCtx | null> {
  const r = await db.query<any>(
    `SELECT g.id, g.slug, g.name, g.cycle_days, g.anchor_at, m.role
       FROM groups g JOIN memberships m ON m.group_id = g.id
      WHERE g.slug = $1 AND m.user_id = $2 AND m.status = 'active'`,
    [slug, userId],
  );
  if (!r[0]) return null;
  return { groupId: r[0].id, slug: r[0].slug, name: r[0].name, role: r[0].role, cycleDays: r[0].cycle_days, anchorAt: new Date(r[0].anchor_at) };
}

export async function requireOwner(db: Db, userId: string, groupId: string) {
  const r = await db.query(`SELECT 1 FROM memberships WHERE group_id=$1 AND user_id=$2 AND role='owner' AND status='active'`, [groupId, userId]);
  if (!r[0]) throw forbidden("Solo el propietario puede hacer esto.");
}
export async function requireMember(db: Db, userId: string, groupId: string) {
  const r = await db.query(`SELECT 1 FROM memberships WHERE group_id=$1 AND user_id=$2 AND status='active'`, [groupId, userId]);
  if (!r[0]) throw forbidden("No perteneces a este grupo.");
}

export async function myGroups(db: Db, userId: string) {
  return db.query<{ slug: string; name: string; role: string; status: string }>(
    `SELECT g.slug, g.name, m.role, m.status FROM memberships m JOIN groups g ON g.id = m.group_id WHERE m.user_id = $1 AND m.status IN ('active','pending','left') ORDER BY m.created_at`,
    [userId],
  );
}

/** Solicitud de ingreso con código: queda PENDIENTE hasta que el propietario la apruebe. */
export async function requestJoin(db: Db, userId: string, rawCode: string) {
  const code = rawCode.trim().toUpperCase();
  const inv = await db.query<{ group_id: string }>(`SELECT group_id FROM invitations WHERE code = $1 AND revoked_at IS NULL`, [code]);
  if (!inv[0]) throw new DomainError("NOT_FOUND", "Código de invitación no válido o revocado.");
  const gid = inv[0].group_id;
  const ex = await db.query<{ status: string }>(`SELECT status FROM memberships WHERE group_id=$1 AND user_id=$2`, [gid, userId]);
  if (ex[0]?.status === "active") throw conflict("Ya perteneces a ese grupo.");
  if (ex[0]?.status === "pending") throw conflict("Tu solicitud ya está pendiente de aprobación.");
  await db.tx(async (t) => {
    if (ex[0]) await t.query(`UPDATE memberships SET status='pending', left_at=NULL WHERE group_id=$1 AND user_id=$2`, [gid, userId]);
    else await t.query(`INSERT INTO memberships (group_id, user_id, status) VALUES ($1,$2,'pending')`, [gid, userId]);
    const owner = await t.query<{ user_id: string }>(`SELECT user_id FROM memberships WHERE group_id=$1 AND role='owner' AND status='active'`, [gid]);
    const u = await t.query<{ display_name: string }>(`SELECT display_name FROM users WHERE id=$1`, [userId]);
    await notify(t, gid, owner.map((o) => o.user_id), "join_request", `${u[0].display_name} pide unirse al grupo.`);
    await audit(t, gid, userId, "join_requested");
  });
  const g = await db.query<{ slug: string }>(`SELECT slug FROM groups WHERE id=$1`, [gid]);
  return g[0].slug;
}

export async function pendingRequests(db: Db, ownerId: string, groupId: string) {
  await requireOwner(db, ownerId, groupId);
  return db.query<{ user_id: string; display_name: string; username: string; avatar_color: string }>(
    `SELECT u.id AS user_id, u.display_name, u.username, u.avatar_color FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.group_id=$1 AND m.status='pending' ORDER BY m.created_at`,
    [groupId],
  );
}

export async function decideJoin(db: Db, ownerId: string, groupId: string, userId: string, approve: boolean) {
  await db.tx(async (t) => {
    // Serializa aprobaciones concurrentes; contar sin bloquear el grupo permitiría superar el límite.
    const group = await t.query(`SELECT id FROM groups WHERE id=$1 FOR UPDATE`, [groupId]);
    if (!group[0]) throw notFound("Grupo no encontrado.");
    await requireOwner(t, ownerId, groupId);
    const m = await t.query(`SELECT 1 FROM memberships WHERE group_id=$1 AND user_id=$2 AND status='pending' FOR UPDATE`, [groupId, userId]);
    if (!m[0]) throw notFound("No hay una solicitud pendiente de esa persona.");
    if (approve) {
      const count = await t.query<{ count: number }>(`SELECT count(*)::int AS count FROM memberships WHERE group_id=$1 AND status='active'`, [groupId]);
      if (Number(count[0]?.count ?? 0) >= MAX_ACTIVE_GROUP_MEMBERS) {
        throw invalid(`Este grupo alcanzó el límite provisional de ${MAX_ACTIVE_GROUP_MEMBERS} integrantes activos.`);
      }
      const userColorRow = await t.query<{ avatar_color: string }>(`SELECT avatar_color FROM users WHERE id=$1`, [userId]);
      const currentCol = userColorRow[0]?.avatar_color?.toLowerCase();
      const usedRows = await t.query<{ avatar_color: string }>(
        `SELECT u.avatar_color FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.group_id=$1 AND m.status='active' AND m.user_id <> $2`,
        [groupId, userId],
      );
      const usedCols = new Set(usedRows.map((r) => r.avatar_color.toLowerCase()));
      if (currentCol && usedCols.has(currentCol)) {
        const freeCol = PEOPLE_PALETTE.find((p) => !usedCols.has(p.c.toLowerCase()))?.c ?? PEOPLE_PALETTE[0].c;
        await t.query(`UPDATE users SET avatar_color=$2 WHERE id=$1`, [userId, freeCol]);
      }
      const pos = await t.query<{ p: number }>(`SELECT COALESCE(max(position),0)+1 AS p FROM memberships WHERE group_id=$1`, [groupId]);
      await t.query(`UPDATE memberships SET status='active', joined_at=now(), left_at=NULL, position=$3 WHERE group_id=$1 AND user_id=$2`, [groupId, userId, pos[0].p]);
      await t.query(`INSERT INTO membership_periods(group_id,user_id,joined_at) VALUES ($1,$2,now())`, [groupId,userId]);
      await notify(t, groupId, [userId], "join_approved", "Te aceptaron en el grupo.");
      const rest = await t.query<{ user_id: string }>(`SELECT user_id FROM memberships WHERE group_id=$1 AND status='active' AND user_id <> $2`, [groupId, userId]);
      const nm = await t.query<{ display_name: string }>(`SELECT display_name FROM users WHERE id=$1`, [userId]);
      await notify(t, groupId, rest.map((r) => r.user_id), "member_joined", `${nm[0].display_name} se unió al grupo. Si hay un ciclo en curso, la revelación también espera su reseña.`);
    } else {
      await t.query(`DELETE FROM memberships WHERE group_id=$1 AND user_id=$2 AND status='pending'`, [groupId, userId]);
    }
    await audit(t, groupId, ownerId, approve ? "join_approved" : "join_rejected", { user: userId });
  });
}

export async function currentInvite(db: Db, ownerId: string, groupId: string) {
  await requireOwner(db, ownerId, groupId);
  const r = await db.query<{ code: string }>(`SELECT code FROM invitations WHERE group_id=$1 AND revoked_at IS NULL ORDER BY created_at DESC LIMIT 1`, [groupId]);
  return r[0]?.code ?? null;
}

export async function rotateInvite(db: Db, ownerId: string, groupId: string) {
  await requireOwner(db, ownerId, groupId);
  const code = newInviteCode();
  await db.tx(async (t) => {
    await t.query(`UPDATE invitations SET revoked_at = now() WHERE group_id=$1 AND revoked_at IS NULL`, [groupId]);
    await t.query(`INSERT INTO invitations (group_id, code, created_by) VALUES ($1,$2,$3)`, [groupId, code, ownerId]);
    await audit(t, groupId, ownerId, "invite_rotated");
  });
  return code;
}

export async function listMembers(db: Db, groupId: string) {
  return db.query<{ user_id: string; display_name: string; username: string; avatar_color: string; role: string; position: number }>(
    `SELECT u.id AS user_id, u.display_name, u.username, u.avatar_color, m.role, m.position
       FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.group_id=$1 AND m.status='active' ORDER BY m.position, m.created_at`,
    [groupId],
  );
}

export async function moveMember(db: Db, ownerId: string, groupId: string, userId: string, dir: -1 | 1) {
  await requireOwner(db, ownerId, groupId);
  await db.tx(async (t) => {
    const ms = await t.query<{ user_id: string }>(`SELECT user_id FROM memberships WHERE group_id=$1 AND status='active' ORDER BY position, created_at FOR UPDATE`, [groupId]);
    const ids = ms.map((m) => m.user_id);
    const i = ids.indexOf(userId);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    for (let k = 0; k < ids.length; k++) await t.query(`UPDATE memberships SET position=$3 WHERE group_id=$1 AND user_id=$2`, [groupId, ids[k], k]);
    await audit(t, groupId, ownerId, "rotation_changed", { order: ids });
  });
}

export async function leaveGroup(db: Db, userId: string, groupId: string) {
  await db.tx(async (t) => {
    // Bloquear la fila del grupo serializa salida, aprobación y reingreso.
    await t.query(`SELECT id FROM groups WHERE id=$1 FOR UPDATE`, [groupId]);
    const m = await t.query<{ role: string }>(`SELECT role FROM memberships WHERE group_id=$1 AND user_id=$2 AND status='active' FOR UPDATE`, [groupId,userId]);
    if (!m[0]) throw notFound();
    if (m[0].role === "owner") throw invalid("El propietario debe transferir el rol antes de salir del grupo.");
    await t.query(`UPDATE membership_periods SET left_at=now() WHERE group_id=$1 AND user_id=$2 AND left_at IS NULL`, [groupId,userId]);
    await t.query(`UPDATE memberships SET status='left', left_at=now() WHERE group_id=$1 AND user_id=$2`, [groupId, userId]);
    const awaiting = await t.query<{ id: string }>(
      `SELECT id FROM cycles WHERE group_id=$1 AND status='awaiting_album' AND picker_id=$2 FOR UPDATE`,
      [groupId, userId],
    );
    if (awaiting[0]) {
      const remaining = await activeMemberIds(t, groupId);
      if (remaining.length > 0) {
        const nextPicker = remaining[0];
        await t.query(`UPDATE cycles SET picker_id=$2 WHERE id=$1`, [awaiting[0].id, nextPicker]);
        const nm = await t.query<{ display_name: string }>(`SELECT display_name FROM users WHERE id=$1`, [nextPicker]);
        await notify(t, groupId, remaining, "cycle_started", `Nuevo turno: ${nm[0].display_name} elige el álbum.`);
      }
    }
    await audit(t, groupId, userId, "member_left");
  });
}

export async function transferOwnership(db: Db, ownerId: string, groupId: string, toUserId: string) {
  await requireOwner(db, ownerId, groupId);
  if (toUserId === ownerId) return;
  await db.tx(async (t) => {
    const m = await t.query(`SELECT 1 FROM memberships WHERE group_id=$1 AND user_id=$2 AND status='active'`, [groupId, toUserId]);
    if (!m[0]) throw notFound("Esa persona no es miembro activo.");
    await t.query(`UPDATE memberships SET role='member' WHERE group_id=$1 AND user_id=$2`, [groupId, ownerId]);
    await t.query(`UPDATE memberships SET role='owner' WHERE group_id=$1 AND user_id=$2`, [groupId, toUserId]);
    await audit(t, groupId, ownerId, "ownership_transferred", { to: toUserId });
  });
}

export function targetFor(anchorAt: Date, cycleDays: number, from: Date) {
  return boundaryAtLeast(anchorAt, cycleDays, new Date(from.getTime() + 3 * 86_400_000));
}

/** Permite al líder reasignar quién elige en el ciclo abierto actual (incluso si ya le tocaba a otro). */
export async function setCyclePicker(db: Db, ownerId: string, groupId: string, cycleId: string, newPickerId: string) {
  await requireOwner(db, ownerId, groupId);
  return db.tx(async (t) => {
    const c = await t.query<any>(`SELECT id, status, album_id FROM cycles WHERE id=$1 AND group_id=$2 FOR UPDATE`, [cycleId, groupId]);
    if (!c[0]) throw notFound("Ciclo no encontrado.");
    if (c[0].status === "revealed") throw invalid("El ciclo ya fue revelado.");
    const m = await t.query<{ display_name: string }>(
      `SELECT u.display_name FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.group_id=$1 AND m.user_id=$2 AND m.status='active'`,
      [groupId, newPickerId],
    );
    if (!m[0]) throw notFound("Esa persona no es miembro activo del grupo.");
    await t.query(`UPDATE cycles SET picker_id=$2 WHERE id=$1`, [cycleId, newPickerId]);
    const members = await activeMemberIds(t, groupId);
    await notify(t, groupId, members, "cycle_started", `El líder reasignó el turno: ${m[0].display_name} elige el álbum.`);
    await audit(t, groupId, ownerId, "picker_reassigned", { cycle: cycleId, newPicker: newPickerId });
  });
}

/** Corrige la atribución histórica del álbum sin reescribir reseñas ni la instantánea del Wrapped. */
export async function correctHistoricalPicker(db: Db, ownerId: string, groupId: string, cycleId: string, newPickerId: string, reason: string) {
  const why = reason.trim();
  if (why.length < 5 || why.length > 500) throw invalid("Explica el motivo de la corrección (5 a 500 caracteres).");
  return db.tx(async (t) => {
    await requireOwner(t, ownerId, groupId);
    const rows = await t.query<{ picker_id: string; status: string }>(
      `SELECT picker_id,status FROM cycles WHERE id=$1 AND group_id=$2 FOR UPDATE`, [cycleId, groupId]);
    if (!rows[0] || rows[0].status !== "revealed") throw invalid("Solo se corrige aquí un álbum ya revelado.");
    const valid = await t.query(`SELECT 1 FROM memberships WHERE group_id=$1 AND user_id=$2`, [groupId, newPickerId]);
    if (!valid[0]) throw invalid("El recomendador debe haber pertenecido a este grupo.");
    if (rows[0].picker_id === newPickerId) return false;
    await t.query(`UPDATE cycles SET picker_id=$2 WHERE id=$1 AND group_id=$3`, [cycleId, newPickerId, groupId]);
    await t.query(`DELETE FROM ai_outputs WHERE group_id=$1 AND (key LIKE $2 OR key LIKE $3)`,
      [groupId, `%${cycleId}%`, `trajectory:%`]);
    await audit(t, groupId, ownerId, "historical_picker_corrected", {
      cycle: cycleId, from: rows[0].picker_id, to: newPickerId, reason: why,
    });
    return true;
  });
}

/**
 * Borra todo el historial musical del grupo (ciclos, álbumes, reseñas, notas, borradores de importación y chats),
 * pero preserva el grupo, sus miembros y su código de invitación intactos para poder subir el zip de nuevo en limpio.
 */
export async function resetGroupHistory(db: Db, ownerId: string, groupId: string) {
  await requireOwner(db, ownerId, groupId);
  await db.tx(async (t) => {
    await t.query(`DELETE FROM review_revisions WHERE cycle_id IN (SELECT id FROM cycles WHERE group_id=$1)`, [groupId]);
    await t.query(`DELETE FROM cycles WHERE group_id=$1`, [groupId]);
    await t.query(`DELETE FROM albums WHERE group_id=$1`, [groupId]);
    await t.query(`DELETE FROM ai_outputs WHERE group_id=$1`, [groupId]);
    await t.query(`DELETE FROM ai_chat WHERE group_id=$1`, [groupId]);
    await t.query(`DELETE FROM notifications WHERE group_id=$1`, [groupId]);
    await audit(t, groupId, ownerId, "group_history_reset");
  });
}

/**
 * Elimina el grupo por completo y todo su contenido (solo el propietario).
 */
export async function deleteGroup(db: Db, ownerId: string, groupId: string) {
  await requireOwner(db, ownerId, groupId);
  await db.tx(async (t) => {
    await t.query(`DELETE FROM review_revisions WHERE cycle_id IN (SELECT id FROM cycles WHERE group_id=$1)`, [groupId]);
    await t.query(`DELETE FROM groups WHERE id=$1`, [groupId]);
  });
}

/** La revelacion, no la fecha de recomendacion, determina visibilidad historica. */
export async function canReadRevealedCycle(db: Db, groupId: string, userId: string, cycleId: string): Promise<boolean> {
  const rows = await db.query(`SELECT 1 FROM cycles c JOIN reveal_events e ON e.cycle_id=c.id
    WHERE c.id=$1 AND c.group_id=$2 AND c.status='revealed'
      AND EXISTS (SELECT 1 FROM membership_periods mp
        WHERE mp.group_id=c.group_id AND mp.user_id=$3
          AND e.revealed_at>=mp.joined_at
          AND (mp.left_at IS NULL OR e.revealed_at<mp.left_at))`, [cycleId,groupId,userId]);
  return !!rows[0];
}
