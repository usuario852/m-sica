"use client";
import { useState } from "react";

/** Texto listo para mandar: copiar o abrir WhatsApp con el mensaje. */
export default function ShareText({ text }: { text: string }) {
  const [ok, setOk] = useState("");
  return (
    <div className="stack-s">
      <p className="panel flat" style={{ whiteSpace: "pre-wrap", margin: 0 }}>{text}</p>
      <div className="row">
        <button type="button" className="btn" onClick={async () => { try { await navigator.clipboard.writeText(text); setOk("Copiado."); } catch { setOk("No pude copiar."); } }}>Copiar</button>
        <button type="button" className="btn ghost" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener")}>Abrir WhatsApp</button>
      </div>
      <p className="hint" role="status">{ok}</p>
    </div>
  );
}
