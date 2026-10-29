"use client";
import { useEffect, useState } from "react";
import { buzz, tick } from "@/lib/sfx";

/** Intensidad del color del disco, elegida por cada persona en su teléfono (Media o Intensa). */
const KEY = "musica-color";
export function intense(): boolean {
  try { return document.documentElement.dataset.color === "intensa"; } catch { return false; }
}
export default function ColorIntensity() {
  const [v, setV] = useState<"media" | "intensa">("media");
  useEffect(() => { setV(document.documentElement.dataset.color === "intensa" ? "intensa" : "media"); }, []);
  const set = (x: "media" | "intensa") => {
    setV(x); tick(1100, 0.03); buzz(5);
    try { localStorage.setItem(KEY, x); } catch { /* sin almacenamiento: vale solo por ahora */ }
    if (x === "intensa") document.documentElement.dataset.color = "intensa"; else delete document.documentElement.dataset.color;
  };
  return (
    <div className="seg3" role="radiogroup" aria-label="Intensidad del color">
      {(["media", "intensa"] as const).map((k) => <button key={k} type="button" role="radio" aria-checked={v === k} onClick={() => set(k)}>{k === "media" ? "Media" : "Intensa"}</button>)}
    </div>
  );
}
