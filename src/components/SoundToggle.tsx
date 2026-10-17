"use client";
import { useEffect, useState } from "react";
import { setSound, soundOn, sfx } from "@/lib/sfx";

export default function SoundToggle() {
  const [on, setOn] = useState(true);
  useEffect(() => setOn(soundOn()), []);
  return (
    <label className="row" style={{ minHeight: 48, cursor: "pointer" }}>
      <input type="checkbox" checked={on} onChange={(e) => { setSound(e.target.checked); setOn(e.target.checked); if (e.target.checked) sfx.click(); }} style={{ width: 24, height: 24 }} />
      <span><strong>Sonidos y vibración</strong><span className="small" style={{ display: "block" }}>Clics al deslizar la barra y al poner la nota, y el golpe de la revelación.</span></span>
    </label>
  );
}
