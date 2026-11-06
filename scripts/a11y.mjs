// Auditoría de accesibilidad automática (axe-core) sobre las pantallas principales, con perfil móvil emulado.
// Falla si hay infracciones de impacto «serious» o «critical» (WCAG 2.0/2.1 A y AA).
// El contraste de color (color-contrast) se informa pero no hace fallar: corregirlo cambia la paleta y la
// identidad visual, y eso requiere una decisión del propietario.
// Uso: BASE=http://127.0.0.1:3100 node scripts/a11y.mjs   (A11Y_REPORT_ONLY=1 solo informa)
import { chromium, devices } from "playwright-core";
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const BASE = process.env.BASE ?? "http://localhost:3100";
const opts = { args: ["--no-sandbox"] };
if (process.env.CHROME_PATH) opts.executablePath = process.env.CHROME_PATH;
const browser = await chromium.launch(opts);
let graves = 0;

for (const scheme of ["dark", "light"]) {
  const ctx = await browser.newContext({ ...devices["Pixel 7"], colorScheme: scheme });
  const page = await ctx.newPage();
  await page.goto(BASE + "/login");
  if (scheme === "dark") await audit(page, "/login");
  await page.fill("#username", "demo_ana");
  await page.fill("#password", "demo-demo-1234");
  await Promise.all([page.waitForURL(/\/g\//), page.click("button[type=submit]")]);
  const slug = page.url().split("/g/")[1].split("/")[0].split("?")[0];
  for (const r of ["", "/review", "/archive", "/members", "/ai", "/admin", "/pick"]) {
    await page.goto(`${BASE}/g/${slug}${r}`, { waitUntil: "networkidle" });
    await audit(page, `/g/…${r || "/"} (${scheme})`);
  }
  await ctx.close();
}

async function audit(page, nombre) {
  await page.addScriptTag({ content: AXE });
  const res = await page.evaluate(async () => await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }));
  for (const v of res.violations) {
    const grave = (v.impact === "serious" || v.impact === "critical") && v.id !== "color-contrast";
    if (grave) graves++;
    console.log(`${grave ? "FAIL" : v.id === "color-contrast" ? "DISEÑO" : "INFO"} ${nombre} · ${v.id} (${v.impact}) × ${v.nodes.length} — ${v.help}`);
    for (const n of v.nodes.slice(0, 3)) console.log(`       ${n.target.join(" ")}`);
  }
  if (!res.violations.length) console.log(`PASS ${nombre} · sin infracciones`);
}
await browser.close();
console.log(graves ? `\n${graves} infracción(es) grave(s)` : "\nAccesibilidad: sin infracciones graves");
process.exit(graves && process.env.A11Y_REPORT_ONLY !== "1" ? 1 : 0);
