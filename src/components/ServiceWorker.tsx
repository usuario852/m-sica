"use client";
import { useEffect } from "react";
/** Registra el service worker y guarda el aviso de instalación de Chrome para el botón "Instalar musica". */
export default function ServiceWorker() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js").catch(() => {});
    // Cambio de cuenta en el mismo teléfono: el servidor desvincula la suscripción si era de otra persona.
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) await fetch(`/api/push?endpoint=${encodeURIComponent(sub.endpoint)}`, { cache: "no-store" });
    })().catch(() => {});
    const keep = (e: Event) => { e.preventDefault(); (window as any).__installPrompt = e; window.dispatchEvent(new Event("musica-installable")); };
    window.addEventListener("beforeinstallprompt", keep);
    return () => window.removeEventListener("beforeinstallprompt", keep);
  }, []);
  return null;
}
