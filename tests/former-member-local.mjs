import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(p,'utf8');
const list=read('src/app/history/[slug]/page.tsx');
const detail=read('src/app/history/[slug]/[cycleId]/page.tsx');
const groups=read('src/lib/domain/groups.ts');
const migrations=read('src/lib/migrations.ts');
const onboarding=read('src/app/onboarding/page.tsx');
assert.match(migrations,/010_departure_archive/);
assert.match(migrations,/011_membership_periods/);
assert.match(groups,/status='left', left_at=now\(\)/);
assert.match(groups,/status='pending', left_at=NULL/);
assert.match(groups,/status='active', joined_at=now\(\), left_at=NULL/);
for (const page of [list,detail]) {
 assert.match(page,/m\.status='left'/);
 assert.match(page,/m\.left_at IS NOT NULL/);
 assert.match(page,/c\.status='revealed'/);
 assert.match(page,/membership_periods/);
 assert.match(page,/e\.revealed_at\s*>=\s*p\.joined_at/);
 assert.doesNotMatch(page,/requireGroup\(/);
}
assert.match(detail,/g\.slug=\$2 AND m\.user_id=\$3/);
assert.match(onboarding,/\/history\/\$\{g\.slug\}/);
console.log('PASS former-member archive invariants (12 assertions)');
