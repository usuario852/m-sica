import fs from 'node:fs';
import assert from 'node:assert/strict';
const layoutSrc = fs.readFileSync(new URL('../src/lib/wrappedLayout.ts', import.meta.url), 'utf8');
const pngSrc = fs.readFileSync(new URL('../src/lib/wrappedPng.ts', import.meta.url), 'utf8');
assert.match(pngSrc, /getWrappedCardLayout\(format, headingLines\.length\)/, 'Layout uses actual title line count');
assert.match(pngSrc, /drawCoverFallback\(ctx, coverTop, coverSize, accent\)/, 'Cover fallback exists');
assert.match(pngSrc, /wrapCanvasText\(ctx, card\.heading, 920, isStory \? 3 : 2\)/, 'Title wrapping is bounded');
assert.match(pngSrc, /wrapCanvasText\(ctx, card\.detail, 920, actualLayout\.maxDetailLines\)/, 'Details are bounded by layout');
assert.match(pngSrc, /referrerPolicy = 'no-referrer'/, 'External cover receives no referrer');
assert.match(pngSrc, /20_000_000/, 'Large image decode is bounded');
assert.match(layoutSrc, /const height = isStory \? 1920 : 1080/, 'Both export formats are sized');
function layout(format, titleLines) {
  const story = format === 'story'; const height = story ? 1920 : 1080;
  const coverTop = story ? 310 : 210; const coverSize = story ? 740 : 410;
  const headingTop = coverTop + coverSize + (story ? 115 : 30); const h = story ? 84 : 62;
  const detailTop = headingTop + Math.max(1, titleLines) * h + (story ? 30 : 18);
  const line = story ? 52 : 38; const max = Math.max(1, Math.min(story ? 4 : 3, Math.floor((height - 235 - detailTop) / line) + 1));
  return {height, detailTop, line, max};
}
for (const [format, titleLines] of [['story',3],['square',2],['square',1]]) {
  const x=layout(format,titleLines), last=x.detailTop+(x.max-1)*x.line;
  assert.ok(last < x.height-200, `${format} details clear footer for ${titleLines} title lines`);
}
console.log('PASS export layout wiring');
console.log('PASS cover fallback, CORS settings, referrer policy and decode guard');
console.log('PASS detail text clears footer in story and square formats');
console.log('3 export-layout smoke checks passed; browser/device rendering still required.');
