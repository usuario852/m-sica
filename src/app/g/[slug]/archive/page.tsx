import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { listArchive } from "@/lib/domain/archive";
import { listMembers } from "@/lib/domain/groups";
import { MeButton } from "@/components/rx/Bits";
import Archive, { type ArItem, type ArMember } from "@/components/rx/Archive";
import { after } from "next/server";
import { fallbackGenres, genresInBackground, getGenresMap } from "@/lib/music/genres";

export const metadata = { title: "Archivo" };

export default async function ArchivePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { user, ctx } = await requireGroup(slug);
  const db = await getDb();
  const all = await listArchive(db, user.id, ctx.groupId, { sort: "recent" });
  const members = await listMembers(db, ctx.groupId);
  // Las notas de un disco cuya revelación esta persona aún no terminó no se muestran en el archivo.
  const ids = all.filter((a) => !a.pending).map((a) => a.cycleId);
  const rows = ids.length ? await db.query<{ cycle_id: string; user_id: string; rating: number; display_name: string; avatar_color: string }>(
    `SELECT r.cycle_id, r.user_id, r.rating::float8 AS rating, u.display_name, u.avatar_color FROM reviews r JOIN users u ON u.id=r.user_id
      WHERE r.cycle_id = ANY($1::uuid[]) AND r.submitted_at IS NOT NULL AND r.late=false AND r.rating IS NOT NULL`, [ids]) : [];
  const scores = new Map<string, Record<string, number>>();
  const extra = new Map<string, ArMember>();
  for (const r of rows) {
    (scores.get(r.cycle_id) ?? scores.set(r.cycle_id, {}).get(r.cycle_id)!)[r.user_id] = Number(r.rating);
    if (!members.some((m) => m.user_id === r.user_id)) extra.set(r.user_id, { id: r.user_id, name: r.display_name, color: r.avatar_color });
  }
  // Integrantes en orden de turno (y quien ya no está, al final, para no perder sus notas).
  const mem: ArMember[] = [...members.map((m) => ({ id: m.user_id, name: m.display_name, color: m.avatar_color })), ...extra.values()];
  for (const a of all) if (!mem.some((m) => m.id === a.pickerId)) mem.push({ id: a.pickerId, name: a.pickerName, color: a.pickerColor });
  const { map: gmap, fresh } = await getGenresMap(db, all.map((a) => a.albumId));
  // Los discos sin géneros ordenados se ordenan en segundo plano (de a pocos por visita).
  const missing = all.filter((a) => !fresh.has(a.albumId)).slice(0, 12);
  if (missing.length) after(() => Promise.all(missing.map((a) => genresInBackground(db, user.id, ctx.groupId, a.albumId).catch(() => {}))).then(() => {}));
  const items: ArItem[] = all.map((a) => {
    const g = gmap.get(a.albumId) ?? fallbackGenres(a.genres);
    const s = scores.get(a.cycleId) ?? {};
    const v = Object.values(s);
    return {
      id: a.cycleId, n: a.ordinal, title: a.title, artist: a.artist, cover: a.coverUrl, genres: a.genres, gmain: g.main, gsub: g.sub, gdeep: ("deep" in g && Array.isArray(g.deep) ? g.deep : []) as { name: string; parent: string }[],
      avg: v.length ? Math.round((v.reduce((x, y) => x + y, 0) / v.length) * 100) / 100 : null,
      scores: s, picker: a.pickerId,
      month: new Date(a.revealedAt.getTime() - 5 * 3600_000).toISOString().slice(0, 7),
    };
  });
  const withAvg = items.filter((i) => i.avg != null);
  const clubAvg = withAvg.length ? withAvg.reduce((x, i) => x + i.avg!, 0) / withAvg.length : null;
  return (
    <main className="rx-main">
      <div className="topbar"><span className="eyebrow">El club en discos</span><MeButton userId={user.id} color={user.avatarColor} /></div>
      <h1 className="ttlA disp">Archivo</h1>
      <Archive slug={slug} items={items} members={mem} perJornada={Math.max(1, members.length)} clubAvg={clubAvg} />
    </main>
  );
}
