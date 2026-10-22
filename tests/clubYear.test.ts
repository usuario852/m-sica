import { describe, it, expect } from 'vitest';
import { clubYear } from '../src/lib/domain/clubYear';
import type { Row } from '../src/lib/domain/games';
const make = (cycleId: string, userId: string, rating: number, year=2026): Row => ({ cycleId, userId, rating, name:userId, color:'#000000', title:cycleId, artist:'Artist', cover:null, revealedAt:new Date(`${year}-06-01T12:00:00Z`), body:'', quote:null });
describe('clubYear', () => {
 it('computes rankings and excludes other years', () => { const x=clubYear([make('a','1',10),make('a','2',4),make('b','1',8),make('b','2',8),make('c','1',10,2025)],2026); expect(x.albums).toBe(2); expect(x.reviews).toBe(4); expect(x.top[0].cycleId).toBe('b'); expect(x.divisive[0].cycleId).toBe('a'); });
 it('handles empty year', () => { expect(clubYear([],2026).top).toEqual([]); });
});
