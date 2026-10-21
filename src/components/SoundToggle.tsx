"use client";
import { useEffect, useState } from "react";
import { setSound, soundOn, sfx } from "@/lib/sfx";

export default function SoundToggle() {
  const [on, setOn] = useState(true);
  useEffect(() => setOn(soundOn()), []);
  return (
    <div className="stack-s" style={{ padding: "6px 0" }}>
      <label className="row" style={{ minHeight: 44, cursor: "pointer", alignItems: "center" }}>
        <input
          type="checkbox"
          checked={on}
          onChange={(e) => {
            setSound(e.target.checked);
            setOn(e.target.checked);
            if (e.target.checked) sfx.click();
          }}
          style={{ width: 22, height: 22 }}
        />
        <span>
          <strong>Sonidos y vibración háptica</strong>
          <span className="small muted" style={{ display: "block" }}>
            Clics al deslizar la barra y al poner la nota, y el golpe de la revelación.
          </span>
        </span>
      </label>
      {on && (
        <div className="row" style={{ gap: 8, paddingLeft: 30, marginTop: 2 }}>
          <button
            type="button"
            className="btn ghost small"
            onClick={() => sfx.click()}
            style={{ fontSize: "0.78rem", padding: "4px 10px" }}
          >
            🔊 Probar clic
          </button>
          <button
            type="button"
            className="btn ghost small"
            onClick={() => sfx.kick()}
            style={{ fontSize: "0.78rem", padding: "4px 10px" }}
          >
            🥁 Probar golpe
          </button>
        </div>
      )}
    </div>
  );
}
