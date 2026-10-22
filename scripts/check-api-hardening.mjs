import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const upload = read('src/app/api/music/cover-upload/route.ts');
const bytes = read('src/lib/http/readJsonLimited.ts');
const push = read('src/lib/push.ts');
const endpoint = read('src/lib/pushEndpoint.ts');
const polish = read('src/app/api/oido/polish/route.ts');
const quote = read('src/app/api/oido/quote/route.ts');
const autosave = read('src/app/api/review/autosave/route.ts');
const routes = read('src/app/api/push/route.ts');
const seen = read('src/app/api/reveal/seen/route.ts');
const albumRoute = read('src/app/api/music/album/route.ts');
const coversRoute = read('src/app/api/music/covers/route.ts');
const serviceWorker = read('public/sw.js');
const checks = [
  ['multipart upload is streamed through a size cap', /readRequestBytesLimited\(req, maxRequestBytes\)/.test(upload)],
  ['upload returns 413 for oversized body', /error instanceof RequestBodyTooLargeError/.test(upload)],
  ['upload cleans up Storage object if database commit fails', /if \(uploadedObjectPath\)[\s\S]*method: \"DELETE\"/.test(upload)],
  ['shared reader counts streamed bytes', /size > maxBytes/.test(bytes)],
  ['push endpoints validated before storage', /isValidPushEndpoint\(endpoint\)/.test(push)],
  ['stored legacy push endpoints revalidated before sending', /for \(const s of subs\)[\s\S]*?if \(!isValidPushEndpoint\(String\(s\.endpoint \?\? \"\"\)\)\)[\s\S]*?continue;[\s\S]*?webpush\.sendNotification/.test(push)],
  ['invalid push rows removed only for owning user', /DELETE FROM push_subs WHERE endpoint=\$1 AND user_id=\$2/.test(push)],
  ['push endpoint hosts are allow-listed', /ALLOWED_EXACT/.test(endpoint) && /APPLE_SUFFIX/.test(endpoint) && /WINDOWS_SUFFIX/.test(endpoint)],
  ['AI polish request bounded', /readJsonLimited<any>\(req, 32000\)/.test(polish) && /body\.text\.length > 8_000/.test(polish)],
  ['AI quote request bounded', /readJsonLimited<any>\(req, 24000\)/.test(quote) && /body\.text\.length > 8_000/.test(quote)],
  ['AI mutation endpoints enforce origin when present', /origin !== new URL\(req\.url\)\.origin/.test(polish) && /origin !== new URL\(req\.url\)\.origin/.test(quote)],
  ['autosave JSON bounded', /readJsonLimited<any>\(req, 32000\)/.test(autosave)],
  ['push subscription JSON bounded and origin checked', /readJsonLimited<any>\(req, 16000\)/.test(routes) && /origin !== new URL\(req\.url\)\.origin/.test(routes)],
  ['reveal-seen JSON bounded', /readJsonLimited<any>\(req, 8000\)/.test(seen)],
  ['album link length bounded before third-party lookup', /pasted\.length > 2_048/.test(albumRoute)],
  ['album identifier validated before provider call', /if \(id && !\/\^\\d\{1,15\}\$\/\.test\(id\)\)/.test(albumRoute)],
  ['cover candidate errors return controlled 502 and no-store', /catch \{[\s\S]*status: 502[\s\S]*private, no-store/.test(coversRoute)],
  ['notification click is restricted to same-origin paths', /function safeNotificationPath/.test(serviceWorker) && /target.origin !== self.location.origin/.test(serviceWorker) && /safeNotificationPath\(e.notification.data/.test(serviceWorker)],
];
for (const [name, pass] of checks) { assert.ok(pass, name); console.log(`PASS ${name}`); }
console.log(`${checks.length}/${checks.length} API-hardening checks passed.`);
