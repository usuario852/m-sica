import assert from 'node:assert/strict';
import { csvCell } from '../src/lib/csv.ts';

const checks = [
  ['quotes ordinary text', csvCell('Beach House') === '"Beach House"'],
  ['escapes inner quotes', csvCell('She said "yes"') === '"She said ""yes"""'],
  ['preserves commas and newlines inside quoted fields', csvCell('one, two\nthree') === '"one, two\nthree"'],
  ['neutralizes equals formulas', csvCell('=HYPERLINK("https://evil.example")').startsWith('"\'=HYPERLINK')],
  ['neutralizes formulas after leading whitespace', csvCell('  =1+1').startsWith('"\'  =1+1"')],
  ['neutralizes plus/minus/at formulas', ['+1+1', '-1+1', '@SUM(A1:A2)'].every((v) => csvCell(v).startsWith('"\''))],
  ['empty values become empty quoted cells', csvCell(null) === '""' && csvCell(undefined) === '""'],
];
for (const [name, ok] of checks) { assert.ok(ok, name); console.log(`PASS ${name}`); }
console.log(`${checks.length}/${checks.length} CSV export assertions passed.`);
