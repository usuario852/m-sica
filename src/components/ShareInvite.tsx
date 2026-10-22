"use client";
import { useState } from "react";

/** Copia o manda por WhatsApp la invitación. El código lo ve solo el propietario; el enlace apunta a /register del propio sitio. */
export default function ShareInvite({ code, groupName }: { code: string; groupName: string }) {
  const [state, setState] = useState("");
  const text = () => `Te invito a «${groupName}» en musica: un disco por semana entre nosotros. Crea tu cuenta en ${window.location.origin}/register y usa el código ${code}`;
  async function copy() {
    try { await navigator.clipboard.writeText(text()); setState("Copiado. Pégalo donde quieras."); } catch { setState("No pude copiar; copia el código a mano."); }
  }
  return (
    <div className="stack-s">
      <button type="button" className="btn big" onClick={copy}>Copiar invitación</button>
      <button type="button" className="btn ghost big" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(text())}`, "_blank", "noopener")}>Mandar por WhatsApp</button>
      <p className="hint" role="status" aria-live="polite">{state}</p>
    </div>
  );
}
