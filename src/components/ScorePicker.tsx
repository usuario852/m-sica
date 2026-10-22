"use client";
import { useEffect, useRef, useState } from "react";
import { buzz, sfx } from "@/lib/sfx";

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const VALUES = Array.from({ length: 19 }, (_, i) => 1 + i / 2);
const caption = (v: number) => v >= 9.5 ? "Obra maestra para ti" : v >= 8.5 ? "De los que se quedan" : v >= 7 ? "Bueno, lo volverías a poner" : v >= 5.5 ? "Ahí nomás" : v >= 4 ? "No te llegó" : "Lo sufriste";

const mood = (v: number | null) => {
  if (v === null) return { color: "var(--fg)", tag: "Sin nota", badgeBg: "rgba(255,255,255,0.08)" };
  if (v >= 9.5) return { color: "#10b981", tag: "💎 Obra Maestra", badgeBg: "rgba(16, 185, 129, 0.16)" };
  if (v >= 8.5) return { color: "#38bdf8", tag: "🔥 Destacado", badgeBg: "rgba(56, 189, 248, 0.16)" };
  if (v >= 7.0) return { color: "#818cf8", tag: "👍 Recomendable", badgeBg: "rgba(129, 140, 248, 0.16)" };
  if (v >= 5.5) return { color: "#fbbf24", tag: "😐 Pasable", badgeBg: "rgba(251, 191, 36, 0.16)" };
  if (v >= 4.0) return { color: "#fb923c", tag: "⚠️ Flojo", badgeBg: "rgba(251, 146, 60, 0.16)" };
  return { color: "#f87171", tag: "🛑 Decepción", badgeBg: "rgba(248, 113, 113, 0.16)" };
};

/**
 * La regla: deslizas a los lados como el dial de una radio y la aguja marca la nota (1 a 10, de medio en medio punto).
 * Cada medio punto hace clic. Debajo hay un control accesible (teclado y lectores de pantalla) que va sincronizado.
 */
export default function ScorePicker({ initial, color = "#3A5BFF" }: { initial: number | null; color?: string }) {
  const [n, setN] = useState<number | null>(initial);
  const ruler = useRef<HTMLDivElement>(null);
  const settingFromCode = useRef(false);
  const lastRead = useRef<number | null>(initial);
  const currentMood = mood(n);

  const announce = () => { if (typeof document !== "undefined") document.dispatchEvent(new Event("musica:review-change")); };
  const scrollTo = (v: number, smooth: boolean) => {
    const r = ruler.current; if (!r) return;
    const tk = r.children[VALUES.indexOf(v)] as HTMLElement | undefined; if (!tk) return;
    settingFromCode.current = true;
    r.scrollTo({ left: tk.offsetLeft + tk.offsetWidth / 2 - r.clientWidth / 2, behavior: smooth ? "smooth" : "auto" });
    setTimeout(() => (settingFromCode.current = false), smooth ? 400 : 60);
  };
  useEffect(() => { scrollTo(initial ?? 5.5, false); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onScroll = () => {
    const r = ruler.current; if (!r || settingFromCode.current) return;
    const mid = r.scrollLeft + r.clientWidth / 2;
    let best = 0, bd = Infinity;
    Array.from(r.children).forEach((el, i) => { const e = el as HTMLElement; const d = Math.abs(e.offsetLeft + e.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = i; } });
    const v = VALUES[best];
    if (v !== lastRead.current) { lastRead.current = v; setN(v); announce(); sfx.click(); buzz(4); }
  };
  const set = (v: number) => {
    const c = Math.min(10, Math.max(1, Math.round(v * 2) / 2));
    lastRead.current = c;
    setN(c);
    scrollTo(c, true);
    if (c === 10) {
      sfx.celebrate();
      buzz(14);
    } else {
      sfx.click();
      buzz(8);
    }
    announce();
  };

  return (
    <fieldset className="ruler-pick" style={{ border: 0, padding: 0, margin: 0, ["--me" as string]: color }}>
      <legend style={{ fontWeight: 700, fontSize: "1.1rem" }}>Tu nota</legend>
      <input type="hidden" name="rating" value={n ?? ""} />
      <div className="row" style={{ alignItems: "center", justifyContent: "center", gap: 10, marginTop: 4 }}>
        <output
          className="big-num rp-num"
          aria-live="polite"
          aria-label={n === null ? "Sin nota todavía" : `Nota ${fmt(n)} de 10`}
          style={{
            color: currentMood.color,
            transition: "color 180ms ease, transform 120ms ease",
            textShadow: n !== null && n >= 9 ? `0 0 24px ${currentMood.color}40` : "none",
          }}
        >
          {n === null ? "?" : fmt(n)}
        </output>
        {n !== null && (
          <span
            style={{
              padding: "4px 10px",
              borderRadius: 20,
              fontSize: "0.82rem",
              fontWeight: 800,
              background: currentMood.badgeBg,
              color: currentMood.color,
              border: `1px solid ${currentMood.color}40`,
              transition: "all 180ms ease",
            }}
          >
            {currentMood.tag}
          </span>
        )}
      </div>
      <p className="rp-cap">{n === null ? "Desliza la regla para poner tu nota" : caption(n)}</p>
      <div className="rp-wrap" aria-hidden="true">
        <div ref={ruler} className="rp-ruler" onScroll={() => requestAnimationFrame(onScroll)}>
          {VALUES.map((v) => (
            <button key={v} type="button" tabIndex={-1} className={`rp-tk ${Number.isInteger(v) ? "full" : ""} ${n === v ? "near" : ""}`} onClick={() => set(v)}>
              <i /><span>{Number.isInteger(v) ? v : ""}</span>
            </button>
          ))}
        </div>
        <span className="rp-needle" />
      </div>
      <div className="row" style={{ gap: 6, justifyContent: "center", marginTop: 10, flexWrap: "wrap" }}>
        {[
          { v: 3, label: "👎 3", tip: "Mala" },
          { v: 5, label: "😐 5", tip: "Regular" },
          { v: 7, label: "👍 7", tip: "Buena" },
          { v: 8.5, label: "🔥 8.5", tip: "Excelente" },
          { v: 10, label: "⭐ 10", tip: "Joya" },
        ].map((p) => (
          <button
            key={p.v}
            type="button"
            className="btn ghost small"
            onClick={() => set(p.v)}
            title={`Nota ${p.v}: ${p.tip}`}
            aria-label={`Calificar con ${p.v} (${p.tip})`}
            style={{
              padding: "4px 10px",
              fontSize: "0.82rem",
              fontWeight: 700,
              borderRadius: 16,
              background: n === p.v ? "var(--fg)" : "color-mix(in srgb, var(--fg) 8%, transparent)",
              color: n === p.v ? "var(--p, var(--bg))" : "var(--fg)",
              borderColor: n === p.v ? "var(--fg)" : "color-mix(in srgb, var(--fg) 15%, transparent)",
              transition: "transform 140ms ease, background 160ms",
              transform: n === p.v ? "scale(1.06)" : "scale(1)",
            }}
          >
            {p.label}
          </button>
        ))}
      </div>
      <label className="sr" htmlFor="rating-range">Nota del 1 al 10</label>
      <input id="rating-range" className="sr" type="range" min={1} max={10} step={0.5} value={n ?? 5.5} onChange={(e) => set(Number(e.target.value))} />
    </fieldset>
  );
}
