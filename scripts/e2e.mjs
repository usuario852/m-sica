// Recorrido E2E contra el servidor en marcha (BASE) con datos de demostración. Genera capturas en ./shots
import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE = process.env.BASE ?? "http://localhost:3100";
const PW = "demo-demo-1234";
const SECRET = "MARCA-SECRETA-" + Math.floor(Math.random() * 1e6);
const results = [];
const ok = (name, cond, extra = "") => { results.push({ name, pass: !!cond, extra }); console.log((cond ? "PASS " : "FAIL ") + name + (extra ? " — " + extra : "")); };

const launchOpts = { args: ["--no-sandbox"] };
if (process.env.CHROME_PATH) {
  launchOpts.executablePath = process.env.CHROME_PATH;
} else if (process.platform === "linux" && fs.existsSync("/opt/pw-browsers/chromium-1194/chrome-linux/chrome")) {
  launchOpts.executablePath = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
}
const browser = await chromium.launch(launchOpts);

async function login(ctx, user) {
  const page = await ctx.newPage();
  await page.goto(BASE + "/login");
  await page.fill("#username", user);
  await page.fill("#password", PW);
  await Promise.all([page.waitForURL(/\/g\//), page.click("button[type=submit]")]);
  return page;
}
const newCtx = (w, h, scheme = "dark") => browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme, deviceScaleFactor: 2, isMobile: w < 600, hasTouch: w < 600 });

// 1) Ana (propietaria) en móvil: inicio, edita su reseña con una marca secreta
const anaCtx = await newCtx(390, 844);
const ana = await login(anaCtx, "demo_ana");
const slug = ana.url().split("/g/")[1].split("/")[0].split("?")[0];
await ana.screenshot({ path: "shots/m-home-dark.png" });
ok("inicio móvil sin scroll horizontal", await ana.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
await ana.goto(`${BASE}/g/${slug}/review`);
await ana.fill("#rv-body", `Mi reseña editada. ${SECRET} Sigo pensando en el estribillo.`);
await Promise.all([ana.waitForURL(/sent=1/), ana.click('button[value="submit"]')]);
ok("al entregar se ve la animación de entrega", (await ana.locator(".deliv").count()) === 1);
await ana.goto(`${BASE}/g/${slug}/review`);
await ana.screenshot({ path: "shots/m-review.png", fullPage: true });
await ana.screenshot({ path: "shots/m-review-view.png" });
ok("la reseña propia persiste tras recargar", (await ana.inputValue("#rv-body")).includes(SECRET));

// 2) Dani (no entregó): no debe ver la marca secreta en NINGUNA página ni respuesta
const daniCtx = await newCtx(390, 844);
const dani = await login(daniCtx, "demo_dani");
const leaks = [];
const seen = [];
dani.on("response", async (r) => { try { const t = await r.text(); seen.push(r.url()); if (t.includes(SECRET)) leaks.push(r.url()); } catch {} });
for (const p of ["", "/review", "/archive", "/members", "/ai"]) await dani.goto(`${BASE}/g/${slug}${p}`);
const cycleId = (await dani.evaluate(() => null), null);
ok("la marca secreta no aparece en ninguna respuesta para otro miembro", leaks.length === 0, `${seen.length} respuestas inspeccionadas`);
// intento de abrir Four Perspectives del ciclo actual con un id real
const cur = await fetch(`${BASE}/login`); // calentar
const dbIds = JSON.parse(fs.readFileSync("shots/ids.json", "utf8"));
const r1 = await dani.goto(`${BASE}/g/${slug}/reveal/${dbIds.openCycle}`);
ok("reveal del ciclo abierto redirige y no filtra", !(await dani.content()).includes(SECRET) && dani.url().includes(`/g/${slug}`) && !dani.url().includes("/reveal/"));
const r2 = await dani.goto(`${BASE}/g/${slug}/archive/${dbIds.openCycle}`);
ok("detalle de archivo del ciclo abierto no entrega reseñas", !(await dani.content()).includes(SECRET));
await dani.goto(`${BASE}/g/${slug}`);
ok("miembro no propietario no ve el panel del propietario", (await dani.locator("text=Tú decides cuándo se revela").count()) === 0);

// 3) Dani y Caro entregan; Ana ve el panel y revela
await dani.goto(`${BASE}/g/${slug}/review`);
await dani.fill("#rv-body", "Reseña de Dani, directa y sincera sobre el disco.");
await dani.locator("#rating-range").fill("6.5");
await Promise.all([dani.waitForURL(/sent=1/), dani.click('button[value="submit"]')]);
const caroCtx = await newCtx(390, 844);
const caro = await login(caroCtx, "demo_caro");
await caro.goto(`${BASE}/g/${slug}/review`);
await caro.fill("#rv-body", "Caro: producción limpia, letras flojas, pero el cierre vale el disco.");
await caro.locator("#rating-range").fill("8");
await Promise.all([caro.waitForURL(/sent=1/), caro.click('button[value="submit"]')]);
await ana.goto(`${BASE}/g/${slug}/admin`);
ok("el propietario ve el botón de revelar con 4/4", (await ana.locator('button:has-text("Revelar ahora")').count()) === 1);
await ana.screenshot({ path: "shots/m-owner-ready.png", fullPage: true });
// Revelan el propietario o quien recomendó el álbum (decisión 2026-11-06); el resto, no.
const pickerUser = dbIds.openPicker;
for (const [u, pg] of [["demo_caro", caro], ["demo_dani", dani]]) {
  await pg.goto(`${BASE}/g/${slug}`);
  const n = await pg.locator('button:has-text("Revelar")').count();
  if (u === pickerUser) ok(`quien recomendó (${u}) puede revelar desde la portada`, n === 1);
  else ok(`un miembro que no recomendó (${u}) no ve el botón de revelar`, n === 0);
}
await caro.goto(`${BASE}/g/${slug}/admin`);
ok("un miembro no puede entrar a Admin", !caro.url().includes("/admin"));
await Promise.all([ana.waitForURL(/\/reveal\//), ana.click('button:has-text("Revelar ahora")')]);
await ana.waitForTimeout(800);
await ana.screenshot({ path: "shots/m-fp-0-open.png" });
const names = [];
for (let i = 1; i <= 16; i++) {
  await ana.keyboard.press("ArrowRight");
  await ana.waitForTimeout(650);
  if ([1, 2, 5, 6, 7, 8, 9].includes(i)) await ana.screenshot({ path: `shots/m-fp-${i}.png` });
}
ok("la revelación llega al final, donde se saca el vinilo para ver el promedio", (await ana.locator(".fin-stage").count()) === 1);
await ana.locator("button:has-text('Mostrar el promedio')").dispatchEvent("click");
await ana.waitForTimeout(2200);
ok("el promedio aparece al sacar el vinilo", /\d\.\d\d/.test(await ana.locator(".fin-v .lab").innerText()));
await ana.keyboard.press("ArrowLeft");
await ana.waitForTimeout(600);
ok("retroceso manual funciona", (await ana.locator(".st .scene").innerText()).length > 0);

// 4) Tras revelar, el contenido sí está en el detalle
const after = await newCtx(390, 844).then((c) => login(c, "demo_dani"));
await after.goto(`${BASE}/g/${slug}/archive/${dbIds.openCycle}`);
ok("tras revelar, las reseñas completas son visibles al grupo", (await after.content()).includes(SECRET));
await after.screenshot({ path: "shots/m-detail.png", fullPage: true });
const edit = await after.goto(`${BASE}/g/${slug}/review`);
ok("tras revelar, /review ya no permite editar (nuevo ciclo en espera de álbum)", after.url().includes(`/g/${slug}`));

// 5) Escritorio
const deskCtx = await newCtx(1440, 900);
const desk = await login(deskCtx, "demo_ana");
await desk.goto(`${BASE}/g/${slug}`);
await desk.waitForTimeout(500);
await desk.screenshot({ path: "shots/d-home-dark.png" });
await desk.goto(`${BASE}/g/${slug}/archive`);
await desk.screenshot({ path: "shots/d-archive.png" });
await desk.goto(`${BASE}/g/${slug}/members`);
await desk.screenshot({ path: "shots/d-members.png" });
await desk.goto(`${BASE}/g/${slug}/reveal/${dbIds.openCycle}`);
await desk.waitForTimeout(700);
await desk.keyboard.press("ArrowRight"); await desk.waitForTimeout(700);
await desk.screenshot({ path: "shots/d-fp-1.png" });
const lightCtx = await newCtx(1440, 900, "light");
const light = await login(lightCtx, "demo_ana");
await light.goto(`${BASE}/g/${slug}/archive`);
await light.screenshot({ path: "shots/d-archive-light.png" });
const mlight = await newCtx(390, 844, "light").then((c) => login(c, "demo_beto"));
await mlight.screenshot({ path: "shots/m-home-light.png" });
await mlight.goto(`${BASE}/g/${slug}/archive`);
await mlight.screenshot({ path: "shots/m-archive-light.png" });


// 6) Android pequeño (360x800): sin scroll horizontal y objetivos táctiles >= 44 px
const smallCtx = await newCtx(360, 800);
const small = await login(smallCtx, "demo_beto");
const smallPages = ["", "/archive", "/review", "/members", "/ai", "/archive?picker=none"];
for (const p of smallPages) {
  await small.goto(`${BASE}/g/${slug}${p}`);
  await small.waitForTimeout(250);
  ok(`360x800 sin scroll horizontal: ${p || "inicio"}`, await small.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  const tiny = await small.evaluate(() => [...document.querySelectorAll("a[href], button, input:not([type=hidden]):not([type=radio]):not([type=checkbox]), select, summary")]
    .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.checkVisibility?.() !== false; })
    .map((e) => { const r = e.getBoundingClientRect(); return { t: (e.textContent || e.getAttribute("aria-label") || e.tagName).trim().slice(0, 30), w: Math.round(r.width), h: Math.round(r.height), inline: getComputedStyle(e).display === "inline" }; })
    .filter((x) => !x.inline && (x.h < 44 || x.w < 44)));
  ok(`objetivos táctiles >= 44 px: ${p || "inicio"}`, tiny.length === 0, tiny.map((x) => `${x.t}(${x.w}x${x.h})`).join(", "));
}
await small.goto(`${BASE}/g/${slug}/archive`);
await small.screenshot({ path: "shots/m360-archive.png" });
await small.goto(`${BASE}/g/${slug}`);
await small.screenshot({ path: "shots/m360-home.png" });
await small.goto(`${BASE}/g/${slug}/reveal/${dbIds.openCycle}`);
await small.waitForTimeout(500);
ok("360x800 revelación sin scroll horizontal", await small.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
for (let i = 1; i <= 3; i++) { await small.keyboard.press("ArrowRight"); await small.waitForTimeout(300); }
await small.waitForTimeout(1600);
await small.screenshot({ path: "shots/m360-fp-3.png" });
const colors = await small.evaluate(() => { const el = document.querySelector(".bignum"); const w = document.querySelector(".st"); return el && w ? [getComputedStyle(el).color, getComputedStyle(w).getPropertyValue("--base")] : null; });
ok("la nota de la persona sale sobre su color", !!colors, JSON.stringify(colors));


// 7) Elegir álbum (Dani es quien elige en el ciclo siguiente)
const pickCtx = await newCtx(360, 800);
// La revelación se abre SOLA una única vez: si ya la empezaste a ver, no vuelve a abrirse sola.
// Si la abres tú y la interrumpes, se reanuda donde quedó.
const pick = await pickCtx.newPage();
const seenLog = [];
pick.on("response", async (r) => { if (r.url().includes("/api/reveal/seen")) seenLog.push(`${r.status()} ${r.request().postData()} ${await r.text().catch(() => "")}`); });
await pick.goto(BASE + "/login");
await pick.fill("#username", "demo_dani");
await pick.fill("#password", PW);
await pick.click("button[type=submit]");
await pick.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20000 }).catch(() => {});
await pick.waitForTimeout(1500);
const firstAuto = /\/reveal\//.test(pick.url()); // primera vez: puede abrirse sola (si nunca la vio)
await pick.waitForTimeout(800);
await pick.goto(`${BASE}/g/${slug}`);
await pick.waitForTimeout(2000);
ok(`la revelación se abre sola solo la primera vez (${firstAuto ? "se abrió" : "ya la había visto"})`, !/\/reveal\//.test(pick.url()), pick.url());
await pick.goto(`${BASE}/g/${slug}/reveal/${dbIds.openCycle}`);
await pick.waitForTimeout(800);
const sceneNo = async () => Number(((await pick.locator("text=/Escena \\d+ de \\d+/").first().textContent().catch(() => "")) ?? "").match(/Escena (\d+)/)?.[1] ?? 0);
for (let i = 0; i < 2; i++) { await pick.keyboard.press("ArrowRight"); await pick.waitForTimeout(500); }
const reached = await sceneNo();
await pick.waitForTimeout(800);
await pick.goto(`${BASE}/g/${slug}/reveal/${dbIds.openCycle}`); // la vuelve a abrir
await pick.waitForTimeout(800);
const resumed = await sceneNo();
ok("progreso de la revelación aceptado por el servidor (sin 403 de origen)", seenLog.length > 0 && seenLog.every((x) => x.startsWith("200")), seenLog.map((x) => x.slice(0, 3)).join(","));
ok("si se interrumpe, se reanuda donde quedó", resumed >= reached && reached > 1, `llegó a ${reached}, reanuda en ${resumed}`);
for (let i = 0; i < 40; i++) { await pick.keyboard.press("ArrowRight"); await pick.waitForTimeout(120); }
await pick.waitForTimeout(1200);
await pick.goto(`${BASE}/g/${slug}/pick`);
await pick.waitForTimeout(1500);
ok("completada, ya no se vuelve a abrir sola", /\/pick/.test(pick.url()), pick.url());
await pick.waitForTimeout(300);
await pick.screenshot({ path: "shots/m360-pick.png" });
ok("360x800 elegir álbum sin scroll horizontal", await pick.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
const tinyPick = await pick.evaluate(() => [...document.querySelectorAll("a[href], button, input:not([type=hidden]):not([type=radio]):not([type=checkbox]), select, summary")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).map((e) => { const r = e.getBoundingClientRect(); return { t: (e.textContent || e.getAttribute("aria-label") || e.tagName).trim().slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) }; }).filter((x) => x.h < 44));
ok("elegir álbum: objetivos táctiles >= 44 px", tinyPick.length === 0, tinyPick.map((x) => `${x.t}(${x.w}x${x.h})`).join(", "));
await pick.locator("summary:has-text('Escribirlo a mano')").click();
await pick.fill("#title", "Álbum de prueba");
await pick.fill("#artist", "Artista de prueba (ficticio)");
await Promise.all([pick.waitForURL(/\/g\/[^/]+(\?|$)/), pick.click("form[aria-label='Datos del álbum a mano'] button:has-text('Proponer este álbum')")]);
await pick.waitForTimeout(800);
await pick.screenshot({ path: "shots/m360-after-pick.png" });
ok("confirmar álbum manualmente vuelve al inicio con el álbum elegido", (await pick.content()).includes("Álbum de prueba"), pick.url());

await browser.close();
const failed = results.filter((r) => !r.pass);
fs.writeFileSync("shots/e2e-report.json", JSON.stringify(results, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} comprobaciones pasaron`);
process.exit(failed.length ? 1 : 0);
