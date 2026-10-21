"use client";
import { useEffect, useState } from "react";
import Disc, { BRAND_SLICES } from "@/components/Disc";
import { buzz, sfx } from "@/lib/sfx";

type Mode = "hidden" | "android" | "ios" | "other";

/** Instalar musica como app: en Android con el aviso de Chrome; en iPhone, los pasos de Safari. */
export default function InstallApp() {
  const [mode, setMode] = useState<Mode>("hidden");
  const [done, setDone] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem("musica-pwa-dismissed") === "1") {
        setDismissed(true);
        return;
      }
    } catch {}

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

  const handleDismiss = () => {
    buzz(6);
    sfx.click();
    setDismissed(true);
    try {
      localStorage.setItem("musica-pwa-dismissed", "1");
    } catch {}
  };

  if (dismissed || mode === "hidden") return null;
  if (done) return <p className="panel flat small">✓ Listo, Club de Música ya está en tu pantalla de inicio.</p>;

  return (
    <section
      className="install panel stack-s"
      aria-labelledby="install-h"
      style={{
        position: "relative",
        background: "rgba(255, 255, 255, 0.04)",
        border: "1px solid rgba(255, 255, 255, 0.12)",
        borderRadius: 16,
        padding: "16px 20px",
      }}
    >
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Cerrar sugerencia de instalación"
        style={{
          position: "absolute",
          top: 12,
          right: 14,
          background: "transparent",
          border: "none",
          color: "var(--muted)",
          cursor: "pointer",
          fontSize: "1.2rem",
          padding: 4,
          lineHeight: 1,
        }}
      >
        ✕
      </button>

      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: 12,
            background: "#18181b",
            border: "1.5px solid rgba(255, 255, 255, 0.15)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            boxShadow: "0 4px 14px rgba(0, 0, 0, 0.35)",
          }}
          aria-hidden="true"
        >
          <Disc slices={BRAND_SLICES} size={28} />
        </div>
        <div>
          <h2 id="install-h" style={{ fontSize: "1.15rem", margin: 0, fontWeight: 700 }}>
            Instalar Club de Música
          </h2>
          <p className="small muted" style={{ margin: "2px 0 0" }}>
            Ábrela a pantalla completa como una app nativa en tu celular.
          </p>
        </div>
      </div>

      {mode === "android" && (
        <div className="stack-s" style={{ marginTop: 6 }}>
          <p className="small">Queda con su ícono en tu pantalla de inicio y se abre sin barras de navegación.</p>
          <div className="row" style={{ gap: 8, marginTop: 4 }}>
            <button
              type="button"
              className="btn small"
              onClick={async () => {
                sfx.click();
                buzz(10);
                const p = (window as any).__installPrompt;
                if (!p) return;
                p.prompt();
                const r = await p.userChoice.catch(() => null);
                (window as any).__installPrompt = null;
                if (r?.outcome === "accepted") {
                  setDone(true);
                  sfx.celebrate();
                  buzz(20);
                } else {
                  setMode("other");
                }
              }}
            >
              Instalar ahora
            </button>
            <button type="button" className="btn ghost small" onClick={handleDismiss}>
              Ahora no
            </button>
          </div>
        </div>
      )}

      {mode === "ios" && (
        <div className="stack-s" style={{ marginTop: 6 }}>
          <p className="small">
            En Safari: toca el botón Compartir <strong>⎋</strong> (cuadrado con la flecha) y luego <strong>«Agregar a pantalla de inicio ⊞»</strong>.
          </p>
          <div className="row" style={{ marginTop: 4 }}>
            <button type="button" className="btn ghost small" onClick={handleDismiss}>
              Entendido
            </button>
          </div>
        </div>
      )}

      {mode === "other" && (
        <div className="stack-s" style={{ marginTop: 6 }}>
          <p className="small">
            En tu navegador: toca el menú de opciones (⋮) y elige <strong>«Instalar app»</strong> o <strong>«Agregar a la pantalla principal»</strong>.
          </p>
          <div className="row" style={{ marginTop: 4 }}>
            <button type="button" className="btn ghost small" onClick={handleDismiss}>
              Entendido
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
