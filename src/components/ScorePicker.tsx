"use client";
import { useState } from "react";

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** Nota del 1 al 10 en medios puntos: número enorme, − y + para afinar y una barra para llegar rápido. */
export default function ScorePicker({ initial }: { initial: number | null }) {
  const [n, setN] = useState<number | null>(initial);
  const set = (v: number) => setN(Math.min(10, Math.max(1, Math.round(v * 2) / 2)));
  return (
    <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
      <legend style={{ fontWeight: 700, fontSize: "1.1rem" }}>Tu nota</legend>
      <input type="hidden" name="rating" value={n ?? ""} />
      <div className="score-pick">
        <button type="button" className="step-btn" aria-label="Bajar medio punto" onClick={() => set((n ?? 7) - 0.5)}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14" /></svg>
        </button>
        <output className="big-num" aria-live="polite" aria-label={n === null ? "Sin nota todavía" : `Nota ${fmt(n)} de 10`} style={{ fontSize: n !== null && !Number.isInteger(n) ? "clamp(5rem, 26vw, 8.5rem)" : undefined }}>
          {n === null ? "?" : fmt(n)}
        </output>
        <button type="button" className="step-btn solid" aria-label="Subir medio punto" onClick={() => set((n ?? 6.5) + 0.5)}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        </button>
      </div>
      <label className="sr" htmlFor="rating-range">Nota del 1 al 10</label>
      <input id="rating-range" className="range" type="range" min={1} max={10} step={0.5} value={n ?? 5.5} onChange={(e) => set(Number(e.target.value))} />
    </fieldset>
  );
}
