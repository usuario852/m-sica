/** Ejecutable sin Vitest: node --experimental-strip-types tests/import-realistic-local.mjs
 * No incorpora texto real del chat al repositorio ni hace llamadas de red. */
import assert from 'node:assert/strict';
import {parseChat,musicOnly,albumLinks} from '../src/lib/import/whatsapp.ts';
import {findRating} from '../src/lib/import/ratings.ts';
const format = [
  '[5/09/26, 11:34:38\u202fa.\u202fm.] Persona A: https://music.youtube.com/playlist?list=OLAK5uy_ABCDEFGH',
  '[6/09/26, 8:01:00\u202fp.\u202fm.] Persona B: Me encantó la producción del disco',
  '[6/09/26, 8:02:00\u202fp.\u202fm.] Persona B: El cierre me pareció buenísimo, especialmente sus texturas',
  '[6/09/26, 8:03:00\u202fp.\u202fm.] Persona B: 8 y medio',
  '[6/09/26, 8:04:00\u202fp.\u202fm.] Persona C: le pondría 7.5',
  '[6/09/26, 8:05:00\u202fp.\u202fm.] Persona D: 7.3',
].join('\n');
const msg=parseChat(format);
assert.equal(msg.length,6);
assert.equal(msg[0].date,'2026-09-05');
assert.equal(albumLinks(msg).length,1);
assert.equal(findRating([msg[3]])?.rating,8.5);
assert.equal(findRating([msg[4]])?.rating,7.5);
assert.equal(findRating([msg[5]]),null);
assert(musicOnly(msg).some(x=>x.id===3));
console.log('OK parser iPhone, links, notas 8.5/7.5, rechazo de redondeo');
