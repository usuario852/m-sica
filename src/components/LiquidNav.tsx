"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { buzz, tick } from "@/lib/sfx";
import { NavIcon } from "@/components/rx/Rajao";

type Item = { href: string; label: string; icon: "semana" | "archivo" | "club" | "admin" };
const BASE_ITEMS: Item[] = [
  { href: "", label: "Semana", icon: "semana" },
  { href: "/archive", label: "Archivo", icon: "archivo" },
  { href: "/members", label: "Club", icon: "club" },
];
const ADMIN: Item = { href: "/admin", label: "Admin", icon: "admin" };
const W = 72; // ancho de cada botón: todos iguales, así nada salta al cambiar de sección
const PAD = 6;

/**
 * Barra de vidrio líquido (como iOS 26). La lupa de cristal sigue al dedo 1:1 mientras arrastras,
 * se agranda al tocar y, al soltar, cae con un resorte sobre la sección más cercana y entra.
 * Movida por física (no por transiciones CSS), así no se traba ni salta.
 */
export default function LiquidNav({ slug, owner = false }: { slug: string; owner?: boolean }) {
  const ITEMS = owner ? [...BASE_ITEMS, ADMIN] : BASE_ITEMS;
  const path = usePathname();
  const search = useSearchParams();
  const router = useRouter();
  const base = `/g/${slug}`;
  const fromArchive = !!search.get("from");
  const activeIdx = ITEMS.findIndex((it) => {
    if (it.href === "") return path === base || (!fromArchive && (path.startsWith(`${base}/review`) || path.startsWith(`${base}/pick`) || path.startsWith(`${base}/album`) || path.startsWith(`${base}/ai`)));
    if (it.href === "/archive") return path.startsWith(`${base}/archive`) || path.startsWith(`${base}/reveal`) || (fromArchive && path.startsWith(`${base}/album`));
    if (it.href === "/members") return path.startsWith(`${base}/members`) || path.startsWith(`${base}/perfiles`) || path.startsWith(`${base}/stats`);
    return path.startsWith(base + it.href);
  });
  const hidden = /\/(review|pick)(\/|$)/.test(path);

  const [current, setCurrent] = useState(activeIdx);
  const [pressed, setPressed] = useState(false);
  const lens = useRef<HTMLSpanElement>(null);
  const nav = useRef<HTMLElement>(null);
  const phys = useRef({ x: PAD + Math.max(0, activeIdx) * W, v: 0, target: PAD + Math.max(0, activeIdx) * W, s: 1, sv: 0, sTarget: 1, raf: 0 });
  const drag = useRef<{ x0: number; startX: number; moved: boolean; idx: number; id: number } | null>(null);
  const lastUnder = useRef(activeIdx);

  // Motor de resorte: posición y escala de la lupa.
  const run = () => {
    const p = phys.current;
    if (p.raf) return;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000); last = now;
      const k = drag.current?.moved ? 900 : 520, c = drag.current?.moved ? 60 : 34;
      p.v += (-(p.x - p.target) * k - p.v * c) * dt; p.x += p.v * dt;
      p.sv += (-(p.s - p.sTarget) * 420 - p.sv * 22) * dt; p.s += p.sv * dt;
      const stretch = Math.min(0.18, Math.abs(p.v) / 4000);
      if (lens.current) lens.current.style.transform = `translate3d(${p.x}px,0,0) scale(${p.s + stretch}, ${p.s - stretch * 0.6})`;
      if (Math.abs(p.x - p.target) < 0.3 && Math.abs(p.v) < 2 && Math.abs(p.s - p.sTarget) < 0.002 && Math.abs(p.sv) < 0.01 && !drag.current) {
        p.x = p.target; p.s = p.sTarget;
        if (lens.current) lens.current.style.transform = `translate3d(${p.x}px,0,0) scale(${p.s})`;
        p.raf = 0; return;
      }
      p.raf = requestAnimationFrame(step);
    };
    p.raf = requestAnimationFrame(step);
  };
  const goTo = (i: number) => { phys.current.target = PAD + i * W; run(); };

  useEffect(() => { setCurrent(activeIdx); lastUnder.current = activeIdx; if (activeIdx >= 0) goTo(activeIdx); }, [activeIdx]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const p = phys.current; if (lens.current) lens.current.style.transform = `translate3d(${p.x}px,0,0) scale(1)`; return () => cancelAnimationFrame(p.raf); }, []);

  const idxAt = (clientX: number) => {
    const r = nav.current!.getBoundingClientRect();
    return Math.max(0, Math.min(ITEMS.length - 1, Math.floor((clientX - r.left - PAD) / W)));
  };
  const onDown = (e: React.PointerEvent) => {
    if (e.button && e.button !== 0) return;
    const i = idxAt(e.clientX);
    drag.current = { x0: e.clientX, startX: phys.current.x, moved: false, idx: i, id: e.pointerId };
    setPressed(true); phys.current.sTarget = 1.18; run();
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x0;
    if (!d.moved && Math.abs(dx) < 6) return;
    if (!d.moved) { d.moved = true; try { nav.current?.setPointerCapture(e.pointerId); } catch {} }
    const max = PAD + (ITEMS.length - 1) * W;
    // sigue al dedo, con un poco de goma en los bordes
    let x = d.startX + dx; if (x < PAD) x = PAD - Math.sqrt(PAD - x) * 2; if (x > max) x = max + Math.sqrt(x - max) * 2;
    phys.current.target = x; run();
    const i = idxAt(e.clientX);
    if (i !== lastUnder.current) { lastUnder.current = i; setCurrent(i); tick(1700, 0.012, 0.03); buzz(4); }
  };
  const finish = (e: React.PointerEvent, cancel = false) => {
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    drag.current = null; setPressed(false); phys.current.sTarget = 1;
    const i = cancel ? activeIdx : d.moved ? idxAt(e.clientX) : d.idx;
    if (i < 0) { run(); return; }
    setCurrent(i); goTo(i); buzz(8); tick(1200, 0.02, 0.04);
    if (!cancel && i !== activeIdx) { window.dispatchEvent(new Event("rx-nav-start")); router.push(base + ITEMS[i].href); }
  };

  return (
    <nav ref={nav} className={`rx-nav ${pressed ? "pressed" : ""} ${hidden ? "hide" : ""}`} aria-label="Principal" style={{ width: ITEMS.length * W + PAD * 2 }}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={(e) => finish(e)} onPointerCancel={(e) => finish(e, true)}>
      <span ref={lens} className="rx-ind" aria-hidden="true" style={{ width: W, opacity: activeIdx < 0 && !pressed ? 0 : 1 }} />
      {ITEMS.map((it, i) => (
        <Link key={it.href} href={base + it.href} aria-current={i === activeIdx ? "page" : undefined} className={i === current ? "on" : ""} draggable={false}
          onClick={(e) => e.preventDefault()} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); router.push(base + it.href); } }}>
          <NavIcon name={it.icon} /><span>{it.label}</span>
        </Link>
      ))}
    </nav>
  );
}
