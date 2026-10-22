"use client";
import { useEffect, useState } from "react";

const b64 = (s: string) => { const p = "=".repeat((4 - (s.length % 4)) % 4); const raw = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(raw, (c) => c.charCodeAt(0)); };

/** "Avisarme si me falta entregar": suscribe este teléfono a los avisos (en iPhone, solo con la app instalada). */
export default function PushToggle() {
  const [state, setState] = useState<"loading" | "off" | "on" | "busy" | "unsupported" | "ios-install" | "denied">("loading");
  const [err, setErr] = useState("");
  useEffect(() => {
    (async () => {
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
      const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) { setState(ios && !standalone ? "ios-install" : "unsupported"); return; }
      if (Notification.permission === "denied") { setState("denied"); return; }
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (!sub) { setState("off"); return; }
      const r = await fetch(`/api/push?endpoint=${encodeURIComponent(sub.endpoint)}`);
      const json = await r.json();
      setState(r.ok && json.subscribed ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  async function turnOn() {
    setState("busy"); setErr("");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return; }
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
      await navigator.serviceWorker.ready;
      const { key } = await fetch("/api/push").then((r) => r.json());
      // Reutilizar la suscripción del navegador: otro usuario pudo iniciar sesión en el mismo dispositivo.
      // El servidor reasigna el endpoint solo después de que la nueva cuenta active los avisos.
      const sub = (await reg.pushManager.getSubscription())
        ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) }));
      const r = await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
      if (!r.ok) throw new Error();
      setState("on");
    } catch { setErr("No se pudo activar en este teléfono. Prueba de nuevo."); setState("off"); }
  }
  async function turnOff() {
    setState("busy");
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        // Primero el servidor: si falla, el teléfono sigue suscrito y la pantalla lo dice (no se finge "desactivado").
        const r = await fetch("/api/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
        if (!r.ok) throw new Error("server");
        await sub.unsubscribe();
      }
      setState("off");
    } catch {
      setErr("No pude desactivar los avisos. Revisa tu conexión e inténtalo de nuevo.");
      setState("on");
    }
  }

  const note = state === "ios-install" ? "En iPhone funciona con la app instalada: Compartir, Agregar a inicio, y ábrela desde ahí."
    : state === "denied" ? "Este teléfono bloqueó los avisos de musica. Actívalos en los ajustes del navegador para este sitio."
    : state === "unsupported" ? "Este navegador no permite avisos."
    : "Un aviso el día antes de la revelación si todavía no entregaste tu reseña.";
  const disabled = state === "loading" || state === "busy" || state === "unsupported" || state === "ios-install" || state === "denied";
  return (
    <label className="row" style={{ minHeight: 48, cursor: disabled ? "default" : "pointer" }}>
      <input type="checkbox" checked={state === "on"} disabled={disabled} onChange={(e) => (e.target.checked ? turnOn() : turnOff())} style={{ width: 24, height: 24 }} />
      <span><strong>Avisarme si me falta entregar</strong><span className="small" style={{ display: "block" }}>{err || note}</span></span>
    </label>
  );
}
