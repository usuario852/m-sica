import { visibleCycleSql } from "./visibility";
import type { Db } from "../db";
import { groupTop } from "./reveal";

/**
 * Lo que se cuenta después de las notas en la revelación (tipo Wrapped). Todo sale de las reseñas reales:
 * cálculos simples aquí, y lo que necesita leer (en qué coincidieron) lo arma Oído con citas verificadas.
 * Se usa solo tras la revelación (lo llama la página que ya verificó el acceso).
 */
export interface WPerson { name: string; color: string; rating: number; quote: string | null; body: string; top: string[]; userId: string }
export interface WrappedData {
  tema?: { title: string; inTops: number; of: number; positions: { name: string; color: string; pos: number }[]; nobody?: string };
  palabra?: { word: string; count: number; people: number; next: { word: string; count: number }[] };
  atino?: { names: string[]; colors: string[]; diff: number; mean: number; points: { name: string; color: string; rating: number }[] };
  trajo?: { picker: string; color: string; own: number; others: number; verdict: string };
  anterior?: { prevTitle: string; prevCover: string | null; prevMean: number; mean: number; month?: { rank: number; of: number; name: string } };
  choque?: { a: { name: string; color: string; rating: number; quote: string }; b: { name: string; color: string; rating: number; quote: string }; gap: number; pregunta?: string };
  coinciden?: { tema: string; citas: { name: string; color: string; frase: string }[] };
}

const fmt1 = (n: number) => Math.round(n * 10) / 10;
const STOP = new Set(("a al algo algun alguna algunas alguno algunos ante antes aqui asi aun aunque bajo bien cada casi como con contra cual cuales cuando de del desde donde dos el ella ellas ellos en entre era eran es esa esas ese eso esos esta estaba estan estas este esto estos fue fueron ha hace hacen hacia han hasta hay la las le les lo los mas me mi mis mucho muchos muy nada ni no nos o otra otras otro otros para pero poco por porque que quien se sea ser si sido sin sobre solo son su sus tal tambien tan tanto te tiene tienen todo todos tu tus un una uno unos ya yo " +
  "album disco discos tema temas cancion canciones escuchar escuche escuchado suena sonido bueno buena buenos buenas mejor peor algo cosa cosas vez veces creo siento parece parecio mismo misma cada todo toda todas primera primer ultimo final nota notas resena " +
  "the and that this with").split(/\s+/));
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
export const firstSentence = (s: string) => (s.split(/(?<=[.!?])\s+/)[0] ?? "").trim().slice(0, 180);

export function computeWrapped(ps: WPerson[], ctx: { title: string; artist: string; tracks: string[]; picker: { userId: string; name: string; color: string } | null; prev: { title: string; cover: string | null; mean: number } | null; month: { rank: number; of: number; name: string } | null }): WrappedData {
  const out: WrappedData = {};
  if (ps.length === 0) return out;
  const mean = ps.reduce((a, p) => a + p.rating, 0) / ps.length;

  // El tema de la semana: el que más puntos junta en los tops (el 1.º vale más) y aparece en al menos dos.
  const gt = groupTop(ps.filter((p) => p.top.length > 0), 1)[0];
  if (gt && gt.votes >= 2) {
    const nobodyList = ps.length >= 2 && ctx.tracks.length >= 6 ? ctx.tracks.filter((t) => !ps.some((p) => p.top.includes(t)) && norm(t) !== norm(ctx.title)) : [];
    out.tema = {
      title: gt.title, inTops: gt.votes, of: ps.filter((p) => p.top.length > 0).length,
      positions: ps.filter((p) => p.top.includes(gt.title)).map((p) => ({ name: p.name, color: p.color, pos: p.top.indexOf(gt.title) + 1 })),
      nobody: nobodyList.length ? nobodyList[Math.floor(nobodyList.length / 2)] : undefined,
    };
  }

  // La palabra que más se repitió (en al menos dos reseñas), sin palabras vacías ni el nombre del disco.
  const skip = new Set([...norm(ctx.title).split(/\W+/), ...norm(ctx.artist).split(/\W+/)]);
  const counts = new Map<string, { count: number; people: Set<string>; forms: Map<string, number> }>();
  for (const p of ps) {
    for (const raw of p.body.match(/[\p{L}]+/gu) ?? []) {
      const k = norm(raw);
      if (k.length < 4 || STOP.has(k) || skip.has(k)) continue;
      const e = counts.get(k) ?? { count: 0, people: new Set(), forms: new Map() };
      e.count++; e.people.add(p.userId); e.forms.set(raw.toLowerCase(), (e.forms.get(raw.toLowerCase()) ?? 0) + 1);
      counts.set(k, e);
    }
  }
  const ranked = [...counts.entries()].filter(([, e]) => e.people.size >= 2 && e.count >= 3).sort((a, b) => b[1].count - a[1].count || b[1].people.size - a[1].people.size);
  if (ranked[0]) {
    const form = (e: { forms: Map<string, number> }) => [...e.forms.entries()].sort((a, b) => b[1] - a[1])[0][0];
    out.palabra = { word: form(ranked[0][1]), count: ranked[0][1].count, people: ranked[0][1].people.size, next: ranked.slice(1, 3).map(([, e]) => ({ word: form(e), count: e.count })) };
  }

  // Quién le atinó al grupo: la nota más cercana a la media.
  if (ps.length >= 3) {
    const d = ps.map((p) => Math.abs(p.rating - mean));
    const best = Math.min(...d);
    const who = ps.filter((_, i) => Math.abs(d[i] - best) < 0.01);
    out.atino = { names: who.map((p) => p.name), colors: who.map((p) => p.color), diff: Math.round(best * 100) / 100, mean: fmt1(mean), points: ps.map((p) => ({ name: p.name, color: p.color, rating: p.rating })) };
  }

  // ¿Les gustó lo que trajo? La nota de quien lo eligió contra la media de los demás.
  const pk = ctx.picker && ps.find((p) => p.userId === ctx.picker!.userId);
  const others = ps.filter((p) => p.userId !== ctx.picker?.userId);
  if (pk && others.length >= 2) {
    const om = others.reduce((a, p) => a + p.rating, 0) / others.length;
    const diff = om - pk.rating;
    const verdict = diff >= 0.25 ? `Les gustó más que a ${pk.name}.` : diff > -0.75 ? `Les gustó casi tanto como a ${pk.name}.` : diff > -2 ? `Les gustó, pero no tanto como a ${pk.name}.` : `A ${pk.name} le gustó bastante más que al resto.`;
    out.trajo = { picker: pk.name, color: pk.color, own: pk.rating, others: fmt1(om), verdict };
  }

  // Contra la semana anterior.
  if (ctx.prev) out.anterior = { prevTitle: ctx.prev.title, prevCover: ctx.prev.cover, prevMean: fmt1(ctx.prev.mean), mean: fmt1(mean), month: ctx.month ?? undefined };

  // Dónde chocaron: la distancia más grande entre dos notas (si vale la pena contarla).
  let best: { i: number; j: number; gap: number } | null = null;
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) { const g = Math.abs(ps[i].rating - ps[j].rating); if (!best || g > best.gap) best = { i, j, gap: g }; }
  if (best && best.gap >= 1.5) {
    const hi = ps[best.i].rating >= ps[best.j].rating ? ps[best.i] : ps[best.j];
    const lo = hi === ps[best.i] ? ps[best.j] : ps[best.i];
    const q = (p: WPerson) => (p.quote?.trim() || firstSentence(p.body));
    if (q(hi) && q(lo)) out.choque = { a: { name: hi.name, color: hi.color, rating: hi.rating, quote: q(hi) }, b: { name: lo.name, color: lo.color, rating: lo.rating, quote: q(lo) }, gap: fmt1(best.gap) };
  }
  return out;
}

const limaMonth = (d: Date) => (isNaN(d.getTime()) ? "" : new Date(d.getTime() - 5 * 3600_000).toISOString().slice(0, 7));
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** Junta lo necesario de la base y calcula. El acceso ya lo verificó quien llama (getRevealPayload). */
export async function loadWrapped(db: Db, cycleId: string, viewerId?: string): Promise<WrappedData> {
  const c = (await db.query<any>(`SELECT c.id, c.group_id, c.picker_id, c.revealed_at, a.title, a.artist, a.tracklist FROM cycles c JOIN albums a ON a.id=c.album_id WHERE c.id=$1 AND c.status='revealed'`, [cycleId]))[0];
  if (!c) return {};
  const rows = await db.query<any>(`SELECT u.id, u.display_name, u.avatar_color, r.rating, r.quote, r.body, r.top FROM reviews r JOIN users u ON u.id=r.user_id WHERE r.cycle_id=$1 AND r.submitted_at IS NOT NULL AND r.late=false ORDER BY r.submitted_at`, [cycleId]);
  const ps: WPerson[] = rows.map((r: any) => ({ userId: r.id, name: r.display_name, color: r.avatar_color, rating: Number(r.rating), quote: r.quote ?? null, body: String(r.body ?? ""), top: Array.isArray(r.top) ? r.top : [] }));
  const pk = (await db.query<any>(`SELECT id, display_name, avatar_color FROM users WHERE id=$1`, [c.picker_id]))[0];
  const means = await db.query<any>(
    `SELECT c.id, c.revealed_at, a.title, a.cover_url, AVG(r.rating)::float AS mean FROM cycles c JOIN albums a ON a.id=c.album_id JOIN reviews r ON r.cycle_id=c.id AND r.submitted_at IS NOT NULL AND r.late=false
      WHERE c.group_id=$1 AND ${viewerId ? visibleCycleSql("c", "$2") : "c.status='revealed'"} GROUP BY c.id, c.revealed_at, a.title, a.cover_url ORDER BY c.revealed_at`,
    viewerId ? [c.group_id, viewerId] : [c.group_id],
  );
  const idx = means.findIndex((m: any) => m.id === cycleId);
  const prev = idx > 0 ? means[idx - 1] : null;
  const month = c.revealed_at ? limaMonth(new Date(c.revealed_at)) : "";
  const inMonth = month ? means.filter((m: any) => m.revealed_at && limaMonth(new Date(m.revealed_at)) === month).sort((a: any, b: any) => b.mean - a.mean) : [];
  const rank = inMonth.findIndex((m: any) => m.id === cycleId) + 1;
  const tracks: string[] = Array.isArray(c.tracklist) ? c.tracklist.map((t: any) => String(t?.title ?? "")).filter(Boolean) : [];
  return computeWrapped(ps, {
    title: c.title, artist: c.artist, tracks,
    picker: pk ? { userId: pk.id, name: pk.display_name, color: pk.avatar_color } : null,
    prev: prev ? { title: prev.title, cover: prev.cover_url, mean: Number(prev.mean) } : null,
    month: inMonth.length >= 2 && rank > 0 && month ? { rank, of: inMonth.length, name: MONTHS[Number(month.slice(5, 7)) - 1] ?? "" } : null,
  });
}
