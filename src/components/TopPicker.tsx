"use client";
import { useState } from "react";
import { buzz, sfx } from "@/lib/sfx";

/**
 * Tu top de canciones: tocas los temas en el orden que quieras (1, 2, 3…). El tamaño sugerido es un tercio del disco,
 * como en el chat; puedes elegir menos. Para cambiar el orden, usa subir/bajar o toca un tema para quitarlo.
 */
export default function TopPicker({ tracks, initial }: { tracks: string[]; initial: string[] }) {
  const size = Math.max(1, Math.ceil(tracks.length / 3));
  const initialIndices: number[] = [];
  for (const name of initial) {
    const idx = tracks.findIndex((t, i) => t === name && !initialIndices.includes(i));
    if (idx !== -1 && initialIndices.length < size) {
      initialIndices.push(idx);
    }
  }
  const [topIndices, setTopIndices] = useState<number[]>(initialIndices);
  const notify = () => document.dispatchEvent(new Event("musica:review-change"));
  const toggle = (idx: number) => {
    setTimeout(notify, 0);
    setTopIndices((cur) => {
      const isRemoving = cur.includes(idx);
      if (isRemoving) {
        sfx.click();
        buzz(6);
        return cur.filter((x) => x !== idx);
      }
      if (cur.length >= size) return cur;
      const next = [...cur, idx];
      if (next.length === size) {
        sfx.celebrate();
        buzz(14);
      } else {
        sfx.click();
        buzz(8);
      }
      return next;
    });
  };
  const move = (i: number, d: -1 | 1) => {
    sfx.kick();
    buzz(8);
    setTimeout(notify, 0);
    setTopIndices((cur) => { const j = i + d; if (j < 0 || j >= cur.length) return cur; const c = [...cur]; [c[i], c[j]] = [c[j], c[i]]; return c; });
  };
  return (
    <fieldset className="toppick">
      <legend style={{ fontSize: "1.1rem", fontWeight: 700 }}>Tu top</legend>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "center", marginTop: 2, flexWrap: "wrap", gap: 6 }}>
        <p className="small muted" style={{ margin: 0 }}>
          Toca tus temas en orden. Hasta {size} (un tercio del disco); puedes poner menos.
        </p>
        <span
          className="small"
          style={{
            padding: "2px 8px",
            borderRadius: 12,
            fontWeight: 700,
            fontSize: "0.76rem",
            background: topIndices.length === size ? "rgba(16, 185, 129, 0.15)" : "rgba(255, 255, 255, 0.08)",
            color: topIndices.length === size ? "#10b981" : "inherit",
          }}
        >
          {topIndices.length === size ? "✓ Top completo" : `${topIndices.length} de ${size} elegidos`}
        </span>
      </div>
      <input type="hidden" name="top" value={JSON.stringify(topIndices.map((idx) => tracks[idx]))} />
      {topIndices.length > 0 && (
        <ol className="toppick-chosen" aria-label="Tu top en orden">
          {topIndices.map((trackIdx, i) => {
            const t = tracks[trackIdx];
            return (
              <li key={`top-${trackIdx}`}>
                <span className="toppick-rank">{i + 1}</span>
                <span className="grow" style={{ fontWeight: 700, overflowWrap: "anywhere" }}>{t}</span>
                <button type="button" className="toppick-mini" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Subir ${t}`}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg></button>
                <button type="button" className="toppick-mini" onClick={() => move(i, 1)} disabled={i === topIndices.length - 1} aria-label={`Bajar ${t}`}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></button>
                <button type="button" className="toppick-mini" onClick={() => toggle(trackIdx)} aria-label={`Quitar ${t}`}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
              </li>
            );
          })}
        </ol>
      )}
      <ul className="toppick-all">
        {tracks.map((t, i) => {
          const pos = topIndices.indexOf(i);
          return (
            <li key={`track-${i}`}>
              <button type="button" className={`toppick-track ${pos >= 0 ? "on" : ""}`} aria-pressed={pos >= 0} onClick={() => toggle(i)} disabled={pos < 0 && topIndices.length >= size}>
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
