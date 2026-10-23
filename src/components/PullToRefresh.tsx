"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Disc, { BRAND_SLICES } from "./Disc";

const FULL = 96; // px de jalón (ya amortiguado) para llenar las cuatro porciones

/**
 * Jalar hacia abajo para actualizar, cuando la app está instalada (ahí el navegador no lo ofrece).
 * Las cuatro porciones del disco se llenan mientras jalas; con las cuatro llenas, al soltar actualiza.
 * Nunca bloquea el scroll: solo escucha, y actúa si la página ya estaba arriba del todo.
 */
export default function PullToRefresh() {
  const router = useRouter();
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const start = useRef<number | null>(null);
  const startX = useRef(0);
  const pullRef = useRef(0);
  const filledRef = useRef(0);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
    if (!standalone) return;
    const onStart = (e: TouchEvent) => {
      // Solo si se empieza a jalar en la mitad de arriba y no sobre la barra, una hoja o algo arrastrable.
      if (window.scrollY > 0 || busy || e.touches[0].clientY > window.innerHeight * 0.5 || document.documentElement.classList.contains("rx-lock")
        || (e.target as HTMLElement)?.closest?.(".fp2, .sheet, .rsheet, .rx-nav, .st, .feed, input, textarea, [data-no-ptr]")) { start.current = null; return; }
      start.current = e.touches[0].clientY; startX.current = e.touches[0].clientX;
    };
    const onMove = (e: TouchEvent) => {
      if (start.current === null) return;
      const dy = e.touches[0].clientY - start.current;
      if (Math.abs(e.touches[0].clientX - startX.current) > Math.abs(dy)) { start.current = null; pullRef.current = 0; setPull(0); return; }
      if (dy <= 0 || window.scrollY > 0) { pullRef.current = 0; setPull(0); return; }
      pullRef.current = Math.min(130, dy * 0.55);
      const n = Math.min(4, Math.floor((pullRef.current / FULL) * 4));
      if (n > filledRef.current) { try { navigator.vibrate?.(6); } catch {} }
      filledRef.current = n;
      setPull(pullRef.current);
    };
    const onEnd = () => {
      if (start.current === null) return;
      start.current = null;
      if (filledRef.current >= 4) {
        setBusy(true); setPull(70);
        router.refresh();
        setTimeout(() => { setBusy(false); setPull(0); pullRef.current = 0; filledRef.current = 0; }, 1000);
      } else { setPull(0); pullRef.current = 0; filledRef.current = 0; }
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    window.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [router, busy]);

  if (pull <= 0 && !busy) return null;
  const n = busy ? 4 : Math.min(4, Math.floor((pull / FULL) * 4));
  return (
    <div className={`ptr ${busy ? "busy" : ""}`} style={{ transform: `translate(-50%, ${pull * 0.6 - 52}px)` }} role="status" aria-live="polite">
      <span><Disc slices={BRAND_SLICES.map((s, i) => ({ ...s, filled: i < n }))} size={34} ink="#f5efe0" hole="#15110f" empty="rgba(255,255,255,.16)" /></span>
      <span className="sr">{busy ? "Actualizando" : n >= 4 ? "Suelta para actualizar" : "Jala para actualizar"}</span>
    </div>
  );
}
