/** Smoke tests nativos sin dependencias externas: node --experimental-strip-types tests/runtime-smoke.mjs */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {
  InvalidJsonBodyError,
  readJsonLimited,
  readRequestBytesLimited,
  RequestBodyTooLargeError,
} from '../src/lib/http/readJsonLimited.ts';
import { isValidPushEndpoint } from '../src/lib/pushEndpoint.ts';

const validJson = new Request('https://example.test/api', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ title: 'Álbum 🌙', rating: 8.5 }),
});
assert.deepEqual(await readJsonLimited(validJson, 1024), { title: 'Álbum 🌙', rating: 8.5 });

const oversize = new Request('https://example.test/api', {
  method: 'POST',
  body: JSON.stringify({ text: 'x'.repeat(512) }),
});
await assert.rejects(readJsonLimited(oversize, 64), RequestBodyTooLargeError);

const malformed = new Request('https://example.test/api', { method: 'POST', body: '{bad' });
await assert.rejects(readJsonLimited(malformed, 1024), InvalidJsonBodyError);

const multipartBytes = new TextEncoder().encode('--b\r\nform-data test\r\n--b--');
const multipart = new Request('https://example.test/upload', {
  method: 'POST',
  headers: { 'content-type': 'multipart/form-data; boundary=b' },
  body: multipartBytes,
});
assert.deepEqual(await readRequestBytesLimited(multipart, 1024), multipartBytes);

assert.equal(isValidPushEndpoint('https://fcm.googleapis.com/fcm/send/abc1234567890123456789'), true);
assert.equal(isValidPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/abc1234567890123456789'), true);
assert.equal(isValidPushEndpoint('https://web.push.apple.com/Qwerty12345678901234567890'), true);
assert.equal(isValidPushEndpoint('https://example.notify.windows.com/?token=abc12345678901234567890'), true);
assert.equal(isValidPushEndpoint('https://attacker.example/endpoint-12345678901234567890'), false);
assert.equal(isValidPushEndpoint('https://user:pass@fcm.googleapis.com/fcm/send/abc1234567890123456789'), false);
assert.equal(isValidPushEndpoint('http://fcm.googleapis.com/fcm/send/abc1234567890123456789'), false);

// Ejecuta la función real del service worker con un origen de prueba para cubrir navegación push.
const swSource = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
const safeFnMatch = swSource.match(/function safeNotificationPath\(value\) \{[\s\S]*?\n\}/);
assert.ok(safeFnMatch, 'service worker define safeNotificationPath');
const swContext = { URL, self: { location: { origin: 'https://musica.example' } } };
vm.createContext(swContext);
vm.runInContext(`${safeFnMatch[0]}\nthis.safeNotificationPath = safeNotificationPath;`, swContext);
const safePath = swContext.safeNotificationPath;
assert.equal(safePath('/g/club?tab=archive#album'), '/g/club?tab=archive#album');
assert.equal(safePath('https://musica.example/g/club'), '/g/club');
assert.equal(safePath('https://attacker.example/phishing'), '/');
assert.equal(safePath('//attacker.example/phishing'), '/');
assert.equal(safePath('javascript:alert(1)'), '/');
assert.equal(safePath('x'.repeat(2049)), '/');

console.log('PASS runtime smoke: límites HTTP, allowlist push y URL de notificación same-origin (17 assertions).');
