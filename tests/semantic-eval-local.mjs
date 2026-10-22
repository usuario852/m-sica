import assert from 'node:assert/strict';
import { findRating } from '../src/lib/import/ratings.ts';
import { assessScoreIntent } from '../src/lib/import/scoreIntent.ts';
import { suggestExplicitCorrection } from '../src/lib/import/ratingContext.ts';

// Synthetic fixtures only. No real chat messages or external model calls.
const msg = (id, text, who = 'Ana', minute = id) => ({
  id, text, who, date: '2026-10-01', at: `2026-10-01T18:${String(minute).padStart(2,'0')}`
});
const rating = (message, value) => ({ messageId: message.id, rating: value, raw: String(value), at: message.at, text: message.text });
const albumLink = 'https://open.spotify.com/album/4aawyAB9vmqN3uQ7FjRGTy';
const fixtures = [
  { id:'explicit', category:'explicit', messages:[msg(1,'Le pongo 8.5')], target:1, expected:'explicit' },
  { id:'sarcasm-retracted', category:'sarcasm', messages:[msg(1,'Este disco es un 10/10'),msg(2,'Mentira, qué cosa más horrible')], target:1, expected:'negated' },
  { id:'hypothetical', category:'hypothetical', messages:[msg(1,'Si fuera bueno le daría 9')], target:1, expected:'hypothetical' },
  { id:'other-author', category:'attribution', messages:[msg(1,'Le pongo 8'),msg(2,'Mentira', 'Luis')], target:1, expected:'explicit' },
  { id:'different-album-negation', category:'album-boundary', messages:[msg(1,'Le pongo 8'),msg(2,albumLink,'Luis'),msg(3,'Mentira, este es un desastre')], target:1, expected:'explicit' },
  { id:'laughter-is-not-proof', category:'sarcasm', messages:[msg(1,'Le pongo 8 jajaja, me gustó muchísimo')], target:1, expected:'explicit' },
  { id:'obvious-sarcasm', category:'sarcasm', messages:[msg(1,'Le pongo 10, sarcasmo obviamente')], target:1, expected:'possible_sarcasm' },
  { id:'aspect-only', category:'partial-score', messages:[msg(1,'La producción es un 10')], target:1, expected:'uncertain' },
  { id:'aspect-versus-global', category:'partial-score', messages:[msg(1,'La producción es un 10, pero el disco un 6')], target:1, expected:'explicit', expectedRating:6 },
  { id:'aspect-only-10of10', category:'partial-score', messages:[msg(1,'La producción es un 10/10')], target:1, expected:'uncertain', expectedRating:null },
  { id:'quoted-score', category:'attribution', messages:[msg(1,'Luis dijo que le dio un 9/10')], target:1, expected:'uncertain' },
  { id:'global-score', category:'explicit', messages:[msg(1,'El disco es un 8.5, me encantó')], target:1, expected:'explicit' },
  { id:'missing-message', category:'evidence', messages:[msg(1,'Le pongo 8')], target:9, expected:'uncertain' },
  { id:'later-correction', category:'correction', messages:[msg(1,'Le pongo 7'),msg(2,'Pensándolo mejor, le pongo 8')], options:[[1,7],[2,8]], expectedCorrection:2 },
  { id:'album-boundary-correction', category:'album-boundary', messages:[msg(1,'Le pongo 7'),msg(2,albumLink,'Luis'),msg(3,'Mejor le pongo 8')], options:[[1,7],[3,8]], expectedCorrection:null },
  { id:'different-author-correction', category:'attribution', messages:[msg(1,'Le pongo 7'),msg(2,'Mejor le pongo 8','Luis')], options:[[1,7],[2,8]], expectedCorrection:null },
  { id:'no-correction-language', category:'correction', messages:[msg(1,'Le pongo 7'),msg(2,'Le pongo 8')], options:[[1,7],[2,8]], expectedCorrection:null },
];
const results = fixtures.map(f => {
  let actual;
  if ('expectedCorrection' in f) {
    const options = f.options.map(([id,value])=>rating(f.messages.find(m=>m.id===id),value));
    actual = suggestExplicitCorrection(f.messages,options,'Ana')?.messageId ?? null;
  } else actual = assessScoreIntent(f.messages,f.target,'Ana').intent;
  const expected = 'expectedCorrection' in f ? f.expectedCorrection : f.expected;
  const extracted = 'expectedRating' in f ? findRating(f.messages)?.rating ?? null : undefined;
  const passed = actual===expected && (!('expectedRating' in f) || extracted===f.expectedRating);
  return { id:f.id, category:f.category, passed, expected, actual, ...(extracted === undefined ? {} : {expectedRating:f.expectedRating, extracted}) };
});
const summary = { fixtures: results.length, passed: results.filter(r=>r.passed).length, failed: results.filter(r=>!r.passed).length,
  byCategory: Object.fromEntries([...new Set(results.map(r=>r.category))].map(c=>[c,{passed:results.filter(r=>r.category===c&&r.passed).length,total:results.filter(r=>r.category===c).length}])), results };
if (process.argv.includes('--json')) console.log(JSON.stringify(summary,null,2));
else {
  console.log(`Semantic synthetic evaluation: ${summary.passed}/${summary.fixtures} passed`);
  for (const r of results) console.log(`${r.passed?'PASS':'FAIL'} ${r.id}: expected=${JSON.stringify(r.expected)}, actual=${JSON.stringify(r.actual)}`);
}
if (summary.failed) process.exitCode=1;
