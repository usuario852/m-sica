"use client";

import { useState } from "react";
import { buzz, sfx } from "@/lib/sfx";

interface ShareAlbumProps {
  slug: string;
  albumId: string;
  albumTitle: string;
  albumArtist: string;
  rating?: number | null;
  cycleId?: string;
}

export default function ShareAlbum({
  slug,
  albumId,
  albumTitle,
  albumArtist,
  rating,
  cycleId,
}: ShareAlbumProps) {
  const [copied, setCopied] = useState(false);

  const getShareUrl = () => {
    if (typeof window !== "undefined") {
      if (cycleId) return `${window.location.origin}/g/${slug}/archive/${cycleId}`;
      return `${window.location.origin}/g/${slug}/album/${albumId}`;
    }
    return "";
  };

  const getShareMessage = () => {
    if (typeof rating === "number") {
      return `🎧 En el Club de Música escuchamos «${albumTitle}» de ${albumArtist} (nota media: ${rating.toFixed(1)}/10 ★). Entra a ver las reseñas y opiniones del grupo: ${getShareUrl()}`;
    }
    return `🎧 Esta semana en el Club de Música escuchamos «${albumTitle}» de ${albumArtist}. Entra a escucharlo y calificarlo aquí: ${getShareUrl()}`;
  };

  const handleCopy = async () => {
    buzz(10);
    sfx.click();
    try {
      await navigator.clipboard.writeText(getShareUrl());
      setCopied(true);
      sfx.celebrate();
      buzz(14);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      // Fallback
    }
  };

  const handleWhatsApp = () => {
    buzz(12);
    sfx.click();
    const url = `https://wa.me/?text=${encodeURIComponent(getShareMessage())}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleNativeShare = async () => {
    buzz(12);
    sfx.click();
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${albumTitle} - ${albumArtist}`,
          text: getShareMessage(),
          url: getShareUrl(),
        });
        return;
      } catch {
        // User cancelled or share failed
      }
    }
    handleCopy();
  };

  return (
    <div
      className="panel flat"
      style={{
        padding: "12px 16px",
        borderRadius: 14,
        background: "rgba(255, 255, 255, 0.04)",
        border: "1px solid rgba(255, 255, 255, 0.09)",
        marginTop: 10,
      }}
    >
      <div className="row" style={{ justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <span style={{ fontSize: "0.85rem", fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>
          <span>💬</span> Compartir con el grupo
        </span>
        {copied && (
          <span style={{ fontSize: "0.8rem", color: "#10b981", fontWeight: 700 }} role="status">
            ✓ ¡Enlace copiado!
          </span>
        )}
      </div>

      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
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
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.007c.106.005.249-.04.39.298.144.347.491 1.2.534 1.287.043.087.072.188.014.304-.058.116-.087.188-.173.289l-.26.304c-.087.086-.177.18-.076.354.101.174.449.741.964 1.201.662.591 1.221.774 1.394.86.174.086.275.072.376-.044.101-.116.433-.506.549-.68.116-.173.231-.145.39-.086s1.011.477 1.184.564.289.13.332.202c.043.073.043.419-.101.824z" />
          </svg>
          Mandar al WhatsApp del Club
        </button>

        <button
          type="button"
          onClick={handleCopy}
          className="btn ghost small"
          style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
          {copied ? "¡Copiado!" : "Copiar enlace"}
        </button>

        {typeof navigator !== "undefined" && "share" in navigator && (
          <button
            type="button"
            onClick={handleNativeShare}
            className="btn ghost small"
            style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="18" cy="5" r="3" />
              <circle cx="6" cy="12" r="3" />
              <circle cx="18" cy="19" r="3" />
              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
              <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
            </svg>
            Más opciones
          </button>
        )}
      </div>
    </div>
  );
}
