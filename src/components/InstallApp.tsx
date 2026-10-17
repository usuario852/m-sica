"use client";
import { useEffect, useState } from "react";

type Mode = "hidden" | "android" | "ios" | "other";

/** Instalar musica como app: en Android con el aviso de Chrome; en iPhone, los pasos de Safari. */
export default function InstallApp() {
  const [mode, setMode] = useState<Mode>("hidden");
  const [done, setDone] = useState(false);
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
    if (standalone) return;
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua);
    const pick = () => setMode((window as any).__installPrompt ? "android" : ios ? "ios" : /Android/.test(ua) ? "other" : "hidden");
    pick();
    window.addEventListener("musica-installable", pick);
    const installed = () => { setDone(true); setMode("hidden"); };
    window.addEventListener("appinstalled", installed);
    return () => { window.removeEventListener("musica-installable", pick); window.removeEventListener("appinstalled", installed); };
  }, []);
  if (done) return <p className="panel flat small">Listo, musica ya está en tu pantalla de inicio.</p>;
  if (mode === "hidden") return null;
  return (
    <section className="install panel stack-s" aria-labelledby="install-h">
      <h2 id="install-h" style={{ fontSize: "1.3rem" }}>Tenla como app</h2>
      {mode === "android" && (
        <>
          <p className="small">Queda con su ícono en tu celular, se abre a pantalla completa y puedes jalar hacia abajo para actualizar.</p>
          <button type="button" className="btn" onClick={async () => { const p = (window as any).__installPrompt; if (!p) return; p.prompt(); const r = await p.userChoice.catch(() => null); (window as any).__installPrompt = null; if (r?.outcome === "accepted") setDone(true); else setMode("other"); }}>Instalar musica</button>
        </>
      )}
      {mode === "other" && <p className="small">En Chrome: toca el menú de tres puntos arriba a la derecha y elige «Instalar app» o «Agregar a la pantalla principal».</p>}
      {mode === "ios" && <p className="small">En Safari: toca el botón Compartir (el cuadrado con la flecha) y elige «Agregar a pantalla de inicio».</p>}
    </section>
  );
}
