import { describe, expect, it } from 'vitest';
import { yearHighlights } from '../src/lib/domain/yearHighlights';
import type { ClubYear } from '../src/lib/domain/clubYear';
const base: ClubYear = {year:2026,albums:1,reviews:2,members:2,top:[{cycleId:'a',title:'Bloom',artist:'Beach House',cover:null,mean:8,votes:2,spread:2}],divisive:[],people:[{userId:'a',name:'A',color:'#123456',votes:1,mean:8,mostDifferent:1},{userId:'b',name:'B',color:'#654321',votes:1,mean:8,mostDifferent:1}]};
describe('annual highlights',()=>{it('includes every active member',()=>expect(yearHighlights(base).filter(x=>x.kind==='person')).toHaveLength(2));it('does not fabricate an album without data',()=>expect(yearHighlights({...base,albums:0})).toEqual([]));it('omits a divisive scene without a real spread',()=>expect(yearHighlights({...base,divisive:[{...base.top[0],spread:0}]}).filter(x=>x.kicker==='EL GRAN DESACUERDO')).toHaveLength(0));});
