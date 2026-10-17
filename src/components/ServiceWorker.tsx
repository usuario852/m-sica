"use client";
import { useEffect } from "react";
/** Registra el service worker y guarda el aviso de instalación de Chrome para el botón "Instalar musica". */
export default function ServiceWorker() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js").catch(() => {});
    const keep = (e: Event) => { e.preventDefault(); (window as any).__installPrompt = e; window.dispatchEvent(new Event("musica-installable")); };
    window.addEventListener("beforeinstallprompt", keep);
    return () => window.removeEventListener("beforeinstallprompt", keep);
  }, []);
  return null;
}
