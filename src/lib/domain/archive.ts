import { revealPendingSql, settledCycleSql, visibleCycleSql } from "./visibility";
import type { Db } from "../db";
import { requireMember } from "./groups";
import { csvCell } from "../csv";

export interface ArchiveItem {
  cycleId: string;
  albumId: string;
  ordinal: number;
  title: string;
  artist: string;
  coverUrl: string | null;
  palette: string[] | null;
  genres: string[];
  year: number | null;
  mean: number | null;
  votes: number;
  dispersion: number;
  revealedAt: Date;
  pickerName: string;
  pickerId: string;
  pickerColor: string;
  /** true si la persona aún no terminó la revelación de este disco (su promedio se oculta). */
  pending: boolean;
}

export interface ArchiveFilters {
  genre?: string;
  artist?: string;
  year?: number;
  picker?: string;
  sort?: "recent" | "rating";
  /** Ciclo cuya revelación se está viendo: su promedio no se oculta (lo necesita la propia revelación). */
  unmask?: string;
}

/** Archivo del grupo: solo ciclos YA revelados (las notas de ciclos abiertos nunca entran en promedios). */
export async function listArchive(db: Db, userId: string, groupId: string, f: ArchiveFilters = {}): Promise<ArchiveItem[]> {
  await requireMember(db, userId, groupId);
  const rows = await db.query<any>(
    `SELECT c.id, c.ordinal, c.revealed_at, a.id AS album_id, a.title, a.artist, a.cover_url, a.palette, a.genres, a.release_date,
            u.display_name AS picker_name, u.id AS picker_id, u.avatar_color AS picker_color,
            (SELECT round(avg(r.rating)::numeric, 1)::float8 FROM reviews r WHERE r.cycle_id=c.id AND r.submitted_at IS NOT NULL AND r.late=false) AS mean,
            (SELECT count(*)::int FROM reviews r WHERE r.cycle_id=c.id AND r.submitted_at IS NOT NULL AND r.late=false) AS votes,
            (SELECT COALESCE(stddev_pop(r.rating)::float8, 0) FROM reviews r WHERE r.cycle_id=c.id AND r.submitted_at IS NOT NULL AND r.late=false) AS dispersion,
            ${revealPendingSql("c", "$2")} AS pending
       FROM cycles c JOIN albums a ON a.id=c.album_id JOIN users u ON u.id=c.picker_id
      WHERE c.group_id=$1 AND c.status='revealed'
        AND ${visibleCycleSql("c", "$2")}`,
    [groupId,userId],
  );
  let items: ArchiveItem[] = rows.map((r: any) => ({
    cycleId: r.id,
    albumId: r.album_id,
    ordinal: r.ordinal,
    title: r.title,
    artist: r.artist,
    coverUrl: r.cover_url,
    palette: r.palette ?? null,
    genres: r.genres ?? [],
    year: r.release_date ? parseInt(String(r.release_date).slice(0, 4), 10) || null : null,
    // Revelación a medio ver: el disco aparece, pero sin promedio hasta que la persona llegue a ese momento.
    pending: !!r.pending && r.id !== f.unmask,
    mean: r.pending && r.id !== f.unmask ? null : r.mean,
    votes: r.votes,
    dispersion: r.pending && r.id !== f.unmask ? 0 : r.dispersion ?? 0,
    revealedAt: new Date(r.revealed_at),
    pickerName: r.picker_name,
    pickerId: r.picker_id,
    pickerColor: r.picker_color,
  }));
  if (f.genre) items = items.filter((i) => i.genres.some((g) => g.toLowerCase() === f.genre!.toLowerCase()));
  if (f.artist) items = items.filter((i) => i.artist.toLowerCase().includes(f.artist!.toLowerCase()));
  if (f.year) items = items.filter((i) => i.year === f.year);
  if (f.picker) items = items.filter((i) => i.pickerId === f.picker);
  items.sort((a, b) => {
    if (f.sort === "rating") {
      const diff = (b.mean ?? 0) - (a.mean ?? 0);
      if (Math.abs(diff) > 0.0001) return diff;
      // Desempate 1: Menor dispersión primero (más consenso entre miembros)
      const dispDiff = (a.dispersion ?? 0) - (b.dispersion ?? 0);
      if (Math.abs(dispDiff) > 0.0001) return dispDiff;
      // Desempate 2: Más reciente
      return b.revealedAt.getTime() - a.revealedAt.getTime();
    }
    return b.revealedAt.getTime() - a.revealedAt.getTime();
  });
  return items;
}

export interface GroupStats {
  albums: number;
  reviews: number;
  meanOfMeans: number | null;
  perMember: { userId: string; name: string; color: string; given: number; mean: number | null; picked: number }[];
  compat: { a: string; b: string; score: number; shared: number }[];
  genres: { genre: string; count: number }[];
}

/**
 * Compatibilidad: ESTIMACIÓN HEURÍSTICA no calibrada = 100 * (1 - distancia media absoluta / 9),
 * solo con >= 3 álbumes revelados en común. No es una probabilidad.
 */
export async function groupStats(db: Db, userId: string, groupId: string): Promise<GroupStats> {
  await requireMember(db, userId, groupId);
  const base = await db.query<any>(
    `SELECT r.user_id, u.display_name, u.avatar_color, r.rating, c.id AS cycle_id, c.picker_id
       FROM reviews r JOIN cycles c ON c.id=r.cycle_id JOIN users u ON u.id=r.user_id
      WHERE c.group_id=$1 AND c.status='revealed' AND r.submitted_at IS NOT NULL AND r.late=false
        AND ${settledCycleSql("c", "$2")}`,
    [groupId,userId],
  );
  const members = await db.query<any>(
    `SELECT u.id, u.display_name, u.avatar_color FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.group_id=$1 AND m.status='active' ORDER BY m.position`,
    [groupId],
  );
  const picks = await db.query<any>(`SELECT picker_id, count(*)::int AS n FROM cycles c WHERE group_id=$1 AND status='revealed'
  AND ${settledCycleSql("c", "$2")} GROUP BY picker_id`, [groupId,userId]);
  const byUser = new Map<string, { cycle: string; rating: number }[]>();
  for (const r of base) {
    if (!byUser.has(r.user_id)) byUser.set(r.user_id, []);
    byUser.get(r.user_id)!.push({ cycle: r.cycle_id, rating: r.rating });
  }
  const perMember = members.map((m: any) => {
    const list = byUser.get(m.id) ?? [];
    return {
      userId: m.id,
      name: m.display_name,
      color: m.avatar_color,
      given: list.length,
      mean: list.length ? Math.round((list.reduce((a, x) => a + x.rating, 0) / list.length) * 10) / 10 : null,
      picked: picks.find((p: any) => p.picker_id === m.id)?.n ?? 0,
    };
  });
  const compat: GroupStats["compat"] = [];
  for (let i = 0; i < members.length; i++)
    for (let j = i + 1; j < members.length; j++) {
      const A = new Map((byUser.get(members[i].id) ?? []).map((x) => [x.cycle, x.rating]));
      const B = byUser.get(members[j].id) ?? [];
      const diffs = B.filter((x) => A.has(x.cycle)).map((x) => Math.abs(A.get(x.cycle)! - x.rating));
      if (diffs.length >= 3) {
        const d = diffs.reduce((a, x) => a + x, 0) / diffs.length;
        compat.push({ a: members[i].display_name, b: members[j].display_name, score: Math.round(100 * (1 - d / 9)), shared: diffs.length });
      }
    }
  const arch = await db.query<any>(`SELECT a.genres, (SELECT avg(rating) FROM reviews r WHERE r.cycle_id=c.id AND r.submitted_at IS NOT NULL AND r.late=false)::float8 AS mean FROM cycles c JOIN albums a ON a.id=c.album_id WHERE c.group_id=$1 AND c.status='revealed'
  AND ${settledCycleSql("c", "$2")}`, [groupId,userId]);
  const gm = new Map<string, number>();
  for (const a of arch) for (const g of a.genres ?? []) gm.set(g, (gm.get(g) ?? 0) + 1);
  const means = arch.map((a: any) => a.mean).filter((x: any) => x != null);
  return {
    albums: arch.length,
    reviews: base.length,
    meanOfMeans: means.length ? Math.round((means.reduce((a: number, x: number) => a + x, 0) / means.length) * 10) / 10 : null,
    perMember,
    compat,
    genres: [...gm.entries()].map(([genre, count]) => ({ genre, count })).sort((a, b) => b.count - a.count).slice(0, 10),
  };
}

/** Exportación completa del grupo (respaldo descargable por el propietario). No incluye contraseñas ni sesiones. */
export async function exportGroup(db: Db, groupId: string) {
  const q = (text: string) => db.query(text, [groupId]);
  return {
    format: "musica-export-v1",
    exportedAt: new Date().toISOString(),
    group: await q(`SELECT id, slug, name, tz, anchor_at, cycle_days, created_at FROM groups WHERE id=$1`),
    members: await q(`SELECT m.user_id, u.username, u.display_name, m.role, m.status, m.position FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.group_id=$1`),
    albums: await q(`SELECT * FROM albums WHERE group_id=$1`),
    cycles: await q(`SELECT * FROM cycles WHERE group_id=$1 ORDER BY ordinal`),
    reviews: await q(`SELECT r.* FROM reviews r JOIN cycles c ON c.id=r.cycle_id WHERE c.group_id=$1 AND c.status='revealed'`),
    reevaluations: await q(`SELECT e.* FROM reevaluations e JOIN cycles c ON c.id=e.cycle_id WHERE c.group_id=$1`),
    audit: await q(`SELECT action, actor_id, detail, at FROM audit_events WHERE group_id=$1 ORDER BY at`),
    note: "Las reseñas de ciclos aún no revelados NO se incluyen en el respaldo para no romper la reserva.",
  };
}

/** Exportación del archivo en formato CSV compatible con Microsoft Excel y Google Sheets. */
export async function exportGroupCsv(db: Db, groupId: string): Promise<string> {
  const rows = await db.query<any>(
    `SELECT c.ordinal, a.title, a.artist, left(a.release_date, 4) AS year,
            p.display_name AS picker, c.revealed_at,
            (SELECT round(avg(r.rating)::numeric, 1)::float8 FROM reviews r WHERE r.cycle_id=c.id AND r.submitted_at IS NOT NULL AND r.late=false) AS mean,
            (SELECT count(*)::int FROM reviews r WHERE r.cycle_id=c.id AND r.submitted_at IS NOT NULL AND r.late=false) AS votes,
            u.display_name AS reviewer, r.rating, r.fav_track, r.body, r.late
       FROM cycles c
       JOIN albums a ON a.id = c.album_id
       JOIN users p ON p.id = c.picker_id
       LEFT JOIN reviews r ON r.cycle_id = c.id AND r.submitted_at IS NOT NULL
       LEFT JOIN users u ON u.id = r.user_id
      WHERE c.group_id = $1 AND c.status = 'revealed'
      ORDER BY c.ordinal DESC, r.late ASC NULLS LAST, r.rating DESC NULLS LAST`,
    [groupId],
  );

  const headers = [
    "Ciclo",
    "Disco",
    "Artista",
    "Año",
    "Traído Por",
    "Fecha Revelado",
    "Promedio Álbum",
    "Votos Totales",
    "Miembro",
    "Tipo de reseña",
    "Nota",
    "Tema Favorito",
    "Reseña",
  ];

  const lines = [headers.join(",")];
  for (const r of rows) {
    const revealedDate = r.revealed_at ? new Date(r.revealed_at).toISOString().slice(0, 10) : "";
    lines.push([
      r.ordinal,
      csvCell(r.title),
      csvCell(r.artist),
      csvCell(r.year),
      csvCell(r.picker),
      revealedDate,
      r.mean != null ? Number(r.mean).toFixed(1) : "",
      r.votes ?? 0,
      csvCell(r.reviewer ?? ""),
      r.late == null ? csvCell("") : csvCell(r.late ? "Tardía (fuera del promedio original)" : "Original"),
      r.rating != null ? Number(r.rating).toFixed(1) : "",
      csvCell(r.fav_track ?? ""),
      csvCell(r.body ?? ""),
    ].join(","));
  }

  // Prepend UTF-8 BOM so Excel opens Spanish accents cleanly
  return "\uFEFF" + lines.join("\r\n");
}
