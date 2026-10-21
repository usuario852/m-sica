"use client";
import { useState } from "react";
import { PEOPLE_PALETTE } from "@/lib/people";
import Disc from "./Disc";
import { buzz, sfx } from "@/lib/sfx";
import PendingButton from "./PendingButton";

/** Elige tu color: vista previa en vivo, colores de otras personas del grupo bloqueados con su nombre. */
export default function ColorPicker({ current, name, taken }: { current: string; name: string; taken: Record<string, string> }) {
  const [sel, setSel] = useState(current.toLowerCase());
  const p = PEOPLE_PALETTE.find((x) => x.c.toLowerCase() === sel) ?? { c: current, on: "#FFFFFF", name: "Tu color actual" };
  return (
    <div className="stack">
      <div className="color-preview" style={{ background: p.c, color: p.on }}>
        <div>
          <p style={{ fontWeight: 800, fontSize: "2rem", letterSpacing: "-0.04em", lineHeight: 1 }}>Te toca, {name}</p>
          <p style={{ fontWeight: 600, marginTop: 6 }}>{p.name}. Así se ve tu semana.</p>
        </div>
        <Disc slices={[{ color: p.c, filled: true }, { color: p.on, filled: false }, { color: p.on, filled: false }, { color: p.on, filled: false }]} size={64} ink={p.on} hole={p.c} stroke={4} holeR={14} />
      </div>
      <div role="radiogroup" aria-label="Colores" className="swatches">
        {PEOPLE_PALETTE.map((c) => {
          const who = taken[c.c.toLowerCase()];
          const on = sel === c.c.toLowerCase();
          return (
            <label key={c.c} className={`swatch ${on ? "on" : ""} ${who ? "off" : ""}`} style={{ background: c.c, color: c.on }}>
              <input
                type="radio"
                name="color"
                value={c.c}
                checked={on}
                disabled={!!who}
                onChange={() => {
                  setSel(c.c.toLowerCase());
                  sfx.click();
                  buzz(8);
                }}
                className="sr"
                aria-label={`${c.name}${who ? `, lo tiene ${who}` : ""}`}
              />
              <span style={{ fontWeight: 800, fontSize: "1.25rem" }}>Aa</span>
              <span style={{ fontWeight: 700, fontSize: "0.75rem" }}>{who ?? (on ? "Tuyo" : "")}</span>
            </label>
          );
        })}
      </div>
      <PendingButton className="btn big" pendingText="Guardando color..." onClick={() => { buzz(12); sfx.kick(); }} style={{ background: p.c, color: p.on }}>
        Usar {p.name.toLowerCase()}
      </PendingButton>
    </div>
  );
}
