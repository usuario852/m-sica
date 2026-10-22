import { visibleCycleSql } from "./visibility";
import type { Db } from "../db";
import { notFound } from "./errors";
import { requireMember } from "./groups";

/** Solo datos originales REVELADOS, del club solicitado; nunca reevaluaciones o borradores. */
export interface TrajectoryEntry {
  cycleId: string;
  ordinal: number;
  revealedAt: string;
  albumTitle: string;
  artist: string;
  coverUrl: string | null;
  rating: number;
  body: string;
}
export interface TrajectoryMember { id: string; name: string; color: string }
export interface MemberTrajectory {
  member: TrajectoryMember;
  entries: TrajectoryEntry[];
  mean: number | null;
  highest: number | null;
  lowest: number | null;
  halfPoints: number;
}

export async function listTrajectoryMembers(db: Db, viewerId: string, groupId: string): Promise<(TrajectoryMember & { reviewed: number })[]> {
  await requireMember(db, viewerId, groupId);
  const rows = await db.query<any>(`
    SELECT u.id, u.display_name, u.avatar_color, COUNT(r.user_id)::int AS reviewed
    FROM memberships m JOIN users u ON u.id=m.user_id
    LEFT JOIN reviews r ON r.user_id=u.id AND r.submitted_at IS NOT NULL AND r.late=false
      AND EXISTS (SELECT 1 FROM cycles c WHERE c.id=r.cycle_id AND c.group_id=m.group_id AND ${visibleCycleSql("c", "$2")})
    WHERE m.group_id=$1 AND m.status='active'
    GROUP BY u.id, u.display_name, u.avatar_color, m.position, m.created_at
    ORDER BY m.position, m.created_at, u.id`, [groupId, viewerId]);
  return rows.map((r: any) => ({ id: String(r.id), name: String(r.display_name), color: String(r.avatar_color), reviewed: Number(r.reviewed) }));
}

export async function getMemberTrajectory(db: Db, viewerId: string, groupId: string, memberId: string): Promise<MemberTrajectory> {
  await requireMember(db, viewerId, groupId);
  // Evita perfiles de usuarios ajenos, pendientes o retirados de otro grupo.
  const members = await db.query<any>(`
    SELECT u.id, u.display_name, u.avatar_color
    FROM memberships m JOIN users u ON u.id=m.user_id
    WHERE m.group_id=$1 AND m.user_id=$2 AND m.status='active'`, [groupId, memberId]);
  if (!members[0]) throw notFound("Ese integrante no pertenece a este club.");
  const rows = await db.query<any>(`
    SELECT c.id AS cycle_id, c.ordinal, c.revealed_at, a.title, a.artist, a.cover_url, r.rating, r.body
    FROM reviews r JOIN cycles c ON c.id=r.cycle_id JOIN albums a ON a.id=c.album_id
    WHERE c.group_id=$1 AND r.user_id=$2 AND ${visibleCycleSql("c", "$3")}
      AND r.submitted_at IS NOT NULL AND r.late=false AND r.rating IS NOT NULL
    ORDER BY c.ordinal ASC, c.id ASC`, [groupId, memberId, viewerId]);
  const entries: TrajectoryEntry[] = rows.map((r: any) => ({
    cycleId: String(r.cycle_id), ordinal: Number(r.ordinal),
    revealedAt: r.revealed_at ? new Date(r.revealed_at).toISOString() : "",
    albumTitle: String(r.title), artist: String(r.artist), coverUrl: r.cover_url ? String(r.cover_url) : null,
    rating: Number(r.rating), body: String(r.body ?? ""),
  }));
  const scores = entries.map((r) => r.rating);
  return {
    member: { id: String(members[0].id), name: String(members[0].display_name), color: String(members[0].avatar_color) },
    entries,
    mean: scores.length ? scores.reduce((x, y) => x + y, 0) / scores.length : null,
    highest: scores.length ? Math.max(...scores) : null,
    lowest: scores.length ? Math.min(...scores) : null,
    halfPoints: scores.filter((x) => !Number.isInteger(x)).length,
  };
}
