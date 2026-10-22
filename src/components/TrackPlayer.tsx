"use client";
import { useEffect, useRef, useState } from "react";
import { buzz, sfx } from "@/lib/sfx";

export interface PlayTrack { n: number; title: string; lengthMs: number | null; preview: string | null }
const mmss = (ms: number | null) => (ms ? `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}` : "");

/** Lista de temas con 30 s de muestra de cada uno (Deezer). Con ecualizador animado, barra de avance y háptica. */
export default function TrackPlayer({ tracks }: { tracks: PlayTrack[] }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [cur, setCur] = useState<number | null>(null);
  const [pct, setPct] = useState(0);

  useEffect(() => () => audio.current?.pause(), []);

  function play(t: PlayTrack) {
    if (!t.preview) return;
    if (!audio.current) {
      audio.current = new Audio();
      audio.current.ontimeupdate = () => {
        const a = audio.current!;
        setPct(a.duration ? (a.currentTime / a.duration) * 100 : 0);
      };
      audio.current.onended = () => {
        setCur(null);
        setPct(0);
        buzz(4);
      };
      audio.current.onerror = () => {
        setCur(null);
        setPct(0);
      };
    }
    const a = audio.current;
    if (cur === t.n) {
      a.pause();
      setCur(null);
      sfx.click();
      buzz(4);
      return;
    }
    a.src = t.preview;
    setPct(0);
    sfx.kick();
    buzz(6);
    a.play().then(() => setCur(t.n)).catch(() => setCur(null));
  }

  return (
    <div>
      <ol className="tp">
        {tracks.map((t) => (
          <li
            key={t.n}
            className={cur === t.n ? "on" : ""}
            onClick={t.preview ? () => play(t) : undefined}
            onKeyDown={(e) => {
              if (t.preview && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                play(t);
              }
            }}
            tabIndex={t.preview ? 0 : undefined}
            role={t.preview ? "button" : undefined}
            aria-label={t.preview ? `${cur === t.n ? "Pausar" : "Escuchar muestra de"} ${t.title}` : undefined}
            style={{ cursor: t.preview ? "pointer" : "default" }}
          >
            <span className="tp-n">
              {cur === t.n ? (
                <span className="eq-bars" style={{ height: 12 }} aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
              ) : (
                t.n
              )}
            </span>
            <span className="tp-t">
              {t.title}
              <span className="tp-bar" style={{ width: cur === t.n ? `${pct}%` : 0 }} aria-hidden="true" />
            </span>
            <span className="small tp-len">
              {cur === t.n ? `${Math.round((pct / 100) * 30)}s` : mmss(t.lengthMs)}
            </span>
            {t.preview ? (
              <button
                type="button"
                className="tp-play"
                onClick={(e) => {
                  e.stopPropagation();
                  play(t);
                }}
                aria-label={`${cur === t.n ? "Pausar" : "Escuchar 30 s de"} ${t.title}`}
                aria-pressed={cur === t.n}
              >
                {cur === t.n ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M7 5h3v14H7zM14 5h3v14h-3z" fill="currentColor" />
                  </svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M8 5v14l11-7z" fill="currentColor" />
                  </svg>
                )}
              </button>
            ) : (
              <span className="tp-play off" aria-hidden="true" />
            )}
          </li>
        ))}
      </ol>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "center", marginTop: 8, opacity: 0.75, flexWrap: "wrap", gap: 6 }}>
        <span className="small muted" style={{ fontSize: "0.76rem" }}>
          🎧 Muestras de 30 s cortesía de Deezer
        </span>
        <span className="small muted" style={{ fontSize: "0.76rem" }}>
          Toca cualquier tema para escuchar
        </span>
      </div>
    </div>
  );
}
