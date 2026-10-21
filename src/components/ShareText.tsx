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
          style={{ background: "#25D366", color: "#053d1b", fontWeight: 700 }}
        >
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
