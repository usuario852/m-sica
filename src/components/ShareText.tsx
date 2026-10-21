"use client";
import { useState } from "react";
import { buzz, sfx } from "@/lib/sfx";

/** Texto listo para mandar: copiar o abrir WhatsApp con el mensaje. */
export default function ShareText({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    sfx.click();
    buzz(8);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      sfx.celebrate();
      buzz(14);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      // Fallback
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    }
  };

  const handleWhatsApp = () => {
    sfx.whoosh(0.3);
    buzz(10);
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="stack-s">
      <p className="panel flat" style={{ whiteSpace: "pre-wrap", margin: 0, fontSize: "0.95rem", lineHeight: 1.5 }}>
        {text}
      </p>
      <div className="row" style={{ gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <button
          type="button"
          className="btn"
          onClick={handleWhatsApp}
          style={{
            background: "#25D366",
            color: "#053d1b",
            fontWeight: 800,
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.007c.106.005.249-.04.39.298.144.347.491 1.2.534 1.287.043.087.072.188.014.304-.058.116-.087.188-.173.289l-.26.304c-.087.086-.177.18-.076.354.101.174.449.741.964 1.201.662.591 1.221.774 1.394.86.174.086.275.072.376-.044.101-.116.433-.506.549-.68.116-.173.231-.145.39-.086s1.011.477 1.184.564.289.13.332.202c.043.073.043.419-.101.824z" />
          </svg>
          Mandar a WhatsApp
        </button>
        <button
          type="button"
          className="btn ghost"
          onClick={handleCopy}
          style={{
            background: copied ? "rgba(16, 185, 129, 0.18)" : undefined,
            color: copied ? "#10b981" : undefined,
            borderColor: copied ? "#10b981" : undefined,
          }}
        >
          {copied ? "✓ Copiado" : "📋 Copiar texto"}
        </button>
      </div>
      {copied && (
        <p className="hint" role="status" style={{ color: "#10b981", margin: "2px 0 0", fontWeight: 700 }}>
          ✓ Copiado al portapapeles. Listo para pegar en el grupo.
        </p>
      )}
    </div>
  );
}
