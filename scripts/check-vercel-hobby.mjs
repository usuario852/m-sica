// Vercel Hobby solo admite crons diarios; una expresión más frecuente hace FALLAR el despliegue
// (https://vercel.com/docs/cron-jobs/usage-and-pricing). Este check impide volver a introducirla.
import assert from "node:assert/strict";
import fs from "node:fs";
const cfg = JSON.parse(fs.readFileSync("vercel.json", "utf8"));
for (const c of cfg.crons ?? []) {
  const [min, hour, dom, mon, dow] = String(c.schedule).trim().split(/\s+/);
  assert.ok(/^\d+$/.test(min) && /^\d+$/.test(hour), `${c.path}: '${c.schedule}' corre más de una vez al día (Hobby lo rechaza).`);
  assert.ok([dom, mon, dow].every((f) => f === "*" || /^[\d,-]+$/.test(f)), `${c.path}: campo de calendario no soportado.`);
}
console.log(`PASS ${cfg.crons?.length ?? 0} crons compatibles con Vercel Hobby (diarios)`);
