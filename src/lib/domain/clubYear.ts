import type { Row } from './games';

export interface YearAlbum { cycleId: string; title: string; artist: string; cover: string | null; mean: number; votes: number; spread: number }
export interface YearMember { userId: string; name: string; color: string; votes: number; mean: number; mostDifferent: number }
export interface ClubYear { year: number; albums: number; reviews: number; members: number; top: YearAlbum[]; divisive: YearAlbum[]; people: YearMember[] }
const average = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
/** Only revealed, original reviews are passed by revealedRows; never include drafts or late reviews. */
export function clubYear(rows: Row[], year: number): ClubYear {
  const filtered = rows.filter(r => Number.isFinite(r.rating) && r.rating >= 1 && r.rating <= 10 && !Number.isNaN(r.revealedAt.getTime()) && r.revealedAt.getUTCFullYear() === year);
  const byAlbum = new Map<string, Row[]>();
  const byMember = new Map<string, Row[]>();
  for (const r of filtered) {
    if (!byAlbum.has(r.cycleId)) byAlbum.set(r.cycleId, []);
    byAlbum.get(r.cycleId)!.push(r);
    if (!byMember.has(r.userId)) byMember.set(r.userId, []);
    byMember.get(r.userId)!.push(r);
  }
  const albums = [...byAlbum].map(([cycleId, list]) => {
    const ratings = list.map(r => r.rating);
    return { cycleId, title: list[0].title, artist: list[0].artist, cover: list[0].cover, mean: average(ratings), votes: ratings.length, spread: Math.max(...ratings) - Math.min(...ratings) };
  });
  const albumMeans = new Map(albums.map(a => [a.cycleId, a.mean]));
  const people = [...byMember].map(([userId, list]) => ({ userId, name: list[0].name, color: list[0].color, votes: list.length, mean: average(list.map(r => r.rating)), mostDifferent: Math.max(...list.map(r => Math.abs(r.rating - albumMeans.get(r.cycleId)!))) }));
  return { year, albums: albums.length, reviews: filtered.length, members: people.length,
    top: [...albums].sort((a,b) => b.mean-a.mean || b.votes-a.votes).slice(0,5),
    divisive: [...albums].filter(a => a.votes >= 2).sort((a,b) => b.spread-a.spread || b.votes-a.votes).slice(0,5),
    people: people.sort((a,b) => b.votes-a.votes) };
}
