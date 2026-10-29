"use client";
import { useEffect, useState } from "react";
import { buzz, tick } from "@/lib/sfx";
import type { ColorLevel } from "@/lib/scheme";

/** Intensidad del color del disco, elegida por cada persona en su teléfono. */
const KEY = "musica-color";
const LEVELS: [ColorLevel, string][] = [["sin", "Sin color"], ["suave", "Suave"], ["media", "Media"], ["intensa", "Intensa"]];
export function level(): ColorLevel {
  try { const v = document.documentElement.dataset.color; return v === "sin" || v === "suave" || v === "intensa" ? v : "media"; } catch { return "media"; }
}
export default function ColorIntensity() {
  const [v, setV] = useState<ColorLevel>("media");
  useEffect(() => { setV(level()); }, []);
  const set = (x: ColorLevel) => {
    setV(x); tick(1100, 0.03); buzz(5);
    try { localStorage.setItem(KEY, x); } catch { /* sin almacenamiento: vale solo por ahora */ }
    if (x === "media") delete document.documentElement.dataset.color; else document.documentElement.dataset.color = x;
  };
  return (
    <div className="seg3 seg4" role="radiogroup" aria-label="Intensidad del color">
      {LEVELS.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={v === k} onClick={() => set(k)}>{l}</button>)}
    </div>
  );
}
