"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Disc, { type Slice } from "./Disc";
import { Cover } from "./ui";
import CoverMorph from "./CoverMorph";
import { buzz, sfx } from "@/lib/sfx";

interface HomeVinylPlayerProps {
  slug: string;
  albumId: string | null;
  albumTitle: string | null;
  albumArtist: string | null;
  coverUrl: string | null;
  pickerAvatarColor: string;
  pickerName: string;
  isPicker: boolean;
  slices: Slice[];
  submittedCount: number;
  totalCount: number;
  previewUrl: string | null;
  previewTrackTitle: string | null;
}

export default function HomeVinylPlayer({
  slug,
  albumId,
  albumTitle,
  coverUrl,
  pickerAvatarColor,
  pickerName,
  isPicker,
  slices,
  submittedCount,
  totalCount,
  previewUrl,
  previewTrackTitle,
}: HomeVinylPlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const togglePlay = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!previewUrl) return;

    if (!audioRef.current) {
      audioRef.current = new Audio(previewUrl);
      audioRef.current.ontimeupdate = () => {
        const a = audioRef.current;
        if (a && a.duration) {
          setProgressPct((a.currentTime / a.duration) * 100);
        }
      };
      audioRef.current.onended = () => {
        setIsPlaying(false);
        setProgressPct(0);
        buzz(4);
      };
      audioRef.current.onerror = () => {
        setIsPlaying(false);
        setProgressPct(0);
        setErrorMsg("No se pudo cargar la muestra de audio en este momento.");
        setTimeout(() => setErrorMsg(null), 3500);
      };
    }

    const a = audioRef.current;
    if (isPlaying) {
      a.pause();
      setIsPlaying(false);
      sfx.click();
      buzz(4);
    } else {
      sfx.kick();
      buzz(8);
      a.play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          setIsPlaying(false);
          setErrorMsg("La muestra de audio no pudo reproducirse.");
          setTimeout(() => setErrorMsg(null), 3500);
        });
    }
  };

  return (
    <div className="sleeve-stage">
      {/* Disco de vinilo que asoma detrás de la funda */}
      <div
        className={`vinyl ${isPlaying ? "playing" : ""}`}
        aria-hidden={slices.length === 0}
        onClick={(e) => {
          if (previewUrl) {
            togglePlay(e);
          } else {
            sfx.whoosh(0.3);
            buzz(6);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (previewUrl) {
              togglePlay(e as any);
            } else {
              sfx.whoosh(0.3);
              buzz(6);
            }
          }
        }}
        role="button"
        tabIndex={0}
        aria-label={
          previewUrl
            ? isPlaying
              ? `Pausar muestra de ${previewTrackTitle || albumTitle}`
              : `Reproducir muestra de 30 s de ${previewTrackTitle || albumTitle}`
            : `Disco de vinilo de ${albumTitle || "la semana"}`
        }
        style={{ cursor: "pointer" }}
      >
        <div>
          {slices.length > 0 ? (
            <Disc
              slices={slices}
              size="100%"
              ink="#15110F"
              hole={pickerAvatarColor}
              empty="rgba(255,255,255,.12)"
              stroke={3}
              holeR={7}
              label={`${submittedCount} de ${totalCount} reseñas entregadas`}
            />
          ) : (
            <Disc
              slices={[{ color: pickerAvatarColor, filled: true }]}
              size="100%"
              ink="#15110F"
              hole={pickerAvatarColor}
              stroke={3}
              holeR={7}
            />
          )}

          {/* Indicador de audio en el centro del vinilo si hay preview */}
          {previewUrl && (
            <div className={`vinyl-play-center ${isPlaying ? "on" : ""}`} aria-hidden="true">
              {isPlaying ? (
                <div className="eq-bars">
                  <span />
                  <span />
                  <span />
                </div>
              ) : (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M8 5v14l11-7z" />
                </svg>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Funda del disco */}
      {albumId ? (
        <CoverMorph name={`cover-${albumId}`}>
          <Link
            className="sleeve"
            href={`/g/${slug}/album/${albumId}`}
            aria-label={`Lista de canciones y ficha de ${albumTitle}`}
          >
            <Cover url={coverUrl} title={albumTitle ?? ""} priority />
            {previewUrl && (
              <button
                type="button"
                className={`sleeve-preview-btn ${isPlaying ? "playing" : ""}`}
                onClick={togglePlay}
                aria-label={isPlaying ? "Pausar muestra de 30 s" : "Escuchar muestra de 30 s"}
                title={previewTrackTitle ? `Escuchar muestra: ${previewTrackTitle}` : "Muestra de 30 s"}
              >
                {isPlaying ? (
                  <>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                    </svg>
                    <span>Pausar</span>
                  </>
                ) : (
                  <>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                    <span>Muestra 30s</span>
                  </>
                )}
                {isPlaying && (
                  <span
                    className="sleeve-preview-progress"
                    style={{ width: `${progressPct}%` }}
                    aria-hidden="true"
                  />
                )}
              </button>
            )}
          </Link>
        </CoverMorph>
      ) : (
        <div className="sleeve">
          <div
            className="cover-ph"
            style={{
              aspectRatio: "1",
              height: "100%",
              border: 0,
              background: "var(--p-soft)",
              color: "var(--fg)",
            }}
          >
            <span>{isPicker ? "Tu disco va aquí" : `${pickerName} está eligiendo`}</span>
          </div>
        </div>
      )}
      {errorMsg && (
        <div style={{ position: "absolute", bottom: -36, left: 0, right: 0, zIndex: 10 }}>
          <p className="flash e" style={{ margin: 0, fontSize: "0.82rem", textAlign: "center" }}>
            {errorMsg}
          </p>
        </div>
      )}
    </div>
  );
}
