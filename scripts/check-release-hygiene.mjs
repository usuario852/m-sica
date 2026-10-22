import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const files = fs.readdirSync(root, { withFileTypes: true });
const nestedProject = files.some((entry) => entry.isDirectory() && !["node_modules", ".next"].includes(entry.name) && fs.existsSync(path.join(root, entry.name, "package.json")) && entry.name !== ".github");
assert.equal(nestedProject, false, "La entrega no debe contener una segunda aplicación anidada.");
// node_modules y .next existen legítimamente tras `npm ci`/`next build` (CI y local).
// Lo que no debe ocurrir es que se versionen: se comprueba contra .gitignore.
const ignore = fs.existsSync(path.join(root, ".gitignore")) ? fs.readFileSync(path.join(root, ".gitignore"), "utf8") : "";
for (const generated of ["node_modules", ".next"]) {
  assert.match(ignore, new RegExp(`^/?${generated.replace(".", "\\.")}/?$`, "m"), `${generated} debe estar en .gitignore; no lo empaquetes.`);
}
const envFiles = files.filter((entry) => entry.isFile() && /^\.env(?:\..+)?$/.test(entry.name) && entry.name !== ".env.example");
assert.deepEqual(envFiles.map((entry) => entry.name), [], "No debe haber archivos de entorno reales en la entrega.");
for (const required of ["package.json", "package-lock.json", "src", "tests", ".github/workflows/ci.yml"]) {
  assert.ok(fs.existsSync(path.join(root, required)), `Falta elemento esencial: ${required}`);
}
console.log("5 comprobaciones de higiene de liberación pasadas.");
