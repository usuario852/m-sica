import { visibleCycleSql } from "./visibility";
import type { Db } from "../db";

export interface Badge {
  id: string;
  emoji: string;
  title: string;
  desc: string;
}

export const CLUB_BADGES_CATALOG: Array<{ id: string; emoji: string; title: string; criteria: string }> = [
  { id: "sniper", emoji: "🎯", title: "Francotirador", criteria: "Es el más calibrado con el gusto colectivo (menor distancia a la media del grupo)." },
  { id: "hard", emoji: "🌶️", title: "Crítico Exigente", criteria: "No regala notas: tiene el promedio de calificación más estricto del club." },
  { id: "generous", emoji: "💖", title: "Corazón Dulce", criteria: "Pone amor a cada escucha: tiene el promedio de notas más generoso del club." },
  { id: "star_picker", emoji: "👑", title: "Selector Estrella", criteria: "Sus elecciones de álbumes son las mejor valoradas de la historia del grupo." },
  { id: "writer", emoji: "✍️", title: "La Pluma", criteria: "Escribe las reseñas más extensas, detalladas y profundas del club." },
  { id: "flash", emoji: "⚡", title: "El Relámpago", criteria: "Ha sido el primero en entregar su reseña en más semanas." },
  { id: "punctual", emoji: "🛡️", title: "Puntualidad Perfecta", criteria: "Tiene un récord impecable: entrega siempre a tiempo sin un solo retraso." },
];

export interface MemberStats {
  userId: string;
  name: string;
  color: string;
  role: string;
  reviewsCount: number;
  avgGiven: number | null;
  proposedCount: number;
  avgReceived: number | null;
  fastestCount: number;
  badges: Badge[];
}

export interface RawReviewRecord {
  cycleId: string;
  pickerId: string;
  userId: string;
  rating: number;
  body: string;
  submittedAt: string | Date;
  late?: boolean;
}

export function computeBadges(
  members: Array<{ id: string; name: string; color: string; role: string }>,
  records: RawReviewRecord[],
): Map<string, MemberStats> {
  const statsMap = new Map<string, MemberStats>();

  for (const m of members) {
    statsMap.set(m.id, {
      userId: m.id,
      name: m.name,
      color: m.color,
      role: m.role,
      reviewsCount: 0,
      avgGiven: null,
      proposedCount: 0,
      avgReceived: null,
      fastestCount: 0,
      badges: [],
    });
  }

  if (records.length === 0) {
    return statsMap;
  }

  // 1. Group reviews by cycle to compute cycle means and fastest submitters
  const cycleMap = new Map<string, { pickerId: string; reviews: RawReviewRecord[] }>();
  for (const r of records) {
    const entry = cycleMap.get(r.cycleId) ?? { pickerId: r.pickerId, reviews: [] };
    entry.reviews.push(r);
    cycleMap.set(r.cycleId, entry);
  }

  // Compute cycle means
  const cycleMeans = new Map<string, number>();
  const fastestTally = new Map<string, number>();

  for (const [cycleId, entry] of cycleMap.entries()) {
    const ratings = entry.reviews.map((r) => r.rating);
    const mean = ratings.reduce((a, b) => a + b, 0) / ratings.length;
    cycleMeans.set(cycleId, mean);

    // Sort by submittedAt to find first submitter
    const sorted = [...entry.reviews].sort((a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime());
    if (sorted[0]) {
      fastestTally.set(sorted[0].userId, (fastestTally.get(sorted[0].userId) ?? 0) + 1);
    }
  }

  // 2. Compute individual stats
  const userReviews = new Map<string, RawReviewRecord[]>();
  for (const r of records) {
    const list = userReviews.get(r.userId) ?? [];
    list.push(r);
    userReviews.set(r.userId, list);
  }

  // Proposed albums by picker
  const pickerCycles = new Map<string, number[]>();
  for (const [cycleId, entry] of cycleMap.entries()) {
    if (entry.pickerId) {
      const list = pickerCycles.get(entry.pickerId) ?? [];
      const mean = cycleMeans.get(cycleId);
      if (typeof mean === "number") list.push(mean);
      pickerCycles.set(entry.pickerId, list);
    }
  }

  // Distance to consensus per user
  const userDistances = new Map<string, number[]>();
  for (const r of records) {
    const mean = cycleMeans.get(r.cycleId);
    if (typeof mean === "number") {
      const dist = Math.abs(r.rating - mean);
      const list = userDistances.get(r.userId) ?? [];
      list.push(dist);
      userDistances.set(r.userId, list);
    }
  }

  // Fill in MemberStats
  for (const m of members) {
    const st = statsMap.get(m.id)!;
    const revs = userReviews.get(m.id) ?? [];
    st.reviewsCount = revs.length;
    if (revs.length > 0) {
      const sum = revs.reduce((a, b) => a + b.rating, 0);
      st.avgGiven = Math.round((sum / revs.length) * 10) / 10;
    }

    const proposed = pickerCycles.get(m.id) ?? [];
    st.proposedCount = proposed.length;
    if (proposed.length > 0) {
      const pSum = proposed.reduce((a, b) => a + b, 0);
      st.avgReceived = Math.round((pSum / proposed.length) * 10) / 10;
    }

    st.fastestCount = fastestTally.get(m.id) ?? 0;
  }

  // 3. Award Badges
  // Only members with at least 2 reviews qualify for rating badges
  const qualifiedMembers = members.filter((m) => (statsMap.get(m.id)?.reviewsCount ?? 0) >= 2);

  if (qualifiedMembers.length >= 2) {
    // 🎯 Francotirador (Lowest avg distance to cycle mean)
    let bestDistUser: string | null = null;
    let minAvgDist = Infinity;

    for (const m of qualifiedMembers) {
      const dists = userDistances.get(m.id) ?? [];
      if (dists.length >= 2) {
        const avgDist = dists.reduce((a, b) => a + b, 0) / dists.length;
        if (avgDist < minAvgDist) {
          minAvgDist = avgDist;
          bestDistUser = m.id;
        }
      }
    }

    if (bestDistUser && minAvgDist < 2.0) {
      statsMap.get(bestDistUser)?.badges.push({
        id: "sniper",
        emoji: "🎯",
        title: "Francotirador",
        desc: `Es el más calibrado con el gusto colectivo (distancia media de apenas ${minAvgDist.toFixed(1)} pts).`,
      });
    }

    // 🌶️ Crítico Exigente (Lowest avg score given)
    const sortedByAvgAsc = [...qualifiedMembers].sort(
      (a, b) => (statsMap.get(a.id)?.avgGiven ?? 0) - (statsMap.get(b.id)?.avgGiven ?? 0),
    );
    const hardest = sortedByAvgAsc[0];
    const easiest = sortedByAvgAsc[sortedByAvgAsc.length - 1];

    if (hardest && (statsMap.get(hardest.id)?.avgGiven ?? 10) < (statsMap.get(easiest.id)?.avgGiven ?? 0) - 0.5) {
      statsMap.get(hardest.id)?.badges.push({
        id: "hard",
        emoji: "🌶️",
        title: "Crítico Exigente",
        desc: `No regala notas: tiene el promedio más estricto del club (${statsMap.get(hardest.id)?.avgGiven}).`,
      });
    }

    // 💖 Corazón Dulce (Highest avg score given)
    if (easiest && hardest && easiest.id !== hardest.id) {
      statsMap.get(easiest.id)?.badges.push({
        id: "generous",
        emoji: "💖",
        title: "Corazón Dulce",
        desc: `Pone amor a cada escucha: tiene el promedio más generoso del club (${statsMap.get(easiest.id)?.avgGiven}).`,
      });
    }

    // ✍️ La Pluma del Club (Longest average review body)
    let maxAvgChars = 0;
    let longestWriterId: string | null = null;
    for (const m of qualifiedMembers) {
      const revs = userReviews.get(m.id) ?? [];
      if (revs.length >= 2) {
        const totalChars = revs.reduce((a, b) => a + (b.body ? b.body.trim().length : 0), 0);
        const avgChars = totalChars / revs.length;
        if (avgChars > maxAvgChars) {
          maxAvgChars = avgChars;
          longestWriterId = m.id;
        }
      }
    }
    if (longestWriterId && maxAvgChars >= 70) {
      statsMap.get(longestWriterId)?.badges.push({
        id: "writer",
        emoji: "✍️",
        title: "La Pluma",
        desc: `Escribe las reseñas más detalladas y profundas del grupo.`,
      });
    }
  }

  // 👑 Selector Estrella (Highest average received as picker, min 1 album)
  const pickers = members.filter((m) => (statsMap.get(m.id)?.proposedCount ?? 0) >= 1 && (statsMap.get(m.id)?.avgReceived ?? 0) > 0);
  if (pickers.length >= 1) {
    const bestPicker = [...pickers].sort(
      (a, b) => (statsMap.get(b.id)?.avgReceived ?? 0) - (statsMap.get(a.id)?.avgReceived ?? 0),
    )[0];
    if (bestPicker && (statsMap.get(bestPicker.id)?.avgReceived ?? 0) >= 7.0) {
      statsMap.get(bestPicker.id)?.badges.push({
        id: "star_picker",
        emoji: "👑",
        title: "Selector Estrella",
        desc: `Sus elecciones son las mejor valoradas del club (promedio de ${statsMap.get(bestPicker.id)?.avgReceived}).`,
      });
    }
  }

  // ⚡ El Relámpago (Fastest submitter in at least 2 cycles)
  let maxFast = 0;
  let fastestUser: string | null = null;
  for (const [userId, count] of fastestTally.entries()) {
    if (count > maxFast) {
      maxFast = count;
      fastestUser = userId;
    }
  }
  if (fastestUser && maxFast >= 2 && statsMap.has(fastestUser)) {
    statsMap.get(fastestUser)?.badges.push({
      id: "flash",
      emoji: "⚡",
      title: "El Relámpago",
      desc: `Ha sido el primero en entregar su reseña en ${maxFast} semanas.`,
    });
  }

  // 🛡️ Puntualidad Perfecta (0 late submissions with at least 3 reviews)
  for (const m of members) {
    const revs = userReviews.get(m.id) ?? [];
    if (revs.length >= 3 && revs.every((r) => !r.late)) {
      statsMap.get(m.id)?.badges.push({
        id: "punctual",
        emoji: "🛡️",
        title: "Puntualidad Perfecta",
        desc: `Tiene un récord impecable: ${revs.length} reseñas entregadas siempre a tiempo sin un solo retraso.`,
      });
    }
  }

  return statsMap;
}

export async function getGroupMemberStatsAndBadges(db: Db, groupId: string, viewerId?: string): Promise<Map<string, MemberStats>> {
  const members = await db.query<{ id: string; name: string; color: string; role: string }>(
    `SELECT u.id, u.display_name AS name, u.avatar_color AS color, m.role
       FROM memberships m
       JOIN users u ON u.id = m.user_id
      WHERE m.group_id = $1 AND m.status = 'active'
      ORDER BY m.position ASC`,
    [groupId],
  );

  const rawReviews = await db.query<{
    cycle_id: string;
    picker_id: string;
    user_id: string;
    rating: string | number;
    body: string;
    submitted_at: string | Date;
    late: boolean | null;
  }>(
    `SELECT r.cycle_id, c.picker_id, r.user_id, r.rating, r.body, r.submitted_at, r.late
       FROM reviews r
       JOIN cycles c ON c.id = r.cycle_id
      WHERE c.group_id = $1 AND ${viewerId ? visibleCycleSql("c", "$2") : "c.status = 'revealed'"} AND r.submitted_at IS NOT NULL`,
    viewerId ? [groupId, viewerId] : [groupId],
  );

  const records: RawReviewRecord[] = rawReviews.map((r) => ({
    cycleId: r.cycle_id,
    pickerId: r.picker_id,
    userId: r.user_id,
    rating: Number(r.rating),
    body: r.body ?? "",
    submittedAt: r.submitted_at,
    late: Boolean(r.late),
  }));

  return computeBadges(members, records);
}
