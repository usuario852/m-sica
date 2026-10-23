"use client";
import { useEffect, useRef, useState } from "react";
import { Ic } from "./Ic";
import { buzz, tick } from "@/lib/sfx";

const SVC = [["spotify", "Spotify", "#1ED760"], ["apple", "Apple Music", "#FA2D48"], ["ytm", "YouTube Music", "#FF0033"]] as const;
type Svc = (typeof SVC)[number][0];
const KEY = "musica-svc";

function urlFor(k: Svc, title: string, artist: string, ytm: string | null) {
  const q = encodeURIComponent(`${title} ${artist}`);
  if (k === "spotify") return `https://open.spotify.com/search/${q}/albums`;
  if (k === "apple") return `https://music.apple.com/search?term=${q}`;
  return ytm || `https://music.youtube.com/search?q=${q}`;
}

/**
 * «Escuchar»: la primera vez pregunta en qué app escuchas; luego abre esa directo.
 * Mantén presionado para cambiar de app.
 */
export default function Listen({ title, artist, ytm }: { title: string; artist: string; ytm: string | null }) {
  const [svc, setSvc] = useState<Svc | null>(null);
  const [open, setOpen] = useState(false);
  const lp = useRef<ReturnType<typeof setTimeout> | null>(null);
  const long = useRef(false);
  useEffect(() => { try { const v = localStorage.getItem(KEY); if (v === "spotify" || v === "apple" || v === "ytm") setSvc(v); } catch {} }, []);
  const name = svc ? SVC.find((s) => s[0] === svc)![1] : null;
  const choose = (k: Svc) => { try { localStorage.setItem(KEY, k); } catch {} setSvc(k); setTimeout(() => setOpen(false), 150); };
  const down = () => { long.current = false; lp.current = setTimeout(() => { long.current = true; buzz(15); setOpen(true); }, 520); };
  const up = () => { if (lp.current) clearTimeout(lp.current); };
  const inner = <>
    <Ic.headph />
    <span><b>Escuchar</b><small>{name ? `en ${name} · mantén para cambiar` : "elige tu app"}</small></span>
  </>;
  return (
    <>
      {svc ? (
        <a className="glass press" href={urlFor(svc, title, artist, ytm)} target="_blank" rel="noopener noreferrer"
          onPointerDown={down} onPointerUp={up} onPointerLeave={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()}
          onClick={(e) => { if (long.current) { e.preventDefault(); return; } tick(900, 0.04); buzz(6); }}>{inner}</a>
      ) : (
        <button type="button" className="glass press" onClick={() => setOpen(true)}>{inner}</button>
      )}
      {open && (
        <div className="rsheet">
          <div className="scrim" onClick={() => setOpen(false)} />
          <div className="rpanel" role="dialog" aria-label="Escuchar">
            <button className="shx press" onClick={() => setOpen(false)} aria-label="Cerrar"><Ic.x /></button>
            <div className="grab" />
            <span className="eyebrow">Escuchar</span>
            <h3 className="gh disp">{title}</h3>
            <p className="muted" style={{ margin: 0 }}>Abre el disco en tu app. La próxima vez abre directo; mantén presionado el botón para cambiarla.</p>
            <div className="svcs">
              {SVC.map(([k, n, c]) => (
                <a key={k} className={`svc press ${k === svc ? "on" : ""}`} href={urlFor(k, title, artist, ytm)} target="_blank" rel="noopener noreferrer" onClick={() => choose(k)}>
                  <span className="dotc" style={{ background: c }} /><b>{n}</b>{k === svc && <small>la que usas</small>}<Ic.chev />
                </a>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
