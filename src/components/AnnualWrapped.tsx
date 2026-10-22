"use client";
import { useEffect, useRef, useState } from "react";
import type { ClubYear } from "@/lib/domain/clubYear";
import styles from "./AnnualWrapped.module.css";
import { wrappedCardPng, downloadBlob } from "@/lib/wrappedPng";
import { yearHighlights } from "@/lib/domain/yearHighlights";

type Slide = { kicker: string; heading: string; detail: string; cover?: string | null; accent?: string };
export default function AnnualWrapped({ data }: { data: ClubYear }) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const closeRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const slides: Slide[] = [
    { kicker: `MÚSICA · ${data.year}`, heading: "Así sonó nuestro año.", detail: `${data.albums} discos. ${data.reviews} reseñas. ${data.members} voces.` },
    ...yearHighlights(data).map(item => ({ kicker: item.kicker, heading: item.heading, detail: item.detail, cover: item.cover, accent: item.accent })),
    { kicker: "EL ARCHIVO SIGUE", heading: "Lo mejor fue escucharlo juntos.", detail: "Volvamos a discutirlo el próximo año." },
  ];
  const last = slides.length - 1;
  const next = () => setIndex(i => Math.min(last, i + 1));
  const previous = () => setIndex(i => Math.max(0, i - 1));
  const close = () => setOpen(false);
  const [paused, setPaused] = useState(true);
  const [duration, setDuration] = useState(9000);
  const [shareStatus, setShareStatus] = useState("");
  const shareScene = async () => {
    // Explicit user action only. Share a text summary, not private review text or secret notes.
    const text = `${slide.kicker}\n${slide.heading}\n${slide.detail}\n— Música`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `Música · Wrapped ${data.year}`, text });
        setShareStatus("");
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setShareStatus("Escena copiada");
      } else {
        setShareStatus("Compartir no disponible en este navegador");
      }
    } catch (error) {
      // Canceling the system share sheet is not an error.
      if ((error as Error)?.name !== "AbortError") setShareStatus("No se pudo compartir");
    }
  };
  const [exporting, setExporting] = useState(false);
  const [cardFormat, setCardFormat] = useState<"story" | "square">("story");
  const downloadCard = async () => {
    if (exporting) return;
    setExporting(true);
    setShareStatus("Preparando imagen…");
    try {
      const png = await wrappedCardPng({ ...slide, year: data.year }, cardFormat);
      downloadBlob(png, `musica-wrapped-${data.year}-${index + 1}-${cardFormat}.png`);
      setShareStatus("Tarjeta PNG guardada");
    } catch {
      setShareStatus("No se pudo generar la imagen en este dispositivo");
    } finally {
      setExporting(false);
    }
  };
  useEffect(() => {
    if (!open || paused || index === last) return;
    const timer = window.setTimeout(() => setIndex(i => Math.min(last, i + 1)), duration);
    return () => window.clearTimeout(timer);
  }, [open, paused, index, last, duration]);
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") previous();
      if (e.key === "Tab") {
        const buttons = Array.from(document.querySelectorAll<HTMLElement>(`[data-annual-wrapped] button:not(:disabled), [data-annual-wrapped] select:not(:disabled)`));
        const first = buttons[0], lastButton = buttons[buttons.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastButton?.focus(); }
        else if (!e.shiftKey && document.activeElement === lastButton) { e.preventDefault(); first?.focus(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener("keydown", onKey); triggerRef.current?.focus(); };
  }, [open, last]);
  if (data.albums === 0) return null;
  const slide = slides[index];
  return <>
    <button ref={triggerRef} type="button" className="btn" onClick={() => { setIndex(0); setShareStatus(""); setOpen(true); }}>Vivir el Wrapped {data.year} ↗</button>
    {open && <div data-annual-wrapped className={styles.overlay} role="dialog" aria-modal="true" aria-label={`Wrapped del club ${data.year}`}
      onTouchStart={e => { const t = e.touches[0]; touchStart.current = { x: t.clientX, y: t.clientY }; }}
      onTouchEnd={e => { if (!touchStart.current) return; const t = e.changedTouches[0]; const dx = t.clientX - touchStart.current.x; const dy = t.clientY - touchStart.current.y; touchStart.current = null; if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.4) dx < 0 ? next() : previous(); }}>
      <div className={styles.progress} aria-label={`Escena ${index + 1} de ${slides.length}`}>{slides.map((_, i) => <span key={i} className={i <= index ? styles.filled : ""} />)}</div>
      <button ref={closeRef} className={styles.close} type="button" onClick={close} aria-label="Cerrar Wrapped">✕</button>
      <div key={index} className={styles.scene} style={{ ["--scene-accent" as string]: /^#[0-9a-fA-F]{3,8}$/.test(slide.accent || "") ? slide.accent : "#e8a8bc" }} aria-live="polite" aria-atomic="true">
        {slide.cover && <img className={styles.cover} src={slide.cover} alt={`Portada de ${slide.heading}`} />}
        <p className={styles.kicker}>{slide.kicker}</p><h2>{slide.heading}</h2><p className={styles.detail}>{slide.detail}</p>
      </div>
      <div className={styles.playback} aria-label="Reproducción del Wrapped">
        <button type="button" onClick={() => setPaused(p => !p)} aria-pressed={!paused}>{paused ? "Reproducir automáticamente" : "Pausar"}</button>
        <label>Ritmo <select aria-label="Duración por escena" value={duration} onChange={e => setDuration(Number(e.target.value))}><option value={6000}>Rápido</option><option value={9000}>Normal</option><option value={14000}>Pausado</option></select></label>
      </div>
      <div className={styles.controls}><button type="button" onClick={shareScene} aria-label="Compartir texto de esta escena">Compartir escena</button><label>Formato <select aria-label="Formato de tarjeta" value={cardFormat} disabled={exporting} onChange={e => setCardFormat(e.target.value as "story" | "square")}><option value="story">Historia 9:16</option><option value="square">Cuadrado 1:1</option></select></label><button type="button" onClick={downloadCard} disabled={exporting} aria-label="Descargar tarjeta PNG de esta escena">{exporting ? "Generando…" : "Guardar PNG"}</button><button type="button" onClick={previous} disabled={index === 0}>Anterior</button><span>{index + 1} / {slides.length}</span><button type="button" onClick={() => index === last ? close() : next()}>{index === last ? "Terminar" : "Siguiente"}</button></div>
      {shareStatus && <p role="status" className={styles.detail}>{shareStatus}</p>}
    </div>}
  </>;
}
