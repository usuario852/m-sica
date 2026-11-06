// Recorrido móvil con perfiles EMULADOS de Playwright (no son dispositivos reales):
//  · «iPhone 13» sobre WebKit (el motor de Safari) — si WebKit está instalado;
//  · «Pixel 7» sobre Chromium (el motor de Chrome Android).
// Para cada uno: inicia sesión con datos de demostración, abre las pantallas principales y comprueba
// que responden, que no hay errores de JavaScript, que no hay scroll horizontal y que la navegación inferior existe.
// Uso: BASE=http://127.0.0.1:3100 node scripts/e2e-mobile.mjs   (E2E_REQUIRE_WEBKIT=1 hace obligatorio WebKit)
import { chromium, webkit, devices } from "playwright-core";
import fs from "node:fs";

const BASE = process.env.BASE ?? "http://localhost:3100";
const PW = "demo-demo-1234";
let fails = 0;
const ok = (name, cond, extra = "") => { if (!cond) fails++; console.log((cond ? "PASS " : "FAIL ") + name + (extra ? " — " + extra : "")); };

const chromeOpts = { args: ["--no-sandbox"] };
if (process.env.CHROME_PATH) chromeOpts.executablePath = process.env.CHROME_PATH;

const perfiles = [
  { nombre: "iPhone 13 · WebKit (emulado)", engine: webkit, device: devices["iPhone 13"], opts: {}, required: process.env.E2E_REQUIRE_WEBKIT === "1" },
  { nombre: "Pixel 7 · Chromium (emulado)", engine: chromium, device: devices["Pixel 7"], opts: chromeOpts, required: true },
];

// La cookie de sesión es «Secure» en modo producción (correcto en HTTPS). En este servidor de prueba por http://127.0.0.1
// Chromium la acepta, pero WebKit no: para WebKit se inicia sesión con Chromium y se copia la cookie sin «Secure».
// Solo afecta a la prueba local; la app no cambia.
async function cookiesDeSesion() {
  const b = await chromium.launch(chromeOpts);
  const c = await b.newContext();
  const pg = await c.newPage();
  await pg.goto(BASE + "/login");
  await pg.fill("#username", "demo_ana");
  await pg.fill("#password", PW);
  await Promise.all([pg.waitForURL(/\/g\//), pg.click("button[type=submit]")]);
  const slug = pg.url().split("/g/")[1].split("/")[0].split("?")[0];
  const cookies = (await c.cookies()).map((k) => ({ ...k, secure: false }));
  await b.close();
  return { cookies, slug };
}

for (const p of perfiles) {
  let browser;
  try {
    browser = await p.engine.launch(p.opts);
  } catch (e) {
    if (p.required) { ok(`${p.nombre}: el navegador arranca`, false, String(e).split("\n")[0]); continue; }
    console.log(`SKIP ${p.nombre}: navegador no instalado`);
    continue;
  }
  const ctx = await browser.newContext({ ...p.device, colorScheme: "dark" });
  const page = await ctx.newPage();
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  let slug;
  if (p.engine === webkit) {
    const s = await cookiesDeSesion();
    await ctx.addCookies(s.cookies);
    slug = s.slug;
  } else {
    await page.goto(BASE + "/login");
    await page.fill("#username", "demo_ana");
    await page.fill("#password", PW);
    await Promise.all([page.waitForURL(/\/g\//), page.click("button[type=submit]")]);
    slug = page.url().split("/g/")[1].split("/")[0].split("?")[0];
  }
  for (const ruta of ["", "/review", "/archive", "/members", "/ai", "/admin"]) {
    // «networkidle»: no salir de una pantalla con peticiones a medias (WebKit informa las canceladas como errores).
    const r = await page.goto(`${BASE}/g/${slug}${ruta}`, { waitUntil: "networkidle" });
    const nombre = `${p.nombre}: /g/…${ruta || "/"}`;
    ok(`${nombre} responde`, r && r.status() < 400, String(r?.status()));
    ok(`${nombre} con la sesión activa (no vuelve al login)`, !new URL(page.url()).pathname.startsWith("/login"), page.url().replace(BASE, ""));
    ok(`${nombre} sin scroll horizontal`, await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    ok(`${nombre} muestra contenido principal`, (await page.locator("main").count()) > 0);
  }
  // La barra inferior es un componente de cliente: aparece al hidratar la página (en WebKit puede tardar algo más).
  await page.goto(`${BASE}/g/${slug}`, { waitUntil: "load" });
  const navOk = await page.locator("nav").first().waitFor({ state: "visible", timeout: 15000 }).then(() => true, () => false);
  ok(`${p.nombre}: navegación inferior visible`, navOk);
  if (!navOk) {
    const diag = await page.evaluate(() => [...document.querySelectorAll("nav")].map((n) => {
      const r = n.getBoundingClientRect(); const cs = getComputedStyle(n);
      return { cls: n.className, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), display: cs.display, visibility: cs.visibility, opacity: cs.opacity, vh: innerHeight };
    }));
    console.log("     diagnóstico nav:", JSON.stringify(diag));
  }
  ok(`${p.nombre}: sin errores de JavaScript`, errores.length === 0, errores.slice(0, 2).join(" | "));
  fs.mkdirSync("shots", { recursive: true });
  await page.goto(`${BASE}/g/${slug}`);
  await page.screenshot({ path: `shots/movil-${p.device.defaultBrowserType}-${p.nombre.split(" ·")[0].replace(/\s+/g, "-")}.png` });
  await browser.close();
}
console.log(fails ? `\n${fails} comprobación(es) fallaron` : "\nRecorrido móvil sin fallos");
process.exit(fails ? 1 : 0);
