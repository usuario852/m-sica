import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const files = fs.readdirSync(root, { withFileTypes: true });
const nestedProject = files.some((entry) => entry.isDirectory() && entry.name !== "node_modules" && fs.existsSync(path.join(root, entry.name, "package.json")) && entry.name !== ".github");
assert.equal(nestedProject, false, "La entrega no debe contener una segunda aplicación anidada.");
assert.equal(files.some((entry) => entry.name === "node_modules"), false, "No empaquetes node_modules; usa npm ci.");
const envFiles = files.filter((entry) => entry.isFile() && /^\.env(?:\..+)?$/.test(entry.name) && entry.name !== ".env.example");
assert.deepEqual(envFiles.map((entry) => entry.name), [], "No debe haber archivos de entorno reales en la entrega.");
for (const required of ["package.json", "package-lock.json", "src", "tests", ".github/workflows/ci.yml"]) {
  assert.ok(fs.existsSync(path.join(root, required)), `Falta elemento esencial: ${required}`);
}
console.log("5 comprobaciones de higiene de liberación pasadas.");
