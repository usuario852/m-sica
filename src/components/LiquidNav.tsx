"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { buzz, sfx } from "@/lib/sfx";

const ITEMS = [
  { href: "", label: "Inicio" },
  { href: "/archive", label: "Archivo" },
  { href: "/ai", label: "Oído" },
  { href: "/members", label: "Grupo" },
];

/**
 * Barra de navegación flotante de vidrio líquido.
 * Permite cambio rápido con toque o deslizamiento horizontal entre pestañas.
 * Permite el scroll vertical nativo sin interrupciones.
 */
export default function LiquidNav({ slug }: { slug: string }) {
  const path = usePathname();
  const router = useRouter();
  const base = `/g/${slug}`;
  const activeIdx = ITEMS.findIndex((it) =>
    it.href === ""
      ? path === base ||
        path.startsWith(`${base}/review`) ||
        path.startsWith(`${base}/pick`) ||
        path.startsWith(`${base}/album`) ||
        path.startsWith(`${base}/reveal`)
      : path.startsWith(base + it.href)
  );

  const navRef = useRef<HTMLElement>(null);
  const lensRef = useRef<HTMLSpanElement>(null);
  const linksRef = useRef<(HTMLAnchorElement | null)[]>([]);

  const [optimisticIdx, setOptimisticIdx] = useState<number | null>(null);
  const [isSliding, setIsSliding] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number>(activeIdx >= 0 ? activeIdx : 0);

  const currentIdx = optimisticIdx !== null ? optimisticIdx : activeIdx;

  // Seguimiento de gestos
  const gestureRef = useRef<{
    startX: number;
    startY: number;
    pointerId: number;
    isDragging: boolean;
    isCanceled: boolean;
    closestIdx: number;
  } | null>(null);

  const cancelClickRef = useRef(false);

  // Posiciona la lente sobre una pestaña o coordenada X personalizada
  const place = useCallback((i: number, customX?: number) => {
    const lens = lensRef.current;
    if (!lens) return;
    if (i < 0 || i >= ITEMS.length) {
      lens.style.opacity = "0";
      return;
    }
    const linkEl = linksRef.current[i];
    if (!linkEl) return;
    const width = linkEl.offsetWidth;
    if (width <= 0) {
      requestAnimationFrame(() => place(i, customX));
      return;
    }
    lens.style.opacity = "1";
    lens.style.width = `${width}px`;
    lens.style.transform = `translateX(${customX !== undefined ? customX : linkEl.offsetLeft}px)`;
  }, []);

  // Actualiza posición cuando cambia activeIdx o ruta
  useEffect(() => {
    setOptimisticIdx(null);
    setIsSliding(false);
    if (activeIdx >= 0) {
      setHoveredIdx(activeIdx);
      requestAnimationFrame(() => place(activeIdx));
    } else if (lensRef.current) {
      lensRef.current.style.opacity = "0";
    }
  }, [activeIdx, place, path]);

  // Reajustar en redimensionamiento de pantalla
  useEffect(() => {
    const onResize = () => {
      const idx = optimisticIdx !== null ? optimisticIdx : activeIdx;
      if (idx >= 0) place(idx);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [activeIdx, optimisticIdx, place]);

  // Manejo de puntero y gestos
  const onPointerDown = (e: React.PointerEvent) => {
    gestureRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      pointerId: e.pointerId,
      isDragging: false,
      isCanceled: false,
      closestIdx: Math.max(0, activeIdx),
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const g = gestureRef.current;
    if (!g || g.isCanceled) return;

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;

    // Detectar intención del gesto
    if (!g.isDragging) {
      // Si el movimiento es vertical (scroll de página), cancelamos el gesto para no interferir con el scroll
      if (Math.abs(dy) > 6 && Math.abs(dy) > Math.abs(dx)) {
        g.isCanceled = true;
        return;
      }
      // Si es un deslizamiento horizontal intencional sobre la barra
      if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        g.isDragging = true;
        setIsSliding(true);
        try {
          navRef.current?.setPointerCapture(e.pointerId);
        } catch {}
      } else {
        return;
      }
    }

    // Mientras se arrastra horizontalmente entre pestañas:
    const nav = navRef.current;
    const first = linksRef.current[0];
    const last = linksRef.current[ITEMS.length - 1];
    if (!nav || !first || !last) return;

    // Buscar pestaña más cercana al dedo
    let closest = 0;
    let minDist = Infinity;
    for (let i = 0; i < ITEMS.length; i++) {
      const linkEl = linksRef.current[i];
      if (!linkEl) continue;
      const rect = linkEl.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      const dist = Math.abs(e.clientX - center);
      if (dist < minDist) {
        minDist = dist;
        closest = i;
      }
    }

    g.closestIdx = closest;
    if (closest !== hoveredIdx) {
      setHoveredIdx(closest);
      sfx.click();
      buzz(4);
    }

    // Ubicar lente siguiendo el dedo acotada a los extremos
    const navRect = nav.getBoundingClientRect();
    const w = linksRef.current[closest]?.offsetWidth || first.offsetWidth;
    let x = e.clientX - navRect.left - w / 2;
    x = Math.max(first.offsetLeft, Math.min(last.offsetLeft, x));
    place(closest, x);
  };

  const endGesture = (cancel = false) => {
    const g = gestureRef.current;
    gestureRef.current = null;
    setIsSliding(false);

    if (!g || !g.isDragging) return;

    try {
      navRef.current?.releasePointerCapture(g.pointerId);
    } catch {}

    // Suprimir el evento click que se emite automáticamente tras pointerup
    cancelClickRef.current = true;
    setTimeout(() => {
      cancelClickRef.current = false;
    }, 80);

    if (cancel) {
      const resetIdx = optimisticIdx !== null ? optimisticIdx : activeIdx;
      if (resetIdx >= 0) place(resetIdx);
      return;
    }

    const targetIdx = g.closestIdx;
    if (targetIdx >= 0 && targetIdx < ITEMS.length) {
      setOptimisticIdx(targetIdx);
      place(targetIdx);
      buzz(8);
      if (targetIdx !== activeIdx) {
        router.push(base + ITEMS[targetIdx].href);
      }
    }
  };

  return (
    <nav
      ref={navRef}
      className={`bottomnav liquid ${isSliding ? "sliding" : ""}`}
      aria-label="Principal"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => endGesture(false)}
      onPointerCancel={() => endGesture(true)}
      onClickCapture={(e) => {
        if (cancelClickRef.current) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      <span ref={lensRef} className="lg-lens" aria-hidden="true" />
      {ITEMS.map((it, i) => (
        <Link
          key={it.href}
          ref={(el) => {
            linksRef.current[i] = el;
          }}
          href={base + it.href}
          aria-current={i === currentIdx ? "page" : undefined}
          onClick={() => {
            setOptimisticIdx(i);
            setHoveredIdx(i);
            place(i);
            sfx.click();
            buzz(6);
          }}
        >
          <span>{it.label}</span>
        </Link>
      ))}
    </nav>
  );
}
