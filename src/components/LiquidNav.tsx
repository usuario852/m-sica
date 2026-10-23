"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { buzz, sfx } from "@/lib/sfx";
import { NavIcon } from "@/components/rx/Rajao";

type Item = { href: string; label: string; icon: "semana" | "archivo" | "club" | "admin" };
const BASE_ITEMS: Item[] = [
  { href: "", label: "Semana", icon: "semana" },
  { href: "/archive", label: "Archivo", icon: "archivo" },
  { href: "/members", label: "Club", icon: "club" },
];
const ADMIN: Item = { href: "/admin", label: "Admin", icon: "admin" };

/**
 * Barra de vidrio líquido (como iOS 26): se toca para ir, o se deja el dedo y se arrastra; la burbuja sigue al dedo
 * y al soltar entra a esa sección. Al bajar la página se encoge a un círculo; al subir o tocarla vuelve.
 */
export default function LiquidNav({ slug, owner = false }: { slug: string; owner?: boolean }) {
  const ITEMS = owner ? [...BASE_ITEMS, ADMIN] : BASE_ITEMS;
  const path = usePathname();
  const router = useRouter();
  const base = `/g/${slug}`;
  const activeIdx = ITEMS.findIndex((it) => (it.href === "" ? path === base || path.startsWith(`${base}/review`) || path.startsWith(`${base}/pick`) || path.startsWith(`${base}/album`) || path.startsWith(`${base}/reveal`) || path.startsWith(`${base}/ai`) : it.href === "/members" ? path.startsWith(`${base}/members`) || path.startsWith(`${base}/perfiles`) || path.startsWith(`${base}/stats`) : path.startsWith(base + it.href)));
  const nav = useRef<HTMLElement>(null);
  const lens = useRef<HTMLSpanElement>(null);
  const links = useRef<(HTMLAnchorElement | null)[]>([]);
  const drag = useRef<{ x0: number; moved: boolean; under: number } | null>(null);
  const cancelClick = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [optimisticIdx, setOptimisticIdx] = useState<number | null>(null);
  const currentIdx = optimisticIdx !== null ? optimisticIdx : activeIdx;
  const [under, setUnder] = useState(activeIdx);
  const [mini, setMini] = useState(false);

  const place = useCallback((i: number, x?: number) => {
    const el = lens.current;
    if (i < 0 || i >= ITEMS.length) {
      if (el) el.style.opacity = "0";
      return;
    }
    const l = links.current[i];
    if (!l || !el) return;
    const width = l.offsetWidth;
    if (width <= 0) {
      requestAnimationFrame(() => place(i, x));
      return;
    }
    el.style.opacity = "1";
    el.style.width = width + "px";
    el.style.transform = `translateX(${x ?? l.offsetLeft}px)`;
  }, []);

  useEffect(() => {
    setDragging(false);
    setUnder(activeIdx);
    if (activeIdx >= 0) {
      requestAnimationFrame(() => place(activeIdx));
      setTimeout(() => place(activeIdx), 380);
    } else if (lens.current) {
      lens.current.style.opacity = "0";
    }
  }, [activeIdx, place, path]);

  useEffect(() => {
    const onR = () => { if (activeIdx >= 0) place(activeIdx); };
    window.addEventListener("resize", onR);
    return () => window.removeEventListener("resize", onR);
  }, [activeIdx, place]);

  // Se encoge al bajar, vuelve al subir.
  useEffect(() => {
    let last = window.scrollY;
    const onS = () => {
      const y = window.scrollY, down = y > last + 4, up = y < last - 4;
      if (y < 60 || up) setMini(false); else if (down && y > 140) setMini(true);
      last = y;
    };
    window.addEventListener("scroll", onS, { passive: true });
    return () => window.removeEventListener("scroll", onS);
  }, []);
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("musica-nav-mini", { detail: mini }));
    document.documentElement.toggleAttribute("data-nav-mini", mini);
    if (activeIdx >= 0) { setTimeout(() => place(activeIdx), 60); setTimeout(() => place(activeIdx), 420); }
  }, [mini, activeIdx, place]);
  useEffect(() => {
    setOptimisticIdx(null);
    setMini(false);
    setDragging(false);
    drag.current = null;
  }, [path]);

  const idxAt = (clientX: number) => {
    const n = nav.current;
    if (!n) return { x: 0, i: 0 };
    const r = n.getBoundingClientRect();
    let i = 0, bd = Infinity;
    links.current.forEach((l, j) => { if (!l) return; const c = r.left + l.offsetLeft + l.offsetWidth / 2; const d = Math.abs(clientX - c); if (d < bd) { bd = d; i = j; } });
    const l = links.current[i];
    const first = links.current[0], last = links.current[ITEMS.length - 1];
    const w = l?.offsetWidth ?? 0;
    const x = Math.max(first?.offsetLeft ?? 0, Math.min((last?.offsetLeft ?? 0) + (last?.offsetWidth ?? 0) - w, clientX - r.left - w / 2));
    return { x, i };
  };
  const onDown = (e: React.PointerEvent) => {
    if (mini) return;
    drag.current = { x0: e.clientX, moved: false, under: Math.max(0, activeIdx) };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    if (!d.moved && Math.abs(e.clientX - d.x0) < 8) return;
    if (!d.moved) { d.moved = true; setDragging(true); try { nav.current?.setPointerCapture(e.pointerId); } catch {} }
    const { x, i } = idxAt(e.clientX);
    place(i, x);
    if (i !== d.under) { d.under = i; setUnder(i); sfx.click(); buzz(4); }
  };
  const onUp = () => {
    const d = drag.current; drag.current = null;
    setDragging(false);
    if (!d || !d.moved) return;
    cancelClick.current = true; setTimeout(() => (cancelClick.current = false), 50);
    if (d.under >= 0 && d.under < ITEMS.length) {
      setOptimisticIdx(d.under);
      place(d.under);
      buzz(8);
      if (d.under !== activeIdx) router.push(base + ITEMS[d.under].href);
    }
  };

  return (
    <nav ref={nav} className={`rx-nav ${dragging ? "drag" : ""} ${mini ? "mini" : ""} ${/\/(review|pick)(\/|$)/.test(path) ? "hide" : ""}`} aria-label="Principal"
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
      onClickCapture={(e) => { if (mini) { e.preventDefault(); setMini(false); return; } if (cancelClick.current) { e.preventDefault(); e.stopPropagation(); } }}>
      <span ref={lens} className="rx-ind" aria-hidden="true" />
      {ITEMS.map((it, i) => (
        <Link key={it.href} ref={(el) => { links.current[i] = el; }} href={base + it.href} aria-current={i === currentIdx ? "page" : undefined} className={`${dragging && i === under ? "under" : ""}`}
          onClick={() => {
            setDragging(false);
            setOptimisticIdx(i);
            setUnder(i);
            place(i);
            sfx.click();
          }}>
          <NavIcon name={it.icon} /><span>{it.label}</span>
        </Link>
      ))}
    </nav>
  );
}
