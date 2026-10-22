import fs from 'node:fs';
import assert from 'node:assert/strict';
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const reviews = read('src/lib/domain/reviews.ts');
const reveal = read('src/lib/domain/reveal.ts');
const revealTests = read('tests/reveal.test.ts');
const tests = [
  ['Ratings use half-points', () => assert.match(reviews, /Number\.isInteger\(n \* 2\)/)],
  ['Late autosave cannot overwrite submitted review', () => assert.match(reviews, /if \(autosave && wasSubmitted\)/)],
  ['Reassignment locks cycle', () => assert.match(reviews, /SELECT group_id, status FROM cycles WHERE id=\$1 FOR UPDATE/)],
  ['Reassignment checks source exists', () => assert.match(reviews, /La reseña de origen no existe/)],
  ['Orphan import validates rating', () => assert.match(reviews, /const rating = parseRating\(data\.rating\)/)],
  ['Orphan import validates body', () => assert.match(reviews, /data\.body\.length > 8000/)],
  ['Revealed payload excludes late reviews', () => assert.match(reveal, /r\.late=false ORDER BY r\.submitted_at/)],
  ['Reveal transaction locks cycle', () => assert.match(reveal, /SELECT \* FROM cycles WHERE id=\$1 FOR UPDATE/)],
  ['Reveal retry repairs a missing next cycle', () => assert.match(reveal, /await ensureOpenCycle\(db, result\.groupId, now\)/)],
  ['Regression test covers recovery after reveal commit', () => assert.match(revealTests, /repetir una revelación repara un siguiente ciclo que no llegó a crearse/)],
];
for (const [name, fn] of tests) { fn(); console.log('PASS', name); }
console.log(`${tests.length} static checks passed; integration tests still required.`);
