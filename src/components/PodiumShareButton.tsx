"use client";

import { useState } from "react";
import { buzz, sfx } from "@/lib/sfx";
import type { ArchiveItem } from "@/lib/domain/archive";

interface PodiumShareButtonProps {
  slug: string;
  gold?: ArchiveItem | null;
  silver?: ArchiveItem | null;
  bronze?: ArchiveItem | null;
}

export default function PodiumShareButton({
  slug,
  gold,
  silver,
  bronze,
}: PodiumShareButtonProps) {
  const [copied, setCopied] = useState(false);

  const fmt = (x: number | null | undefined) =>
    x === null || x === undefined ? "–" : Number.isInteger(x) ? String(x) : x.toFixed(1);

  const getShareText = () => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    let text = "🏆 Salón de la Fama de nuestro Club de Música:\n";
    if (gold) text += `🥇 1.º ${gold.title} de ${gold.artist} (${fmt(gold.mean)}) — De ${gold.pickerName}\n`;
    if (silver) text += `🥈 2.º ${silver.title} de ${silver.artist} (${fmt(silver.mean)}) — De ${silver.pickerName}\n`;
    if (bronze) text += `🥉 3.º ${bronze.title} de ${bronze.artist} (${fmt(bronze.mean)}) — De ${bronze.pickerName}\n`;
    text += `¡Mira todo el ranking completo aquí: ${origin}/g/${slug}/archive?view=rank}!`;
    return text;
  };

  const handleWhatsApp = () => {
    buzz(12);
    sfx.click();
    const url = `https://wa.me/?text=${encodeURIComponent(getShareText())}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleCopy = async () => {
    buzz(8);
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
    <div className="row" style={{ gap: 8, alignItems: "center", justifyContent: "center", flexWrap: "wrap", marginTop: 12 }}>
      <button
        type="button"
        onClick={handleWhatsApp}
        className="btn ghost small"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          fontWeight: 700,
          background: "rgba(37, 211, 102, 0.12)",
          borderColor: "rgba(37, 211, 102, 0.35)",
          color: "#4ade80",
        }}
      >
        <span aria-hidden="true">💬</span> Mandar Top 3 a WhatsApp
      </button>
      <button
        type="button"
        onClick={handleCopy}
        className="btn ghost small"
        style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.82rem" }}
      >
        {copied ? "✓ ¡Copiado!" : "Copiar texto"}
      </button>
    </div>
  );
}
