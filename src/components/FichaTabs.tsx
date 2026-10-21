"use client";
import { useEffect, useRef, useState } from "react";
import { buzz, sfx } from "@/lib/sfx";

/** Dos pestañas (Temas / La historia) que se deslizan; la elegida queda en la dirección para volver a ella. */
export default function FichaTabs({ initial, labels, panes }: { initial: number; labels: [string, string]; panes: React.ReactNode[] }) {
  const [i, setI] = useState(initial);
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const u = new URL(window.location.href);
    if (i === 1) u.searchParams.set("tab", "historia"); else u.searchParams.delete("tab");
    window.history.replaceState(window.history.state, "", u.toString());
  }, [i]);
  const go = (n: number) => {
    if (n === i) return;
    setI(n);
    sfx.click();
    buzz(8);
    const top = bar.current ? bar.current.getBoundingClientRect().top + window.scrollY - 70 : 0;
    if (window.scrollY > top) window.scrollTo({ top, behavior: "smooth" });
  };
  return (
    <div className="ftabs">
      <div ref={bar} className="ftabs-bar" role="tablist" aria-label="Partes de la ficha">
        <span className={`ftabs-ind ${i === 1 ? "r" : ""}`} aria-hidden="true" />
        {labels.map((l, k) => (
          <button key={l} type="button" role="tab" id={`ftab-${k}`} aria-selected={i === k} aria-controls={`fpane-${k}`} className={i === k ? "on" : ""} onClick={() => go(k)}>{l}</button>
        ))}
      </div>
      <div className="ftabs-panes">
        {panes.map((p, k) => (
          <section key={k} id={`fpane-${k}`} role="tabpanel" aria-labelledby={`ftab-${k}`} hidden={i !== k} className="ftabs-pane">{p}</section>
        ))}
      </div>
    </div>
  );
}
