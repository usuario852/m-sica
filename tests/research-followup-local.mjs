import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync('src/lib/ai/research.ts','utf8');
let checks = 0;
for (const marker of [
  'if (coverage.needsMoreResearch)',
  'const followup = await reserve(',
  'SEGUNDA BUSQUEDA INDEPENDIENTE',
  'const secondSources = toolSources(secondJson.output)',
  'verifiedFindings(secondParsed?.hallazgos, secondSources)',
  'verifiedConnections(secondParsed?.conexiones, secondSources, a.artist)',
  'if (!followupSettled) await release(db, followup.id)',
  'coverage = researchCoverage(checked,',
  'store: false, max_output_tokens: 1500',
]) { assert.ok(src.includes(marker), `Missing second-pass guard: ${marker}`); checks++; }
assert.ok(src.indexOf('if (coverage.needsMoreResearch)') < src.indexOf('const result: AlbumResearch'), 'Followup must precede persistence'); checks++;
console.log(`research followup structure: ${checks} checks passed`);
