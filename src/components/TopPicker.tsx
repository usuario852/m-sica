"use client";
import { useState } from "react";

/**
 * Tu top de canciones: tocas los temas en el orden que quieras (1, 2, 3…). El tamaño sugerido es un tercio del disco,
 * como en el chat; puedes elegir menos. Para cambiar el orden, usa subir/bajar o toca un tema para quitarlo.
 */
export default function TopPicker({ tracks, initial }: { tracks: string[]; initial: string[] }) {
  const size = Math.max(1, Math.ceil(tracks.length / 3));
  const [top, setTop] = useState<string[]>(initial.filter((t) => tracks.includes(t)).slice(0, size));
  const toggle = (t: string) => setTop((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : cur.length >= size ? cur : [...cur, t]));
  const move = (i: number, d: -1 | 1) => setTop((cur) => { const j = i + d; if (j < 0 || j >= cur.length) return cur; const c = [...cur]; [c[i], c[j]] = [c[j], c[i]]; return c; });
  return (
    <fieldset className="toppick">
      <legend style={{ fontSize: "1.1rem", fontWeight: 700 }}>Tu top</legend>
      <p className="small" style={{ marginTop: 2 }}>Toca tus temas en orden. Hasta {size} (un tercio del disco); puedes poner menos.</p>
      <input type="hidden" name="top" value={JSON.stringify(top)} />
      {top.length > 0 && (
        <ol className="toppick-chosen" aria-label="Tu top en orden">
          {top.map((t, i) => (
            <li key={t}>
              <span className="toppick-rank">{i + 1}</span>
              <span className="grow" style={{ fontWeight: 700, overflowWrap: "anywhere" }}>{t}</span>
              <button type="button" className="toppick-mini" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Subir ${t}`}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg></button>
              <button type="button" className="toppick-mini" onClick={() => move(i, 1)} disabled={i === top.length - 1} aria-label={`Bajar ${t}`}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></button>
              <button type="button" className="toppick-mini" onClick={() => toggle(t)} aria-label={`Quitar ${t}`}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
            </li>
          ))}
        </ol>
      )}
      <ul className="toppick-all">
        {tracks.map((t, i) => {
          const pos = top.indexOf(t);
          return (
            <li key={t + i}>
              <button type="button" className={`toppick-track ${pos >= 0 ? "on" : ""}`} aria-pressed={pos >= 0} onClick={() => toggle(t)} disabled={pos < 0 && top.length >= size}>
                <span className="toppick-n">{pos >= 0 ? pos + 1 : i + 1}</span>
                <span className="grow" style={{ textAlign: "left", overflowWrap: "anywhere" }}>{t}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
