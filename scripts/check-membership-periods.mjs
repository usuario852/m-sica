import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = p => readFileSync(p,'utf8');
const migration=read('src/lib/migrations.ts');
const groups=read('src/lib/domain/groups.ts');
const reveal=read('src/lib/domain/reveal.ts');
const archive=read('src/lib/domain/archive.ts');
const formerList=read('src/app/history/[slug]/page.tsx');
const formerDetail=read('src/app/history/[slug]/[cycleId]/page.tsx');
const activeDetail=read('src/app/g/[slug]/archive/[cycleId]/page.tsx');
const wrapped=read('src/app/g/[slug]/reveal/[cycleId]/page.tsx');
assert.match(migration,/011_membership_periods/);
assert.match(migration,/membership_periods_one_open_idx/);
assert.match(groups,/INSERT INTO membership_periods\(group_id,user_id,joined_at\)/);
assert.match(groups,/UPDATE membership_periods SET left_at=now\(\)/);
for(const source of [reveal,archive,formerList,formerDetail]) {
  assert.match(source,/membership_periods/);
  assert.match(source,/revealed_at/);
}
for(const source of [activeDetail,wrapped]) assert.match(source,/canReadRevealedCycle/);
console.log('PASS membership period SQL wiring: 12 assertions');
