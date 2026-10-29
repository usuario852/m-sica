"use client";
import { useEffect, useRef } from "react";
import { intense } from "./ColorPicker2";
import { scheme } from "@/lib/scheme";

type RGB = [number, number, number];
const toRgb = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const css = ([r, g, b]: RGB, a = 1) => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;
const lerp = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export type Motion = "suave" | "normal" | "fiesta";
export function getMotion(): Motion {
  try { const m = localStorage.getItem("musica-motion"); return m === "suave" || m === "fiesta" ? m : "normal"; } catch { return "normal"; }
}
const SPEED: Record<Motion, [number, number, number]> = { suave: [0.1, 3.6, 0.35], normal: [0.2, 2.6, 0.5], fiesta: [0.3, 1.8, 0.8] };

function isDark(): boolean {
  const t = document.documentElement.dataset.theme;
  if (t === "dark") return true;
  if (t === "light") return false;
  return matchMedia("(prefers-color-scheme: dark)").matches;
}

/**
 * Fondo vivo «Respira»: manchas de color de la portada que se mueven y respiran despacio.
 * Se dibuja en un lienzo diminuto (64×138) estirado y desenfocado: cuesta casi nada de batería.
 * Escucha `rx-kick` (un golpe de luz al poner un 10 o entregar) y `rx-palette` (cambiar de disco sin recargar).
 */
export default function Living({ palette, fallback }: { palette: unknown; fallback?: string }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const target = useRef<{ base: RGB; blobs: RGB[] } | null>(null);
  const pal = useRef(palette);
  const fb = useRef(fallback);
  const base = useRef<{ palette: unknown; fallback?: string }>({ palette, fallback });

  useEffect(() => {
    const canvas = cv.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    const W = 64, H = 138; canvas.width = W; canvas.height = H;
    const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const seeds = [[0.31, 0.17, 0], [0.23, 0.29, 2.1], [0.19, 0.21, 4.2], [0.27, 0.13, 5.3]];
    let from: { base: RGB; blobs: RGB[] } | null = null, k = 1, last = performance.now(), pulse = 0, raf = 0, motion = getMotion();
    const make = () => { const s = scheme(pal.current, isDark(), fb.current, intense()); return { base: toRgb(s.base), blobs: s.blobs.map(toRgb) }; };
    const cur = () => {
      const to = target.current!;
      if (!from || k >= 1) return to;
      const e = 1 - Math.pow(1 - k, 3);
      return { base: lerp(from.base, to.base, e), blobs: to.blobs.map((b, i) => lerp(from!.blobs[i % from!.blobs.length], b, e)) };
    };
    // Pantalla completa: la barra del sistema (iPhone y Android) toma el color de la base, sin franja blanca.
    const paintChrome = () => {
      const s = scheme(pal.current, isDark(), fb.current, intense());
      document.documentElement.style.background = s.base;
      document.body.style.background = s.base;
      let m = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])');
      if (!m) { m = document.createElement("meta"); m.name = "theme-color"; document.head.appendChild(m); }
      m.content = s.base;
      document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"][media]').forEach((x) => (x.content = s.base));
    };
    // instant: al cambiar claro/oscuro el fondo cambia de golpe junto con los textos (sin un segundo de colores cruzados).
    const set = (instant = false) => { const next = make(); from = target.current && !instant ? cur() : null; target.current = next; k = from ? 0 : 1; paintChrome(); if (instant) draw(performance.now()); };
    set();
    const draw = (now: number) => {
      const dt = now - last; last = now;
      if (k < 1) k = Math.min(1, k + dt / 900);
      pulse = Math.max(0, pulse - dt / 700);
      const c = cur(); const M = SPEED[motion]; const t = RM ? 0 : now / 1000;
      ctx.fillStyle = css(c.base); ctx.fillRect(0, 0, W, H);
      const breath = 1 + M[0] * Math.sin((t * 2 * Math.PI) / M[1]) + pulse * 0.35;
      c.blobs.forEach((col, i) => {
        const [a, b, ph] = seeds[i % 4];
        const x = W * (0.5 + 0.42 * Math.sin(t * a * M[2] + ph)), y = H * (0.5 + 0.4 * Math.cos(t * b * M[2] + ph * 1.3));
        const r = W * (0.78 + 0.12 * Math.sin(t * 0.3 + i)) * breath;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, css(col, 0.95)); g.addColorStop(1, css(col, 0));
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      });
    };
    // ~30 cuadros por segundo bastan para un fondo que respira despacio: la mitad de batería.
    let lastDraw = 0;
    const loop = (now: number) => { if (!document.hidden && now - lastDraw > 32) { lastDraw = now; draw(now); } raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    const onKick = () => { pulse = 1; };
    const onPal = (e: Event) => { const d = (e as CustomEvent).detail as { palette: unknown; fallback?: string } | null; pal.current = d ? d.palette : base.current.palette; fb.current = d ? d.fallback : base.current.fallback; set(); };
    const onMotion = () => { motion = getMotion(); };
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onScheme = () => set(true);
    // El tema elegido en Ajustes cambia el atributo de <html>: se repinta en el momento.
    const mo = new MutationObserver(() => set(true));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-color"] });
    window.addEventListener("rx-kick", onKick);
    window.addEventListener("rx-palette", onPal);
    window.addEventListener("rx-motion", onMotion);
    mq.addEventListener("change", onScheme);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("rx-kick", onKick);
      window.removeEventListener("rx-palette", onPal);
      window.removeEventListener("rx-motion", onMotion);
      mq.removeEventListener("change", onScheme);
      mo.disconnect();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Color de la semana (al que se vuelve). Si cambia por navegación, transición suave.
  useEffect(() => {
    const changed = JSON.stringify(base.current.palette) !== JSON.stringify(palette);
    base.current = { palette, fallback };
    if (changed) window.dispatchEvent(new CustomEvent("rx-palette", { detail: null }));
  }, [JSON.stringify(palette), fallback]); // eslint-disable-line react-hooks/exhaustive-deps

  return <canvas ref={cv} className="rx-live" aria-hidden="true" />;
}

export function kick() { if (typeof window !== "undefined") window.dispatchEvent(new Event("rx-kick")); }
