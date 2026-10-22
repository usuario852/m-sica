"use client";
import { useEffect, useState } from "react";
import { setSound, soundOn, sfx, buzz } from "@/lib/sfx";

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
            const checked = e.target.checked;
            setSound(checked);
            setOn(checked);
            if (checked) {
              sfx.click();
              buzz(10);
            } else {
              buzz(6);
            }
          }}
          style={{ width: 22, height: 22 }}
        />
        <span>
          <strong>Sonidos y vibración háptica</strong>
          <span className="small muted" style={{ display: "block" }}>
            Efectos acústicos sintetizados: clics al deslizar, golpe de revelación y arpegio de victoria.
          </span>
        </span>
      </label>
      {on && (
        <div className="row" style={{ gap: 8, paddingLeft: 30, marginTop: 4, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn ghost small"
            onClick={() => {
              sfx.click();
              buzz(8);
            }}
            style={{ fontSize: "0.78rem", padding: "4px 10px" }}
          >
            🔊 Probar clic
          </button>
          <button
            type="button"
            className="btn ghost small"
            onClick={() => {
              sfx.kick();
              buzz(16);
            }}
            style={{ fontSize: "0.78rem", padding: "4px 10px" }}
          >
            🥁 Probar golpe
          </button>
          <button
            type="button"
            className="btn ghost small"
            onClick={() => {
              sfx.celebrate();
              buzz(20);
            }}
            style={{ fontSize: "0.78rem", padding: "4px 10px" }}
          >
            🎺 Probar victoria
          </button>
          <button
            type="button"
            className="btn ghost small"
            onClick={() => {
              sfx.whoosh();
              buzz(12);
            }}
            style={{ fontSize: "0.78rem", padding: "4px 10px" }}
          >
            💨 Probar barrido
          </button>
        </div>
      )}
    </div>
  );
}
