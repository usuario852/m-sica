"use client";
import Link from "next/link";
import { buzz, sfx } from "@/lib/sfx";

interface StreamingDockProps {
  slug: string;
  isPicker: boolean;
  listening: boolean;
  cycleStatus: string;
  hasReviewed: boolean;
  albumTitle?: string | null;
  albumArtist?: string | null;
  ytmUrl?: string | null;
  altLinks?: Array<{ label: string; url: string }> | null;
}

export function ServiceIcon({ label, url, size = 22 }: { label: string; url: string; size?: number }) {
  const s = `${label} ${url}`.toLowerCase();
  if (s.includes("spotify")) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm4.586 14.424c-.18.295-.563.387-.857.207-2.35-1.435-5.308-1.76-8.792-.963-.335.077-.67-.133-.746-.468-.077-.334.132-.67.467-.746 3.808-.87 7.076-.496 9.72 1.115.295.18.388.563.208.855zm1.226-2.724c-.226.367-.708.482-1.075.257-2.69-1.653-6.79-2.131-9.97-1.165-.413.125-.85-.107-.975-.52-.125-.414.107-.85.52-.975 3.633-1.103 8.147-.568 11.243 1.33.367.224.482.707.257 1.073zm.105-2.835C14.692 8.95 8.575 8.75 5.01 9.833c-.495.15-1.022-.13-1.173-.626-.15-.496.13-1.023.626-1.173 4.093-1.242 10.84-1.01 14.672 1.265.445.264.59.84.327 1.285-.264.445-.84.59-1.285.328z" />
      </svg>
    );
  }
  if (s.includes("apple") || s.includes("itunes")) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.38c.62-.75 1.04-1.8 0.93-2.85-.9.04-1.99.6-2.63 1.35-.56.65-.96 1.7-.84 2.73.99.08 2.01-.51 2.54-1.23z" />
      </svg>
    );
  }
  if (s.includes("bandcamp")) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M0 18.75l7.437-13.5H24l-7.438 13.5H0z" />
      </svg>
    );
  }
  if (s.includes("deezer")) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M6.01 13.33H3.6V18h2.41v-4.67zM8.82 11H6.41v7h2.41v-7zm2.81-2.33H9.22v9.33h2.41V8.67zm2.81 2.33h-2.41v7h2.41v-7zm2.82 2.33h-2.41V18h2.41v-4.67zm2.81-4.66h-2.41v9.33h2.41V8.67zm2.82 4.66h-2.41V18h2.41v-4.67z" />
      </svg>
    );
  }
  // Generic external audio icon
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3" />
    </svg>
  );
}

export default function StreamingDock({
  slug,
  isPicker,
  listening,
  cycleStatus,
  hasReviewed,
  albumTitle,
  albumArtist,
  ytmUrl,
  altLinks,
}: StreamingDockProps) {
  const validAltLinks = (altLinks ?? []).filter((l) => l && l.url && /^https?:\/\//i.test(l.url));
  const effectiveYtmUrl =
    ytmUrl ||
    (albumTitle && albumArtist
      ? `https://music.youtube.com/search?q=${encodeURIComponent(`${albumArtist} ${albumTitle}`)}`
      : null);

  const hasSpotify = validAltLinks.some((l) => `${l.label} ${l.url}`.toLowerCase().includes("spotify"));
  const fallbackSpotifyUrl =
    !hasSpotify && albumTitle && albumArtist
      ? `https://open.spotify.com/search/${encodeURIComponent(`${albumArtist} ${albumTitle}`)}`
      : null;

  return (
    <div style={{ marginTop: 18 }}>
      <div className="cta-dock home-dock" style={{ margin: 0 }}>
        {cycleStatus === "awaiting_album" && isPicker && (
          <Link className="btn big" href={`/g/${slug}/pick`} onClick={() => { sfx.click(); buzz(6); }}>
            Elegir álbum
          </Link>
        )}

        {listening && (
          <Link className="btn big" href={`/g/${slug}/review`} onClick={() => { sfx.click(); buzz(6); }}>
            {hasReviewed ? "Ver o editar mi reseña" : "Escribir mi reseña"}
          </Link>
        )}

        {/* Botón principal de YouTube Music */}
        {effectiveYtmUrl && (
          <a
            className="btn ghost round streaming-btn"
            href={effectiveYtmUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Escuchar en YouTube Music"
            title="Escuchar en YouTube Music"
            onClick={() => { sfx.whoosh(0.3); buzz(8); }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M8 5v14l11-7z" fill="currentColor" />
            </svg>
          </a>
        )}

        {/* Fallback Spotify directo si no está configurado */}
        {fallbackSpotifyUrl && (
          <a
            className="btn ghost round streaming-btn"
            href={fallbackSpotifyUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Buscar en Spotify"
            title="Buscar en Spotify"
            onClick={() => { sfx.whoosh(0.3); buzz(8); }}
          >
            <ServiceIcon label="Spotify" url="https://open.spotify.com" />
          </a>
        )}

        {/* Enlaces alternativos de streaming (Spotify, Apple Music, Bandcamp, etc.) */}
        {validAltLinks.map((l) => (
          <a
            key={l.url}
            className="btn ghost round streaming-btn"
            href={l.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Escuchar en ${l.label || "servicio externo"}`}
            title={l.label || "Escuchar"}
            onClick={() => { sfx.whoosh(0.3); buzz(8); }}
          >
            <ServiceIcon label={l.label || ""} url={l.url} />
          </a>
        ))}
      </div>

      {listening && (
        <details
          style={{
            marginTop: 8,
            fontSize: "0.82rem",
            color: "var(--muted)",
            cursor: "pointer",
            background: "rgba(255, 255, 255, 0.03)",
            padding: "8px 12px",
            borderRadius: 12,
            border: "1px solid rgba(255, 255, 255, 0.06)",
          }}
        >
          <summary
            onClick={() => { sfx.click(); buzz(6); }}
            style={{ fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 6, userSelect: "none" }}
          >
            <span aria-hidden="true">🎧</span> ¿Cómo escucharlo gratis y sin cortes?
          </summary>
          <p style={{ margin: "6px 0 0", lineHeight: 1.5, color: "var(--fg)", fontSize: "0.8rem" }}>
            Si no tienes suscripción de pago en Spotify o Apple Music, toca el botón de reproducción ▶️ arriba: abre <strong>YouTube Music</strong> en web o app donde puedes escuchar el disco completo pista por pista sin costo y en orden.
          </p>
        </details>
      )}
    </div>
  );
}
