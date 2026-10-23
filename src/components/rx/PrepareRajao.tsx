"use client";
import { useState } from "react";

/** Botón del admin para dejar listo todo lo que El Rajao escribe de los discos pasados. */
export default function PrepareRajao({ slug }: { slug: string }) {
  const [state, setState] = useState<"idle" | "busy" | "ok" | "err">("idle");
  const [msg, setMsg] = useState("");
  const [first, setFirst] = useState(true);
  const run = async () => {
    setState("busy"); setMsg("El Rajao está leyendo el archivo. Puede tardar hasta 5 minutos; deja esta pantalla abierta.");
    try {
      const r = await fetch("/api/rajao/prepare", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, research: first }) });
      const j = await r.json().catch(() => null);
      if (!r.ok) { setState("err"); setMsg(j?.error ?? "No se pudo ahora. Prueba en un rato."); return; }
      setFirst(false); setState("ok");
      setMsg(j.pending > 0 ? `Listo: ${j.done.join(", ")}. Quedan ${j.pending} fichas investigándose; tócalo otra vez para avanzar (o se terminan solas al navegar).` : `Listo: ${j.done.join(", ")}. Todo preparado.`);
    } catch { setState("err"); setMsg("Se cortó la conexión. Vuelve a tocarlo: sigue donde quedó."); }
  };
  return (
    <div className="setrow col">
      <span>Preparar el archivo con El Rajao</span>
      <span className="muted" style={{ fontSize: 13 }}>Caras de cada uno, apodos, resumen del club, quién toca qué, historia de las canciones y fichas con citas. Cuesta menos de USD 1.</span>
      <button className="act press" type="button" onClick={run} disabled={state === "busy"}>{state === "busy" ? "Preparando…" : first ? "Preparar todo" : "Seguir preparando"}</button>
      {msg && <span className={state === "err" ? "rflash err" : "muted"} role="status" style={{ fontSize: 13 }}>{msg}</span>}
    </div>
  );
}
