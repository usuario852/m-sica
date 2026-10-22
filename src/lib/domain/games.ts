import { visibleCycleSql } from "./visibility";
import type { Db } from "../db";
import { requireMember } from "./groups";

/**
 * Juegos de la tribu, calculados solo con álbumes ya revelados (sin IA y sin inventar nada):
 * premios del mes, duelo de gustos y "¿quién escribió esto?" con frases reales de las reseñas.
 */
export interface Row { cycleId: string; title: string; artist: string; cover: string | null; revealedAt: Date; userId: string; name: string; color: string; rating: number; body: string; quote: string | null }

export async function revealedRows(db: Db, userId: string, groupId: string): Promise<Row[]> {
  await requireMember(db, userId, groupId);
  const r = await db.query<any>(
    `SELECT c.id AS cycle_id, a.title, a.artist, a.cover_url, c.revealed_at, u.id AS user_id, u.display_name, u.avatar_color, r.rating, r.body, r.quote
       FROM cycles c JOIN albums a ON a.id=c.album_id JOIN reviews r ON r.cycle_id=c.id AND r.submitted_at IS NOT NULL AND r.late=false JOIN users u ON u.id=r.user_id
      WHERE c.group_id=$1 AND ${visibleCycleSql("c", "$2")} ORDER BY c.revealed_at DESC`,
    [groupId, userId],
  );
  return r.map((x: any) => ({ cycleId: x.cycle_id, title: x.title, artist: x.artist, cover: x.cover_url ?? null, revealedAt: new Date(x.revealed_at), userId: x.user_id, name: x.display_name, color: x.avatar_color, rating: Number(x.rating), body: x.body, quote: x.quote }));
}

const limaMonth = (d: Date) => (isNaN(d.getTime()) ? "" : new Date(d.getTime() - 5 * 3600_000).toISOString().slice(0, 7));
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export interface Award { title: string; who: string; color: string; detail: string }

/** Premios del mes más reciente con al menos un álbum revelado. */
export function monthAwards(rows: Row[]): { month: string; awards: Award[] } | null {
  const valid = rows.filter((r) => !isNaN(r.revealedAt.getTime()));
  if (valid.length === 0) return null;
  const month = limaMonth(valid[0].revealedAt);
  if (!month) return null;
  const inMonth = valid.filter((r) => limaMonth(r.revealedAt) === month);
  const byUser = new Map<string, Row[]>();
  for (const r of inMonth) (byUser.get(r.userId) ?? byUser.set(r.userId, []).get(r.userId)!).push(r);
  const albumMean = new Map<string, number>();
  for (const c of new Set(inMonth.map((r) => r.cycleId))) albumMean.set(c, mean(inMonth.filter((r) => r.cycleId === c).map((r) => r.rating)));
  const people = [...byUser.values()].map((list) => ({
    name: list[0].name, color: list[0].color, n: list.length,
    avg: mean(list.map((r) => r.rating)),
    dist: mean(list.map((r) => Math.abs(r.rating - (albumMean.get(r.cycleId) ?? r.rating)))),
  }));
  if (people.length < 2) return { month, awards: [] };
  const f = (x: number) => (Math.round(x * 10) / 10).toFixed(1);
  const hard = [...people].sort((a, b) => a.avg - b.avg)[0];
  const fan = [...people].sort((a, b) => b.avg - a.avg)[0];
  const rebel = [...people].sort((a, b) => b.dist - a.dist)[0];
  const awards: Award[] = [
    { title: "El más duro", who: hard.name, color: hard.color, detail: `Puso ${f(hard.avg)} de media este mes.` },
    { title: "El más fan", who: fan.name, color: fan.color, detail: `Puso ${f(fan.avg)} de media este mes.` },
    { title: "El que fue contra la corriente", who: rebel.name, color: rebel.color, detail: `Se alejó ${f(rebel.dist)} puntos de la media del grupo por disco.` },
  ];
  // la reseña más larga del mes como "la que más tenía que decir"
  const longest = [...inMonth].sort((a, b) => b.body.length - a.body.length)[0];
  if (longest) awards.push({ title: "El que más tenía que decir", who: longest.name, color: longest.color, detail: `Su reseña de ${longest.title} fue la más larga del mes.` });

  // Álbum con mayor consenso y álbum más polarizante
  const cyclesInMonth = [...new Set(inMonth.map((r) => r.cycleId))];
  const albumDispersions = cyclesInMonth.map((cId) => {
    const subset = inMonth.filter((r) => r.cycleId === cId);
    if (subset.length < 2) return null;
    const ratings = subset.map((r) => r.rating);
    const m = mean(ratings);
    const variance = mean(ratings.map((x) => Math.pow(x - m, 2)));
    const stdDev = Math.sqrt(variance);
    return {
      title: subset[0].title,
      color: subset[0].color,
      mean: m,
      stdDev,
      min: Math.min(...ratings),
      max: Math.max(...ratings),
    };
  }).filter((x): x is NonNullable<typeof x> => x !== null);

  if (albumDispersions.length > 0) {
    const polarizing = [...albumDispersions].sort((a, b) => b.stdDev - a.stdDev)[0];
    if (polarizing && polarizing.stdDev >= 0.8) {
      awards.push({
        title: "El disco más polarizante",
        who: polarizing.title,
        color: "#f43f5e",
        detail: `Desató debate con notas entre ${f(polarizing.min)} y ${f(polarizing.max)} (desviación de ±${f(polarizing.stdDev)}).`,
      });
    }

    const consensus = [...albumDispersions].sort((a, b) => a.stdDev - b.stdDev)[0];
    if (consensus && consensus.stdDev <= 1.0) {
      awards.push({
        title: "Mayor consenso de la tribu",
        who: consensus.title,
        color: "#10b981",
        detail: `Casi todos coincidieron: media de ${f(consensus.mean)} con apenas ±${f(consensus.stdDev)} de variación.`,
      });
    }
  }

  return { month, awards };
}

export interface Duel { a: string; b: string; shared: number; avgGap: number | null; closest: { title: string; ra: number; rb: number } | null; clash: { title: string; ra: number; rb: number; qa: string; qb: string } | null }

const firstSentence = (r: Row) => (r.quote ?? r.body.split(/(?<=[.!?])\s+/)[0] ?? "").trim().slice(0, 200);

export function duel(rows: Row[], aId: string, bId: string): Duel | null {
  const A = rows.filter((r) => r.userId === aId), B = rows.filter((r) => r.userId === bId);
  if (!A.length || !B.length) return null;
  const pairs = A.map((ra) => ({ ra, rb: B.find((x) => x.cycleId === ra.cycleId) })).filter((p): p is { ra: Row; rb: Row } => !!p.rb);
  const gap = (p: { ra: Row; rb: Row }) => Math.abs(p.ra.rating - p.rb.rating);
  const sorted = [...pairs].sort((x, y) => gap(y) - gap(x));
  const clash = sorted[0], close = sorted[sorted.length - 1];
  return {
    a: A[0].name, b: B[0].name, shared: pairs.length,
    avgGap: pairs.length ? Math.round(mean(pairs.map(gap)) * 10) / 10 : null,
    closest: close && pairs.length > 1 ? { title: close.ra.title, ra: close.ra.rating, rb: close.rb.rating } : null,
    clash: clash ? { title: clash.ra.title, ra: clash.ra.rating, rb: clash.rb.rating, qa: firstSentence(clash.ra), qb: firstSentence(clash.rb) } : null,
  };
}

export interface WhoQ { text: string; album: string; answer: string; options: string[] }

/** Frases reales de reseñas reveladas, sin el nombre; las opciones son los integrantes que reseñaron. */
export function whoWrote(rows: Row[], n = 6, seed = Date.now()): WhoQ[] {
  const names = [...new Set(rows.map((r) => r.name))];
  if (names.length < 2) return [];
  let x = Math.abs(seed) % 2147483647;
  if (x === 0) x = 1;
  const rnd = () => (x = (x * 48271) % 2147483647) / 2147483647;
  const pool = rows.map((r) => ({ r, s: firstSentence(r) })).filter((p) => p.s.length >= 20 && p.r.body.includes(p.s) && !names.some((name) => p.s.toLocaleLowerCase().includes(name.toLocaleLowerCase())));
  const out: WhoQ[] = [];
  const used = new Set<number>();
  const max = Math.min(n, pool.length);
  while (out.length < max && used.size < pool.length) {
    const i = Math.floor(rnd() * pool.length);
    if (used.has(i)) continue;
    used.add(i);
    const options = [...names];
    for (let j = options.length - 1; j > 0; j--) {
      const k = Math.floor(rnd() * (j + 1));
      [options[j], options[k]] = [options[k], options[j]];
    }
    out.push({ text: pool[i].s, album: pool[i].r.title, answer: pool[i].r.name, options });
  }
  return out;
}

/** Para "Adivina la nota": cada nota revelada es una pregunta. */
export function guessQs(rows: Row[]) {
  return rows.map((r) => ({ title: r.title, artist: r.artist, cover: r.cover, name: r.name, color: r.color, rating: r.rating }));
}
/** Para "¿Más alto o más bajo?": la media de cada disco revelado. */
export function hiloAlbums(rows: Row[]) {
  const by = new Map<string, Row[]>();
  for (const r of rows) (by.get(r.cycleId) ?? by.set(r.cycleId, []).get(r.cycleId)!).push(r);
  return [...by.values()].map((l) => ({ title: l[0].title, artist: l[0].artist, cover: l[0].cover, mean: Math.round((l.reduce((a, r) => a + r.rating, 0) / l.length) * 10) / 10 }));
}

/** Coincidencias entre dos personas, calculadas exclusivamente sobre ciclos revelados. */
export interface PairAffinity { aId: string; bId: string; a: string; b: string; shared: number; meanGap: number; agreement: number }
export function pairAffinities(rows: Row[], minimumShared = 2): PairAffinity[] {
  const people = new Map<string, { name: string; byCycle: Map<string, number> }>();
  for (const r of rows) {
    if (!Number.isFinite(r.rating) || r.rating < 1 || r.rating > 10) continue;
    if (!people.has(r.userId)) people.set(r.userId, { name: r.name, byCycle: new Map() });
    people.get(r.userId)!.byCycle.set(r.cycleId, r.rating);
  }
  const ids = [...people.keys()];
  const out: PairAffinity[] = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = people.get(ids[i])!, b = people.get(ids[j])!;
    const gaps = [...a.byCycle].filter(([id]) => b.byCycle.has(id)).map(([id, v]) => Math.abs(v - b.byCycle.get(id)!));
    if (gaps.length < minimumShared) continue;
    const meanGap = Math.round(mean(gaps) * 100) / 100;
    out.push({ aId: ids[i], bId: ids[j], a: a.name, b: b.name, shared: gaps.length, meanGap, agreement: Math.round(100 * (1 - meanGap / 9)) });
  }
  return out.sort((a, b) => a.meanGap - b.meanGap || b.shared - a.shared);
}
