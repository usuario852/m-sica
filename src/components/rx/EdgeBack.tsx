"use client";
import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

/**
 * Volver deslizando desde el borde izquierdo, como cualquier app de iPhone. En la app instalada de iPhone no existe
 * el gesto del sistema, así que lo damos nosotros: la pantalla sigue al dedo y, si la sueltas pasada la mitad
 * (o con un tirón rápido), vuelve a la pantalla anterior (la misma que el botón «‹» de arriba).
 * En Android el sistema ya tiene su gesto de atrás; en el navegador también. Solo se activa donde hay a dónde volver.
 */
export default function EdgeBack() {
  const router = useRouter();
  const path = usePathname();
  // Llegó la pantalla anterior: se coloca en su sitio sin animación (la que se fue ya salió por la derecha).
  useEffect(() => {
    const p = document.querySelector<HTMLElement>(".rx-page");
    if (p && p.style.transform) { p.style.transition = "none"; p.style.transform = ""; p.style.boxShadow = ""; }
  }, [path]);
  const st = useRef<{ x0: number; y0: number; t0: number; on: boolean; dx: number; href: string } | null>(null);
  useEffect(() => {
    const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const standalone = (navigator as any).standalone === true || matchMedia("(display-mode: standalone)").matches;
    if (!ios || !standalone) return;
    const page = () => document.querySelector<HTMLElement>(".rx-page");
    const reset = (animate: boolean) => {
      const p = page(); if (!p) return;
      p.style.transition = animate ? "transform .3s cubic-bezier(.2,.8,.2,1)" : "none";
      p.style.transform = "";
      p.style.boxShadow = "";
    };
    const start = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t.clientX > 22 || document.documentElement.classList.contains("rx-lock")) return;
      if ((e.target as HTMLElement)?.closest?.(".rsheet, .st, .feed, .rx-nav, input, textarea")) return;
      const back = document.querySelector<HTMLAnchorElement>(".rx-page .topbar a.back, .rx-page a.back");
      if (!back) return;
      st.current = { x0: t.clientX, y0: t.clientY, t0: performance.now(), on: false, dx: 0, href: back.href };
    };
    const move = (e: TouchEvent) => {
      const s = st.current; if (!s) return;
      const t = e.touches[0];
      const dx = t.clientX - s.x0, dy = t.clientY - s.y0;
      if (!s.on) {
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { st.current = null; return; }
        if (dx < 10) return;
        s.on = true;
      }
      e.preventDefault();
      s.dx = Math.max(0, dx);
      const p = page(); if (!p) return;
      p.style.transition = "none";
      p.style.transform = `translate3d(${s.dx}px,0,0)`;
      p.style.boxShadow = "-14px 0 30px -10px rgba(0,0,0,.35)";
    };
    const end = () => {
      const s = st.current; st.current = null;
      if (!s || !s.on) return;
      const v = s.dx / Math.max(1, performance.now() - s.t0);
      if (s.dx > innerWidth * 0.4 || (v > 0.6 && s.dx > 60)) {
        const p = page();
        if (p) { p.style.transition = "transform .22s ease-out"; p.style.transform = `translate3d(${innerWidth}px,0,0)`; }
        try { navigator.vibrate?.(8); } catch {}
        setTimeout(() => {
          const u = new URL(s.href);
          router.push(u.pathname + u.search);
          setTimeout(() => reset(false), 4000); // por si no llega (sin red)
        }, 180);
      } else reset(true);
    };
    addEventListener("touchstart", start, { passive: true });
    addEventListener("touchmove", move, { passive: false });
    addEventListener("touchend", end, { passive: true });
    addEventListener("touchcancel", () => { st.current = null; reset(true); }, { passive: true });
    return () => {
      removeEventListener("touchstart", start);
      removeEventListener("touchmove", move);
      removeEventListener("touchend", end);
    };
  }, [router]);
  return null;
}
