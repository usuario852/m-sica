import { visibleCycleSql } from "./visibility";
import type { Db } from "../db";
import { requireMember } from "./groups";

/**
 * Récords del archivo (solo con discos ya revelados): quién trae los mejores discos, el disco que más los dividió
 * y el de más consenso, y con quién coincides más y menos. Sin promedios históricos por persona.
 */
export interface Records {
  pickers: { name: string; color: string; mean: number; albums: number }[];
  divided: { cycleId: string; title: string; cover: string | null; min: number; max: number; spread: number } | null;
  consensus: { cycleId: string; title: string; cover: string | null; min: number; max: number; spread: number } | null;
  soul: {
    best: { userId: string; name: string; color: string; match: number; shared: number } | null;
    worst: { userId: string; name: string; color: string; match: number; shared: number } | null;
    all?: { userId: string; name: string; color: string; match: number; shared: number }[];
  } | null;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export function computeRecords(rows: { cycleId: string; title: string; cover: string | null; pickerId: string; pickerName: string; pickerColor: string; userId: string; name: string; color: string; rating: number }[], me: string): Records {
  const byCycle = new Map<string, typeof rows>();
  for (const r of rows) (byCycle.get(r.cycleId) ?? byCycle.set(r.cycleId, []).get(r.cycleId)!).push(r);
  const albums = [...byCycle.values()].map((l) => {
    const xs = l.map((x) => x.rating), mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
    return { cycleId: l[0].cycleId, title: l[0].title, cover: l[0].cover, pickerId: l[0].pickerId, pickerName: l[0].pickerName, pickerColor: l[0].pickerColor, mean, sd, n: xs.length, min: Math.min(...xs), max: Math.max(...xs) };
  });
  const byPicker = new Map<string, typeof albums>();
  for (const a of albums) (byPicker.get(a.pickerId) ?? byPicker.set(a.pickerId, []).get(a.pickerId)!).push(a);
  const pickers = [...byPicker.values()].map((l) => ({ name: l[0].pickerName, color: l[0].pickerColor, mean: r1(l.reduce((s, a) => s + a.mean, 0) / l.length), albums: l.length })).sort((a, b) => b.mean - a.mean || b.albums - a.albums);
  const multi = albums.filter((a) => a.n >= 2);
  const div = [...multi].sort((a, b) => b.sd - a.sd)[0];
  const con = [...albums.filter((a) => a.n >= 3)].sort((a, b) => a.sd - b.sd)[0];
  const pack = (a: typeof albums[number] | undefined) => (a ? { cycleId: a.cycleId, title: a.title, cover: a.cover, min: a.min, max: a.max, spread: r1(a.max - a.min) } : null);
  // con quién coincides: 100 menos la distancia media (en puntos ×10), con al menos 2 discos en común
  const mine = new Map(rows.filter((r) => r.userId === me).map((r) => [r.cycleId, r.rating]));
  const others = new Map<string, { userId: string; name: string; color: string; diffs: number[] }>();
  for (const r of rows) {
    if (r.userId === me || !mine.has(r.cycleId)) continue;
    const e = others.get(r.userId) ?? { userId: r.userId, name: r.name, color: r.color, diffs: [] };
    e.diffs.push(Math.abs(r.rating - mine.get(r.cycleId)!));
    others.set(r.userId, e);
  }
  const pairs = [...others.values()].filter((o) => o.diffs.length >= 2).map((o) => ({ userId: o.userId, name: o.name, color: o.color, shared: o.diffs.length, match: Math.max(0, Math.round(100 - (o.diffs.reduce((a, b) => a + b, 0) / o.diffs.length) * 10)) })).sort((a, b) => b.match - a.match);
  return {
    pickers,
    divided: div && div.max - div.min >= 1 ? pack(div) : null,
    consensus: con && con !== div ? pack(con) : null,
    soul: pairs.length ? { best: pairs[0], worst: pairs.length > 1 ? pairs[pairs.length - 1] : null, all: pairs } : null,
  };
}

export async function records(db: Db, userId: string, groupId: string): Promise<Records> {
  await requireMember(db, userId, groupId);
  const rows = await db.query<any>(
    `SELECT c.id AS cycle_id, a.title, a.cover_url, c.picker_id, pu.display_name AS picker_name, pu.avatar_color AS picker_color, u.id AS user_id, u.display_name, u.avatar_color, r.rating
       FROM cycles c JOIN albums a ON a.id=c.album_id JOIN users pu ON pu.id=c.picker_id
       JOIN reviews r ON r.cycle_id=c.id AND r.submitted_at IS NOT NULL AND r.late=false JOIN users u ON u.id=r.user_id
      WHERE c.group_id=$1 AND ${visibleCycleSql("c", "$2")}`,
    [groupId, userId],
  );
  return computeRecords(rows.map((x: any) => ({ cycleId: x.cycle_id, title: x.title, cover: x.cover_url, pickerId: x.picker_id, pickerName: x.picker_name, pickerColor: x.picker_color, userId: x.user_id, name: x.display_name, color: x.avatar_color, rating: Number(x.rating) })), userId);
}
