"use client";
import { useState } from "react";
import { buzz, sfx } from "@/lib/sfx";

/** Copia o manda por WhatsApp la invitación con el código y enlace prellenado. */
export default function ShareInvite({ code, groupName }: { code: string; groupName: string }) {
  const [copied, setCopied] = useState<"all" | "code" | null>(null);

  const getInviteUrl = () => {
    if (typeof window === "undefined") return "";
    return `${window.location.origin}/register?code=${encodeURIComponent(code)}`;
  };

  const getFullText = () => {
    const url = getInviteUrl();
    return `¡Te invito a «${groupName}» en Club de Música! 🎧\nEscuchamos un álbum por semana entre amigos.\nRegístrate directo aquí: ${url}\nO usa el código: ${code}`;
  };

  async function copyAll() {
    sfx.click();
    buzz(12);
    try {
      await navigator.clipboard.writeText(getFullText());
      setCopied("all");
      sfx.celebrate();
      buzz(14);
      setTimeout(() => setCopied(null), 3000);
    } catch {
      setCopied(null);
    }
  }

  async function copyCodeOnly() {
    sfx.click();
    buzz(8);
    try {
      await navigator.clipboard.writeText(code);
      setCopied("code");
      sfx.celebrate();
      buzz(14);
      setTimeout(() => setCopied(null), 3000);
    } catch {
      setCopied(null);
    }
  }

  function shareWhatsApp() {
    sfx.kick();
    buzz(15);
    const waUrl = `https://wa.me/?text=${encodeURIComponent(getFullText())}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="stack-s" style={{ width: "100%", maxWidth: 420 }}>
      <div
        style={{
          display: "flex",
          gap: 8,
          alignItems: "center",
          background: "rgba(255, 255, 255, 0.05)",
          padding: "8px 12px",
          borderRadius: 12,
          border: "1px solid rgba(255, 255, 255, 0.12)",
        }}
      >
        <code
          style={{
            flex: 1,
            fontFamily: "var(--font-mono, monospace)",
            fontSize: "1.25rem",
            fontWeight: 800,
            letterSpacing: "0.15em",
            color: "var(--accent, #3A5BFF)",
          }}
        >
          {code}
        </code>
        <button
          type="button"
          onClick={copyCodeOnly}
          className="btn ghost small"
          style={{ padding: "4px 10px", fontSize: "0.8rem", whiteSpace: "nowrap" }}
          title="Copiar solo el código"
        >
          {copied === "code" ? "✓ Copiado" : "Copiar código"}
        </button>
      </div>

      <div className="row" style={{ gap: 8, marginTop: 4 }}>
        <button
          type="button"
          className="btn big"
          style={{ flex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8 }}
          onClick={copyAll}
        >
          <span>{copied === "all" ? "✓ ¡Enlace copiado!" : "📋 Copiar invitación"}</span>
        </button>

        <button
          type="button"
          className="btn ghost big"
          style={{
            flex: 1,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            borderColor: "rgba(37, 211, 102, 0.4)",
            color: "#25D366",
          }}
          onClick={shareWhatsApp}
          title="Compartir por WhatsApp"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.007c.106.005.249-.04.39.299.144.347.491 1.2.534 1.287.043.087.072.188.014.304-.058.116-.087.188-.173.289l-.26.304c-.087.086-.177.18-.076.354.101.174.449.741.964 1.201.662.591 1.221.774 1.394.86.174.086.275.072.376-.044.101-.116.433-.506.549-.68.116-.173.231-.144.39-.086s1.011.477 1.184.564.289.13.332.202c.045.072.045.419-.099.824z" />
          </svg>
          <span>WhatsApp</span>
        </button>
      </div>

      <p className="hint" role="status" aria-live="polite" style={{ minHeight: "1.2em", margin: "4px 0 0" }}>
        {copied === "all" && "Enlace de invitación copiado. ¡Pégalo a tus amigos!"}
        {copied === "code" && "Código copiado al portapapeles."}
      </p>
    </div>
  );
}
