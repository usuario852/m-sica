"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { buzz, tick } from "@/lib/sfx";
import { NavIcon } from "@/components/rx/Rajao";

type Item = { href: string; label: string; icon: "semana" | "archivo" | "club" | "admin" };
const BASE_ITEMS: Item[] = [
  { href: "", label: "Semana", icon: "semana" },
  { href: "/archive", label: "Archivo", icon: "archivo" },
  { href: "/members", label: "Club", icon: "club" },
];
const ADMIN: Item = { href: "/admin", label: "Admin", icon: "admin" };
const PAD = 6;

/**
 * Barra de vidrio (tipo iOS 26). La lente sigue al dedo 1:1 al arrastrar, se agranda al presionar y al soltar
 * cae con un resorte sobre la sección más cercana. Todo lo mueve un solo motor de física que se apaga solo
 * cuando la lente está quieta y se vuelve a encender con cualquier cambio (nunca queda «muerto»).
 */
export default function LiquidNav({ slug, owner = false }: { slug: string; owner?: boolean }) {
  const ITEMS = owner ? [...BASE_ITEMS, ADMIN] : BASE_ITEMS;
  const path = usePathname();
  const search = useSearchParams();
  const router = useRouter();
  const base = `/g/${slug}`;
  const fromArchive = !!search.get("from");
  const activeIdx = ITEMS.findIndex((it) => {
    if (it.href === "") return path === base || (!fromArchive && (path.startsWith(`${base}/review`) || path.startsWith(`${base}/pick`) || path.startsWith(`${base}/album`) || path.startsWith(`${base}/songs`)));
    if (it.href === "/archive") return path.startsWith(`${base}/archive`) || path.startsWith(`${base}/reveal`) || (fromArchive && (path.startsWith(`${base}/album`) || path.startsWith(`${base}/songs`)));
    if (it.href === "/members") return path.startsWith(`${base}/members`) || path.startsWith(`${base}/perfiles`) || path.startsWith(`${base}/stats`);
    return path.startsWith(base + it.href);
  });
  const hidden = /\/(review|pick)(\/|$)/.test(path);

  const [current, setCurrent] = useState(activeIdx); // la sección iluminada (sigue a la lente mientras arrastras)
  const [pressed, setPressed] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const lens = useRef<HTMLSpanElement>(null);
  const w = useRef(72); // ancho real de cada botón (se mide)
  const S = useRef({ x: 0, v: 0, target: 0, s: 1, sv: 0, sTarget: 1, raf: 0, dragging: false });
  const drag = useRef<{ x0: number; y0: number; startX: number; moved: boolean; idx: number; id: number } | null>(null);
  const lastUnder = useRef(activeIdx);
  const pending = useRef<number | null>(null); // a dónde vamos mientras carga la pantalla nueva
  const activeRef = useRef(activeIdx); activeRef.current = activeIdx;

  const xOf = (i: number) => PAD + Math.max(0, i) * w.current;
  const paint = () => {
    const p = S.current; const el = lens.current; if (!el) return;
    const stretch = Math.min(0.16, Math.abs(p.v) / 4200);
    el.style.width = `${w.current}px`;
    el.style.transform = `translate3d(${p.x.toFixed(2)}px,0,0) scale(${(p.s + stretch).toFixed(4)},${(p.s - stretch * 0.55).toFixed(4)})`;
  };
  const run = useCallback(() => {
    const p = S.current;
    if (p.raf) return;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000)); last = now;
      const k = p.dragging ? 1400 : 560, c = p.dragging ? 75 : 36;
      p.v += (-(p.x - p.target) * k - p.v * c) * dt; p.x += p.v * dt;
      p.sv += (-(p.s - p.sTarget) * 480 - p.sv * 26) * dt; p.s += p.sv * dt;
      const still = Math.abs(p.x - p.target) < 0.25 && Math.abs(p.v) < 3 && Math.abs(p.s - p.sTarget) < 0.002 && Math.abs(p.sv) < 0.02;
      if (still && !p.dragging) { p.x = p.target; p.v = 0; p.s = p.sTarget; p.sv = 0; paint(); p.raf = 0; return; }
      paint();
      p.raf = requestAnimationFrame(step);
    };
    p.raf = requestAnimationFrame(step);
  }, []);
  const goTo = useCallback((i: number) => { S.current.target = xOf(i); run(); }, [run]); // eslint-disable-line react-hooks/exhaustive-deps

  // Medir el ancho de los botones y colocar la lente sin animación al montar / al cambiar de tamaño.
  useLayoutEffect(() => {
    const measure = () => {
      const a = nav.current?.querySelector("a");
      if (a) w.current = a.getBoundingClientRect().width || 72;
      const p = S.current; const i = pending.current ?? activeIdx;
      if (!p.dragging) { p.x = p.target = xOf(i); p.v = 0; paint(); }
    };
    measure();
    window.addEventListener("resize", measure);
    return () => { window.removeEventListener("resize", measure); const p = S.current; cancelAnimationFrame(p.raf); p.raf = 0; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Llegó la pantalla nueva (o cambió por atrás/adelante del sistema): la lente va a su sitio.
  useEffect(() => {
    // Si ya pediste otra sección y llega primero una pantalla anterior, la lente se queda donde pediste.
    if (pending.current !== null && pending.current !== activeIdx) return;
    pending.current = null;
    if (S.current.dragging) return;
    setCurrent(activeIdx); lastUnder.current = activeIdx;
    if (activeIdx >= 0) goTo(activeIdx);
  }, [activeIdx, goTo]);

  const idxAt = (clientX: number) => {
    const r = nav.current!.getBoundingClientRect();
    return Math.max(0, Math.min(ITEMS.length - 1, Math.floor((clientX - r.left - PAD) / w.current)));
  };
  const go = (i: number) => {
    if (i === activeIdx) { pending.current = null; return; }
    pending.current = i;
    // Si la navegación no llega (sin red), la lente vuelve a la sección real.
    setTimeout(() => { if (pending.current === i && activeRef.current !== i) { pending.current = null; setCurrent(activeRef.current); goTo(activeRef.current); } }, 10000);
    window.dispatchEvent(new Event("rx-nav-start"));
    router.push(base + ITEMS[i].href);
  };
  const onDown = (e: React.PointerEvent) => {
    if (e.button && e.button !== 0) return;
    const i = idxAt(e.clientX);
    drag.current = { x0: e.clientX, y0: e.clientY, startX: S.current.x, moved: false, idx: i, id: e.pointerId };
    try { nav.current?.setPointerCapture(e.pointerId); } catch {}
    setPressed(true); S.current.sTarget = 1.14; run();
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x0;
    if (!d.moved && Math.abs(dx) < 5) return;
    if (!d.moved) { d.moved = true; S.current.dragging = true; d.startX = S.current.x; d.x0 = e.clientX; }
    const max = xOf(ITEMS.length - 1);
    let x = d.startX + (e.clientX - d.x0);
    if (x < PAD) x = PAD - Math.sqrt(PAD - x) * 2.2;
    if (x > max) x = max + Math.sqrt(x - max) * 2.2;
    S.current.target = x; run();
    const i = Math.max(0, Math.min(ITEMS.length - 1, Math.round((x - PAD) / w.current)));
    if (i !== lastUnder.current) { lastUnder.current = i; setCurrent(i); tick(1700, 0.012, 0.03); buzz(4); }
  };
  const finish = (e: React.PointerEvent, cancel = false) => {
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    try { nav.current?.releasePointerCapture(e.pointerId); } catch {}
    const p = S.current; p.dragging = false; p.sTarget = 1; setPressed(false);
    const i = cancel ? activeIdx : d.moved ? Math.max(0, Math.min(ITEMS.length - 1, Math.round((p.target - PAD) / w.current))) : d.idx;
    if (i < 0) { run(); return; }
    lastUnder.current = i; setCurrent(i); goTo(i); buzz(8); tick(1200, 0.02, 0.04);
    if (!cancel) go(i);
  };

  return (
    <nav ref={nav} className={`rx-nav ${pressed ? "pressed" : ""} ${hidden ? "hide" : ""}`} aria-label="Principal" style={{ width: `calc(${ITEMS.length} * var(--nav-w, 72px) + ${PAD * 2}px)` }}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={(e) => finish(e)} onPointerCancel={(e) => finish(e, true)} onLostPointerCapture={(e) => { if (drag.current) finish(e); }}>
      <span ref={lens} className="rx-ind" aria-hidden="true" style={{ opacity: activeIdx < 0 && !pressed && pending.current === null ? 0 : 1 }} />
      {ITEMS.map((it, i) => (
        <Link key={it.href} href={base + it.href} aria-current={i === activeIdx ? "page" : undefined} className={i === current ? "on" : ""} draggable={false}
          onClick={(e) => e.preventDefault()} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); goTo(i); setCurrent(i); go(i); } }}>
          <NavIcon name={it.icon} /><span>{it.label}</span>
        </Link>
      ))}
    </nav>
  );
}
