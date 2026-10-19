// Hoja de contacto del prototipo: captura las pantallas principales a 390x844 y las une en una imagen.
import { chromium } from "playwright-core";
import sharp from "sharp";
import fs from "node:fs";
const BASE = process.env.BASE ?? "http://localhost:3100";
const ids = JSON.parse(fs.readFileSync("shots/ids.json", "utf8"));
const launchOpts = { args: ["--no-sandbox"] };
if (process.env.CHROME_PATH) {
  launchOpts.executablePath = process.env.CHROME_PATH;
} else if (process.platform === "linux" && fs.existsSync("/opt/pw-browsers/chromium-1194/chrome-linux/chrome")) {
  launchOpts.executablePath = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
}
const b = await chromium.launch(launchOpts);
async function session(user) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, colorScheme: "dark" });
  const p = await c.newPage();
  await p.goto(BASE + "/login"); await p.fill("#username", user); await p.fill("#password", "demo-demo-1234");
  await Promise.all([p.waitForURL(/\/g\//), p.click("button[type=submit]")]);
  return p;
}
const ana = await session("demo_ana");
const slug = ana.url().split("/g/")[1].split("/")[0].split("?")[0];
const shots = [];
const snap = async (p, name, label) => { await p.waitForTimeout(1400); const f = `shots/s-${name}.png`; await p.screenshot({ path: f }); shots.push({ f, label }); };
await ana.goto(`${BASE}/g/${slug}`); await snap(ana, "home", "Inicio");
await ana.goto(`${BASE}/g/${slug}/review`); await snap(ana, "review", "Mi reseña");
await ana.goto(`${BASE}/g/${slug}/archive`); await snap(ana, "archive", "Archivo");
const doneId = await ana.evaluate(async (u) => { const r = await fetch(u); const t = await r.text(); const m = t.match(/archive\/([0-9a-f-]{36})/); return m ? m[1] : null; }, `${BASE}/g/${slug}/archive`);
await ana.goto(`${BASE}/g/${slug}/reveal/${doneId}`); await snap(ana, "r0", "Revelación 1");
for (let i = 0; i < 2; i++) { await ana.keyboard.press("ArrowRight"); await ana.waitForTimeout(500); }
await snap(ana, "r2", "Revelación 2");
for (let i = 0; i < 3; i++) { await ana.keyboard.press("ArrowRight"); await ana.waitForTimeout(500); }
await snap(ana, "r5", "Comparación");
await ana.goto(`${BASE}/g/${slug}/members`); await snap(ana, "members", "Grupo");
await ana.goto(`${BASE}/g/${slug}/stats`); await snap(ana, "stats", "Estadísticas");
await ana.goto(`${BASE}/g/${slug}/ai`); await snap(ana, "ai", "Oído");
if (doneId) { const alb = await ana.evaluate(async (u) => { const r = await fetch(u); const t = await r.text(); const m = t.match(/album\/([0-9a-f-]{36})/); return m ? m[1] : null; }, `${BASE}/g/${slug}/archive/${doneId}`); if (alb) { await ana.goto(`${BASE}/g/${slug}/album/${alb}`); await snap(ana, "ficha", "Ficha"); } }
await ana.goto(`${BASE}/settings`); await snap(ana, "settings", "Ajustes");
const firstDone = await ana.evaluate(async (u) => { const r = await fetch(u); const t = await r.text(); const m = t.match(/archive\/([0-9a-f-]{36})/); return m ? m[1] : null; }, `${BASE}/g/${slug}/archive`);
if (firstDone) { await ana.goto(`${BASE}/g/${slug}/archive/${firstDone}`); await snap(ana, "detail", "Álbum revelado"); }
const anon = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: "dark" })).newPage();
await anon.goto(`${BASE}/login`); await snap(anon, "login", "Entrar");
const html = await ana.evaluate(() => 0);
const W = 390, H = 844, GAP = 24, LABEL = 44;
const comps = [];
for (let i = 0; i < shots.length; i++) {
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${LABEL}"><text x="0" y="30" font-family="DejaVu Sans, sans-serif" font-size="22" font-weight="700" fill="#F3F4F6">${shots[i].label}</text></svg>`);
  comps.push({ input: shots[i].f, left: i * (W + GAP), top: LABEL });
  comps.push({ input: svg, left: i * (W + GAP), top: 0 });
}
await sharp({ create: { width: shots.length * (W + GAP) - GAP, height: H + LABEL, channels: 3, background: "#000" } }).composite(comps).png().toFile("shots/hoja-prototipo.png");
await b.close();
console.log("hoja lista", shots.length);
