"use client";
import { useState } from "react";

/** Copia o comparte el mensaje de invitación. El código lo ve solo el propietario; el enlace apunta a /register del propio sitio. */
export default function ShareInvite({ code, groupName }: { code: string; groupName: string }) {
  const [state, setState] = useState("");
  const text = () => `Te invito al club «${groupName}» en musica. Crea tu cuenta en ${window.location.origin}/register y usa este código de invitación: ${code}`;
  async function copy() {
    try { await navigator.clipboard.writeText(text()); setState("Mensaje copiado"); } catch { setState("No pude copiar; selecciona el código a mano"); }
  }
  return (
    <div className="stack-s">
      <div className="row">
        <button type="button" className="btn small" onClick={copy}>Copiar invitación</button>
        <a className="btn ghost small" href={`https://wa.me/?text=${encodeURIComponent(`Te invito al club «${groupName}» en musica. Código de invitación: ${code}`)}`} target="_blank" rel="noopener noreferrer">Enviar por WhatsApp</a>
      </div>
      <p className="hint" role="status" aria-live="polite">{state}</p>
    </div>
  );
}
