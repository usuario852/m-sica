"use client";
import { useEffect, useRef, useState } from "react";

type Status = "idle" | "saving" | "saved" | "error";

/** Mantiene los borradores en la BD del club, no en localStorage compartible entre cuentas. */
export default function ReviewAutoSave({ slug, cycleId, enabled }: { slug: string; cycleId: string; enabled: boolean }) {
  const root = useRef<HTMLSpanElement>(null);
  const [status, setStatus] = useState<Status>("idle");
  useEffect(() => {
    if (!enabled) return;
    const form = root.current?.closest("form");
    if (!form) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;
    let serial = 0;
    const send = async () => {
      if (stopped) return;
      const token = ++serial;
      const fields = new FormData(form);
      setStatus("saving");
      try {
        const res = await fetch("/api/review/autosave", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slug, cycleId, body: fields.get("body"), rating: fields.get("rating"), quote: fields.get("quote"), top: fields.get("top") }),
        });
        if (!res.ok) throw new Error("No se pudo guardar");
        if (!stopped && token === serial) setStatus("saved");
      } catch { if (!stopped && token === serial) setStatus("error"); }
    };
    const queue = () => {
      if (stopped) return;
      setStatus("idle");
      if (timer) clearTimeout(timer);
      timer = setTimeout(send, 1100);
    };
    const onSubmit = () => { stopped = true; if (timer) clearTimeout(timer); };
    form.addEventListener("input", queue);
    form.addEventListener("change", queue);
    // El dial y el selector de canciones usan campos hidden controlados por React.
    const onCustom = () => { if (form.isConnected) queue(); };
    document.addEventListener("musica:review-change", onCustom);
    form.addEventListener("submit", onSubmit);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      form.removeEventListener("input", queue);
      form.removeEventListener("change", queue);
      form.removeEventListener("submit", onSubmit);
      document.removeEventListener("musica:review-change", onCustom);
    };
  }, [slug, cycleId, enabled]);
  if (!enabled) return null;
  return <span ref={root} className="small muted" style={{ fontWeight: 500 }} role="status" aria-live="polite">
    {status === "saving" ? "Guardando borrador…" : status === "saved" ? "Borrador guardado automáticamente" : status === "error" ? "No se guardó. Comprueba tu conexión y usa «Guardar ahora»." : "Tu borrador se guarda automáticamente al escribir."}
  </span>;
}
