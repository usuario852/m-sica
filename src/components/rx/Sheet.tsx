"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { Ic } from "./Ic";

/** Hoja que sube desde abajo. Se cierra tocando afuera, con la X, con Escape o arrastrándola hacia abajo. */
export default function Sheet({ open, onClose, label, children, tall }: { open: boolean; onClose: () => void; label: string; children: ReactNode; tall?: boolean }) {
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; dy: number } | null>(null);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  const start = (y: number) => { if ((panel.current?.scrollTop ?? 0) <= 0) drag.current = { y, dy: 0 }; };
  const move = (y: number) => {
    const d = drag.current; if (!d || !panel.current) return;
    d.dy = Math.max(0, y - d.y);
    panel.current.style.transform = `translateY(${d.dy}px)`; panel.current.style.transition = "none";
  };
  const end = () => {
    const d = drag.current; drag.current = null; if (!d || !panel.current) return;
    panel.current.style.transition = "transform .25s ease";
    if (d.dy > 90) onClose(); else panel.current.style.transform = "";
  };
  return (
    <div className="rsheet">
      <div className="scrim" onClick={onClose} />
      <div ref={panel} className={`rpanel${tall ? " tall" : ""}`} role="dialog" aria-modal="true" aria-label={label}
        onTouchStart={(e) => start(e.touches[0].clientY)} onTouchMove={(e) => move(e.touches[0].clientY)} onTouchEnd={end}>
        <button className="shx press" type="button" onClick={onClose} aria-label="Cerrar"><Ic.x /></button>
        <div className="grab" />
        {children}
      </div>
    </div>
  );
}
