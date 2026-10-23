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

// Espacio de funciones (10 GB por cuenta en Hobby): PGlite y los binarios musl/wasm no deben viajar en cada función.
const nextCfg = fs.readFileSync("next.config.ts", "utf8");
for (const pkg of ["@electric-sql/pglite", "sharp-libvips-linuxmusl", "sharp-wasm32"]) {
  assert.ok(nextCfg.includes(pkg), `next.config.ts debe excluir ${pkg} de outputFileTracingExcludes.`);
}
assert.ok(!/^import \{[^}]*PGlite[^}]*\} from "@electric-sql\/pglite"/m.test(fs.readFileSync("src/lib/db.ts", "utf8")), "db.ts debe importar PGlite de forma dinámica.");
console.log("PASS funciones livianas: PGlite y binarios musl/wasm fuera del despliegue");
