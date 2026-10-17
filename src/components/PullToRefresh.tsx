"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Disc, { BRAND_SLICES } from "./Disc";

const THRESHOLD = 86;

/**
 * Jalar hacia abajo para actualizar, cuando la app está instalada (ahí el navegador no lo ofrece).
 * Nunca bloquea el scroll: solo escucha, y actúa si la página ya estaba arriba del todo.
 */
export default function PullToRefresh() {
  const router = useRouter();
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const start = useRef<number | null>(null);
  const pullRef = useRef(0);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
    if (!standalone) return;
    const onStart = (e: TouchEvent) => {
      if (window.scrollY > 0 || busy || (e.target as HTMLElement)?.closest?.(".fp2, .sheet, [data-no-ptr]")) { start.current = null; return; }
      start.current = e.touches[0].clientY;
    };
    const onMove = (e: TouchEvent) => {
      if (start.current === null) return;
      const dy = e.touches[0].clientY - start.current;
      if (dy <= 0 || window.scrollY > 0) { pullRef.current = 0; setPull(0); return; }
      pullRef.current = Math.min(140, dy * 0.55);
      setPull(pullRef.current);
    };
    const onEnd = () => {
      if (start.current === null) return;
      start.current = null;
      if (pullRef.current >= THRESHOLD * 0.55 + 20) {
        setBusy(true); setPull(64);
        try { navigator.vibrate?.(8); } catch {}
        router.refresh();
        setTimeout(() => { setBusy(false); setPull(0); pullRef.current = 0; }, 900);
      } else { setPull(0); pullRef.current = 0; }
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
  const ready = pull >= THRESHOLD * 0.55 + 20;
  return (
    <div className={`ptr ${busy ? "busy" : ""}`} style={{ transform: `translate(-50%, ${pull - 52}px)` }} role="status" aria-live="polite">
      <span style={{ transform: `rotate(${pull * 4}deg) scale(${ready || busy ? 1 : 0.8})` }}><Disc slices={BRAND_SLICES} size={34} /></span>
      <span className="sr">{busy ? "Actualizando" : ready ? "Suelta para actualizar" : "Jala para actualizar"}</span>
    </div>
  );
}
