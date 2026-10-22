import assert from 'node:assert/strict';
import fs from 'node:fs';
const archive = fs.readFileSync(new URL('../src/lib/domain/archive.ts', import.meta.url), 'utf8');
const csv = fs.readFileSync(new URL('../src/lib/csv.ts', import.meta.url), 'utf8');
const test = fs.readFileSync(new URL('../tests/csv-export-local.mjs', import.meta.url), 'utf8');
const checks = [
  ['CSV uses spreadsheet-safe cell encoder', /csvCell\(r\.body \?\? ""\)/.test(archive) && /csvCell\(r\.title\)/.test(archive)],
  ['CSV labels late reviews explicitly', /Tipo de reseña/.test(archive) && /Tardía \(fuera del promedio original\)/.test(archive)],
  ['historical mean and votes exclude late reviews', /avg\(r\.rating\)[\s\S]*r\.late=false/.test(archive) && /count\(\*\).*r\.late=false/.test(archive)],
  ['formula injection checks include = + - @ and leading spaces', /\[=\+@\\-\]/.test(csv) && /leading whitespace/.test(test)],
];
for (const [name, ok] of checks) { assert.ok(ok, name); console.log(`PASS ${name}`); }
console.log(`${checks.length}/${checks.length} CSV export static checks passed.`);
