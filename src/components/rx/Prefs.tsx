"use client";
import { useEffect, useState } from "react";
import Rajao, { FACES, defaultFace, type Face } from "./Rajao";
import { myFace, setMyFace } from "./Bits";
import { getMotion, type Motion } from "./Living";
import { buzz, tick } from "@/lib/sfx";
import { talk } from "./Boil";
import { CARRIERS, CarrierArt, getCarrier, setCarrier, type CarrierKind } from "./Carrier";

/** Elegir la cara de tu Rajao (se guarda en este teléfono). */
export function FacePicker({ userId, color }: { userId: string; color: string }) {
  const [face, setFace] = useState<Face>(defaultFace(userId));
  useEffect(() => setFace(myFace(userId)), [userId]);
  return (
    <div>
      <div className="pf-rj" id="pf-rj"><Rajao face={face} label={color} className="bounce" key={face} /></div>
      <div className="faces" role="radiogroup" aria-label="La cara de tu Rajao">
        {FACES.map(([k, l]) => (
          <button key={k} type="button" role="radio" aria-checked={face === k} className="press" onClick={() => { setFace(k); setMyFace(k); tick(900, 0.05); buzz(6); setTimeout(() => talk(document.getElementById("pf-rj"), 700), 50); }}>
            <Rajao face={k} label={color} /><span>{l}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Cuánto se mueve el fondo: suave, normal o fiesta. */
export function MotionPicker() {
  const [m, setM] = useState<Motion>("normal");
  useEffect(() => setM(getMotion()), []);
  const set = (v: Motion) => { setM(v); try { localStorage.setItem("musica-motion", v); } catch {} window.dispatchEvent(new Event("rx-motion")); tick(1100, 0.03); buzz(5); };
  return (
    <div className="optg" role="radiogroup" aria-label="Movimiento del fondo">
      {([["suave", "Suave"], ["normal", "Normal"], ["fiesta", "Fiesta"]] as const).map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={m === k} aria-pressed={m === k} onClick={() => set(k)}>{l}</button>)}
    </div>
  );
}

/** Elegir el objeto que sale de la funda en Semana. */
export function CarrierPicker({ color }: { color: string }) {
  const [k, setK] = useState<CarrierKind>("vinilo");
  useEffect(() => setK(getCarrier()), []);
  return (
    <div className="carriers" role="radiogroup" aria-label="Qué sale de la funda">
      {CARRIERS.map(([v, l]) => (
        <button key={v} type="button" role="radio" aria-checked={k === v} className="press" onClick={() => { setK(v); setCarrier(v); tick(1000, 0.04); buzz(6); }}>
          <span className="cv-prev"><CarrierArt kind={v} label={color} spin={k === v} /></span>{l}
        </button>
      ))}
    </div>
  );
}
