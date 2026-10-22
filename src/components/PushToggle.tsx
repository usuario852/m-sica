"use client";
import { useEffect, useState } from "react";
import { buzz, sfx } from "@/lib/sfx";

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
    sfx.click();
    buzz(8);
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
      sfx.celebrate();
      buzz(14);
      setState("on");
    } catch { setErr("No se pudo activar en este teléfono. Prueba de nuevo."); setState("off"); }
  }
  async function turnOff() {
    sfx.click();
    buzz(6);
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

  const [testSent, setTestSent] = useState(false);

  async function testNotification() {
    sfx.click();
    buzz(8);
    try {
      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.ready;
        reg.showNotification("🎧 Club de Música", {
          body: "¡Tu teléfono está listo! Te avisaremos si te falta entregar tu reseña antes del sábado.",
          icon: "/icon-192.png",
          badge: "/icon-192.png",
        } as any);
      } else {
        new Notification("🎧 Club de Música", {
          body: "¡Tu teléfono está listo! Te avisaremos si te falta entregar tu reseña antes del sábado.",
        });
      }
      sfx.celebrate();
      buzz(12);
      setTestSent(true);
      setTimeout(() => setTestSent(false), 3000);
    } catch {
      // Fallback
    }
  }

  const note = state === "ios-install" ? "En iPhone funciona con la app instalada: Compartir, Agregar a inicio, y ábrela desde ahí."
    : state === "denied" ? "Este teléfono bloqueó los avisos de musica. Actívalos en los ajustes del navegador para este sitio."
    : state === "unsupported" ? "Este navegador no permite avisos."
    : "Un aviso el día antes de la revelación si todavía no entregaste tu reseña.";
  const disabled = state === "loading" || state === "busy" || state === "unsupported" || state === "ios-install" || state === "denied";

  return (
    <div className="stack-s" style={{ padding: "6px 0" }}>
      <label className="row" style={{ minHeight: 44, cursor: disabled ? "default" : "pointer", alignItems: "center" }}>
        <input type="checkbox" checked={state === "on"} disabled={disabled} onChange={(e) => (e.target.checked ? turnOn() : turnOff())} style={{ width: 22, height: 22 }} />
        <span><strong>Avisarme si me falta entregar</strong><span className="small muted" style={{ display: "block" }}>{err || note}</span></span>
      </label>
      {state === "on" && (
        <div className="row" style={{ gap: 8, paddingLeft: 30, marginTop: 2, alignItems: "center" }}>
          <button
            type="button"
            className="btn ghost small"
            onClick={testNotification}
            style={{ fontSize: "0.78rem", padding: "4px 10px" }}
          >
            🔔 Enviar aviso de prueba
          </button>
          {testSent && (
            <span style={{ fontSize: "0.78rem", color: "#10b981", fontWeight: 700 }} role="status">
              ✓ Enviado
            </span>
          )}
        </div>
      )}
    </div>
  );
}
