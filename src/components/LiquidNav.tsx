"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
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
 * Barra de vidrio (tipo iOS 26).
 * - Tocar: la burbuja se desliza con una transición CSS (la anima el navegador, no JavaScript: no se traba).
 * - Arrastrar: la burbuja va pegada al dedo, sin animación ni re-render de React en cada movimiento;
 *   al soltar cae en la sección más cercana con un pequeño rebote.
 * - La posición sale SIEMPRE de la sección real (o de la que acabas de pedir mientras carga): nunca queda a medio camino.
 */
export default function LiquidNav({ slug, owner = false }: { slug: string; owner?: boolean }) {
  const ITEMS = owner ? [...BASE_ITEMS, ADMIN] : BASE_ITEMS;
  const path = usePathname();
  const router = useRouter();
  const base = `/g/${slug}`;
  // Se lee la dirección directamente (sin useSearchParams) para que la barra nunca se desmonte al navegar.
  const [fromArchive, setFromArchive] = useState(false);
  useEffect(() => { setFromArchive(new URLSearchParams(location.search).has("from")); }, [path]);
  const activeIdx = ITEMS.findIndex((it) => {
    if (it.href === "") return path === base || (!fromArchive && (path.startsWith(`${base}/review`) || path.startsWith(`${base}/pick`) || path.startsWith(`${base}/album`) || path.startsWith(`${base}/songs`)));
    if (it.href === "/archive") return path.startsWith(`${base}/archive`) || path.startsWith(`${base}/reveal`) || (fromArchive && (path.startsWith(`${base}/album`) || path.startsWith(`${base}/songs`)));
    if (it.href === "/members") return path.startsWith(`${base}/members`) || path.startsWith(`${base}/perfiles`) || path.startsWith(`${base}/stats`);
    return path.startsWith(base + it.href);
  });
  const hidden = /\/(review|pick)(\/|$)/.test(path);

  const [want, setWant] = useState<number | null>(null); // sección pedida mientras carga
  const shown = want ?? activeIdx;
  const nav = useRef<HTMLElement>(null);
  const lens = useRef<HTMLSpanElement>(null);
  const links = useRef<(HTMLAnchorElement | null)[]>([]);
  const w = useRef(72);
  const drag = useRef<{ x0: number; y0: number; lens0: number; moved: boolean; idx: number; id: number; under: number } | null>(null);

  const xOf = (i: number) => PAD + Math.max(0, i) * w.current;
  const place = (x: number, animate: boolean) => {
    const el = lens.current; if (!el) return;
    el.style.transition = animate ? "" : "none";
    el.style.transform = `translate3d(${x}px,0,0)`;
  };
  const light = (i: number) => links.current.forEach((a, k) => a?.classList.toggle("on", k === i));

  // Medir el ancho real de los botones y colocar la burbuja sin animación al montar o al girar el teléfono.
  useLayoutEffect(() => {
    const measure = () => {
      const a = links.current[0];
      if (a) w.current = a.getBoundingClientRect().width || 72;
      if (!drag.current) { place(xOf(shown), false); light(shown); }
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Cambió la pantalla (por la barra, por un enlace o por el botón atrás): la burbuja va a su sitio.
  useEffect(() => {
    if (want !== null && want !== activeIdx) return; // aún cargando lo que pediste
    if (want !== null) setWant(null);
    if (!drag.current) { place(xOf(activeIdx), true); light(activeIdx); }
  }, [activeIdx]); // eslint-disable-line react-hooks/exhaustive-deps

  // Si la pantalla pedida no llega (sin red), la burbuja vuelve a la sección real.
  useEffect(() => {
    if (want === null) return;
    const t = setTimeout(() => { setWant(null); place(xOf(activeIdx), true); light(activeIdx); }, 9000);
    return () => clearTimeout(t);
  }, [want]); // eslint-disable-line react-hooks/exhaustive-deps

  const idxAtX = (x: number) => Math.max(0, Math.min(ITEMS.length - 1, Math.round((x - PAD) / w.current)));
  const idxAtClient = (clientX: number) => {
    const r = nav.current!.getBoundingClientRect();
    return Math.max(0, Math.min(ITEMS.length - 1, Math.floor((clientX - r.left - PAD) / w.current)));
  };
  const go = (i: number) => {
    place(xOf(i), true); light(i);
    if (i === activeIdx) { setWant(null); return; }
    setWant(i);
    window.dispatchEvent(new Event("rx-nav-start"));
    router.push(base + ITEMS[i].href);
  };

  const onDown = (e: React.PointerEvent) => {
    if (e.button && e.button !== 0) return;
    const i = idxAtClient(e.clientX);
    const cur = new DOMMatrixReadOnly(getComputedStyle(lens.current!).transform).m41 || xOf(shown);
    drag.current = { x0: e.clientX, y0: e.clientY, lens0: cur, moved: false, idx: i, id: e.pointerId, under: shown };
    nav.current?.classList.add("pressed");
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x0;
    if (!d.moved) {
      if (Math.abs(dx) < 8) return;
      d.moved = true;
      try { nav.current?.setPointerCapture(e.pointerId); } catch {}
      nav.current?.classList.add("dragging");
    }
    const max = xOf(ITEMS.length - 1);
    let x = d.lens0 + dx;
    if (x < PAD) x = PAD - Math.sqrt(PAD - x) * 2; // goma en los bordes
    if (x > max) x = max + Math.sqrt(x - max) * 2;
    place(x, false);
    const i = idxAtX(x);
    if (i !== d.under) { d.under = i; light(i); tick(1700, 0.012, 0.03); buzz(4); }
  };
  const end = (e: React.PointerEvent, cancel = false) => {
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    try { nav.current?.releasePointerCapture(e.pointerId); } catch {}
    nav.current?.classList.remove("pressed", "dragging");
    if (cancel) { place(xOf(shown), true); light(shown); return; }
    const i = d.moved ? d.under : d.idx;
    buzz(8); tick(1200, 0.02, 0.04);
    go(i);
  };

  return (
    <nav ref={nav} className={`rx-nav ${hidden ? "hide" : ""}`} aria-label="Principal" style={{ width: `calc(${ITEMS.length} * var(--nav-w, 72px) + ${PAD * 2}px)` }}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={(e) => end(e)} onPointerCancel={(e) => end(e, true)}
      onPointerLeave={(e) => { if (drag.current && !drag.current.moved) end(e, true); }}>
      <span ref={lens} className="rx-ind" aria-hidden="true" style={{ opacity: shown < 0 ? 0 : 1 }}><i /></span>
      {ITEMS.map((it, i) => (
        <Link key={it.href} ref={(el) => { links.current[i] = el; }} href={base + it.href} aria-current={i === activeIdx ? "page" : undefined} className={i === shown ? "on" : ""} draggable={false}
          onClick={(e) => e.preventDefault()} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(i); } }}>
          <NavIcon name={it.icon} /><span>{it.label}</span>
        </Link>
      ))}
    </nav>
  );
}
