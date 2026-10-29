"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Rajao, { type Face } from "./Rajao";
import { Ic } from "./Ic";
import { buzz } from "@/lib/sfx";
import Brand from "./Brand";
import { ytmSearch } from "@/lib/links";

/** Su top numerado, completo, cada tema con su botón para escucharlo en YouTube Music. */
function Top({ top, artist }: { top: string[]; artist?: string }) {
  if (!top.length) return null;
  return (
    <div className="rv-top">
      <p>Su top</p>
      <ol>{top.map((t, i) => (
        <li key={t + i}><span className="num">{i + 1}</span><b>{t}</b><a className="press" href={ytmSearch(t, artist)} target="_blank" rel="noopener noreferrer" aria-label={`Escuchar ${t}`}><Brand k="ytm" size={16} /><Ic.play /></a></li>
      ))}</ol>
    </div>
  );
}

/**
 * Reseña en un disco pasado: se ven 4 líneas y, al tocar «Leer reseña completa», sube una hoja con todo el texto
 * (sin resumir ni recortar), la nota y su top. Se cierra deslizando hacia abajo, con la X o tocando afuera.
 */
export default function ReviewCard({ name, me, face, color, rating, body, top, late, artist, children }: {
  name: string; me: boolean; face: Face; color: string; rating: string; body: string; top: string[]; late?: boolean; artist?: string; children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [host, setHost] = useState<Element | null>(null);
  const [dy, setDy] = useState(0);
  const [y0, setY0] = useState<number | null>(null);
  useEffect(() => { setHost(document.querySelector(".rx-scope") ?? document.querySelector(".rx")); }, []);
  useEffect(() => {
    if (!open) return;
    document.documentElement.classList.add("rx-lock");
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", k);
    return () => { document.documentElement.classList.remove("rx-lock"); window.removeEventListener("keydown", k); };
  }, [open]);
  const long = body.length > 240 || body.split("\n").length > 4;
  return (
    <article className="rv2 glass">
      <header>
        <Rajao face={face} label={color} />
        <b>{name}{me ? " · tú" : ""}{late ? <small> · llegó después</small> : null}</b>
        <span className="disp num">{rating}</span>
      </header>
      <Top top={top} artist={artist} />
      <p className="rv2-body">{body}</p>
      {long && <button type="button" className="rv2-more" onClick={() => { setOpen(true); setDy(0); buzz(6); }}>Leer reseña completa</button>}
      {children}
      {open && host && createPortal(
        <div className="rsheet rv-sheet" role="dialog" aria-modal="true" aria-label={`Reseña de ${name}`}>
          <div className="scrim" onClick={() => setOpen(false)} />
          <div className="rpanel tall" style={dy ? { transform: `translateY(${dy}px)`, transition: "none" } : undefined}>
            <div className="rv-grab" onPointerDown={(e) => { setY0(e.clientY); (e.target as Element).setPointerCapture?.(e.pointerId); }}
              onPointerMove={(e) => { if (y0 !== null) setDy(Math.max(0, e.clientY - y0)); }}
              onPointerUp={() => { if (dy > 110) setOpen(false); setY0(null); setDy(0); }} onPointerCancel={() => { setY0(null); setDy(0); }}>
              <span className="handle" aria-hidden="true" />
              <div className="rv-h">
                <Rajao face={face} label={color} />
                <div><b>{name}</b><span>{top.length ? `${top.length} ${top.length === 1 ? "tema" : "temas"} en su top` : "sin top"}</span></div>
                <span className="disp num">{rating}</span>
                <button className="rj-x press" type="button" onClick={() => setOpen(false)} aria-label="Cerrar"><Ic.x /></button>
              </div>
            </div>
            <div className="rv-full"><Top top={top} artist={artist} />{body}</div>
          </div>
        </div>, host)}
    </article>
  );
}
