"use client";

import { useState } from "react";
import { buzz, sfx } from "@/lib/sfx";

interface DuelShareButtonProps {
  aName: string;
  bName: string;
  shared: number;
  avgGap: number | null;
  clash?: { title: string; ra: number; rb: number; qa: string; qb: string } | null;
  closest?: { title: string; ra: number; rb: number } | null;
}

export default function DuelShareButton({
  aName,
  bName,
  shared,
  avgGap,
  clash,
  closest,
}: DuelShareButtonProps) {
  const [copied, setCopied] = useState(false);

  const getShareText = () => {
    let msg = `⚔️ Duelo del Club de Música: ${aName} vs ${bName}!\n🎧 Discos en común: ${shared} (brecha media: ${avgGap !== null ? (Number.isInteger(avgGap) ? String(avgGap) : avgGap.toFixed(1)) : "–"} pts)`;
    if (clash && clash.ra !== clash.rb) {
      msg += `\n💥 Donde más chocaron: «${clash.title}»\n• ${aName} (${clash.ra}): “${clash.qa}”\n• ${bName} (${clash.rb}): “${clash.qb}”`;
    }
    if (closest) {
      msg += `\n🤝 Donde más coincidieron: «${closest.title}» (${closest.ra} y ${closest.rb})`;
    }
    return msg;
  };

  const handleWhatsApp = () => {
    buzz(12);
    sfx.click();
    const url = `https://wa.me/?text=${encodeURIComponent(getShareText())}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleCopy = async () => {
    buzz(10);
    sfx.click();
    try {
      await navigator.clipboard.writeText(getShareText());
      setCopied(true);
      sfx.celebrate();
      buzz(14);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      // Fallback
    }
  };

  return (
    <div className="row" style={{ gap: 8, alignItems: "center", marginTop: 8, flexWrap: "wrap" }}>
      <button
        type="button"
        onClick={handleWhatsApp}
        className="btn small"
        style={{
          background: "#25D366",
          color: "#053d1b",
          fontWeight: 800,
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          fontSize: "0.82rem",
          padding: "5px 12px",
        }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.007c.106.005.249-.04.39.298.144.347.491 1.2.534 1.287.043.087.072.188.014.304-.058.116-.087.188-.173.289l-.26.304c-.087.086-.177.18-.076.354.101.174.449.741.964 1.201.662.591 1.221.774 1.394.86.174.086.275.072.376-.044.101-.116.433-.506.549-.68.116-.173.231-.145.39-.086s1.011.477 1.184.564.289.13.332.202c.043.073.043.419-.101.824z" />
        </svg>
        Mandar duelo a WhatsApp
      </button>

      <button
        type="button"
        onClick={handleCopy}
        className="btn ghost small"
        style={{ fontSize: "0.82rem", padding: "5px 12px" }}
      >
        {copied ? "✓ Copiado" : "Copiar texto"}
      </button>
    </div>
  );
}
