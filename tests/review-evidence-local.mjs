import assert from 'node:assert/strict';
import { originalEvidence, ratingOptions, chooseRating } from '../src/lib/import/reviewEvidence.ts';
const msgs = [
  {id:10,at:'2026-10-01T18:00',date:'2026-10-01',who:'Ana',text:'Me gustaron los arreglos y las voces.'},
  {id:11,at:'2026-10-01T18:01',date:'2026-10-01',who:'Ana',text:'Le pongo 7.5'},
  {id:12,at:'2026-10-01T18:02',date:'2026-10-01',who:'Ana',text:'Mi nota es 8'},
  {id:13,at:'2026-10-01T18:03',date:'2026-10-01',who:'Luis',text:'9/10'},
  {id:20,at:'2026-10-01T20:00',date:'2026-10-01',who:'Ana',text:'Le pongo 5'},
];
const originals=originalEvidence(msgs,[10,11,13],'Ana');
assert.deepEqual(originals.map(m=>m.id),[10,11]);
const choices=ratingOptions(msgs,[10,11],'Ana');
assert.deepEqual(choices.map(x=>x.rating),[7.5,8]);
assert.equal(chooseRating(choices,12)?.rating,8);
assert.equal(chooseRating(choices,13),null);
assert.equal(chooseRating(choices,20),null);
console.log('5/5 evidence and ambiguity assertions passed');
