import assert from 'node:assert/strict';
import { assessScoreIntent } from '../src/lib/import/scoreIntent.ts';
const m=(id,text,who='Ana')=>({id,text,who,date:'2026-10-01',at:`2026-10-01T18:${String(id).padStart(2,'0')}`});
const cases=[
  [[m(1,'Le doy 8')],1,'explicit'],
  [[m(1,'Este disco es un 10/10'),m(2,'Mentira, qué cosa más horrible')],1,'negated'],
  [[m(1,'Si fuera un disco bueno le daría 9')],1,'hypothetical'],
  [[m(1,'Le doy 10, jajaja')],1,'explicit'],
  [[m(1,'Le doy 8'),m(2,'Era broma')],1,'negated'],
  [[m(1,'Le doy 8'),m(2,'Mentira', 'Luis')],1,'explicit'],
  [[m(1,'Le doy 8')],9,'uncertain'],
];
for(const [msgs,id,expected] of cases) assert.equal(assessScoreIntent(msgs,id,'Ana').intent,expected);
console.log(`${cases.length}/${cases.length} score-intent tests passed`);
