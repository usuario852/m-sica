"use client";
import { useEffect, useState } from "react";

/** El objeto que sale de la funda en Semana. Cada uno elige el suyo (se guarda en su teléfono). */
export type CarrierKind = "vinilo" | "vinilo-color" | "cd" | "cassette" | "minidisc" | "walkman";
export const CARRIERS: [CarrierKind, string][] = [["vinilo", "Vinilo"], ["vinilo-color", "Vinilo de color"], ["cd", "CD"], ["cassette", "Cassette"], ["minidisc", "Minidisc"], ["walkman", "Walkman"]];
const KEY = "musica-carrier";

export function getCarrier(): CarrierKind {
  try { const v = localStorage.getItem(KEY); if (CARRIERS.some(([k]) => k === v)) return v as CarrierKind; } catch {}
  return "vinilo";
}
export function setCarrier(k: CarrierKind) { try { localStorage.setItem(KEY, k); } catch {} window.dispatchEvent(new Event("rx-carrier")); }
export function useCarrier(): CarrierKind {
  const [k, setK] = useState<CarrierKind>("vinilo");
  useEffect(() => { const on = () => setK(getCarrier()); on(); window.addEventListener("rx-carrier", on); return () => window.removeEventListener("rx-carrier", on); }, []);
  return k;
}

/** Dibujo del objeto. `label` es el color de la portada; `spin` lo hace girar. */
export function CarrierArt({ kind, label, spin = true }: { kind: CarrierKind; label: string; spin?: boolean }) {
  if (kind === "vinilo") return <div className={`rvinyl ${spin ? "spin" : ""}`} style={{ ["--label" as string]: label }} />;
  if (kind === "vinilo-color") return <div className={`rvinyl colored ${spin ? "spin" : ""}`} style={{ ["--label" as string]: label }} />;
  if (kind === "cd") return <div className={`rcd ${spin ? "spin" : ""}`} style={{ ["--label" as string]: label }}><i /></div>;
  if (kind === "minidisc") return (
    <svg className="rmd" viewBox="0 0 200 210" aria-hidden="true">
      <rect x="4" y="4" width="192" height="202" rx="10" fill="#1c1b21" stroke="#0c0b0e" strokeWidth="4" />
      <rect x="18" y="18" width="164" height="70" rx="4" style={{ fill: label }} />
      <rect x="40" y="110" width="120" height="84" rx="6" fill="#b9bcc4" stroke="#7d818b" strokeWidth="2" />
      <rect x="60" y="120" width="80" height="64" rx="4" fill="#9a9ea8" />
      <circle cx="100" cy="152" r="18" fill="#2a2930" className={spin ? "md-hub" : ""} />
      <text x="26" y="44" fontSize="13" fontWeight="900" fill="#111" fontFamily="sans-serif">MD</text>
    </svg>
  );
  if (kind === "cassette") return (
    <svg className="rcas" viewBox="0 0 240 150" aria-hidden="true">
      <rect x="3" y="3" width="234" height="144" rx="10" fill="#26252b" stroke="#0c0b0e" strokeWidth="4" />
      <rect x="18" y="16" width="204" height="84" rx="6" style={{ fill: label }} />
      <rect x="54" y="40" width="132" height="40" rx="20" fill="#141317" />
      <g className={spin ? "reel" : ""} style={{ transformOrigin: "84px 60px" }}><circle cx="84" cy="60" r="15" fill="#e9e6df" /><path d="M84 47v26M71 60h26" stroke="#141317" strokeWidth="4" /></g>
      <g className={spin ? "reel" : ""} style={{ transformOrigin: "156px 60px" }}><circle cx="156" cy="60" r="15" fill="#e9e6df" /><path d="M156 47v26M143 60h26" stroke="#141317" strokeWidth="4" /></g>
      <path d="M50 147 L66 112 L174 112 L190 147" fill="#1a191e" stroke="#0c0b0e" strokeWidth="3" />
    </svg>
  );
  return (
    <svg className="rwalk" viewBox="0 0 170 230" aria-hidden="true">
      <rect x="3" y="3" width="164" height="224" rx="18" fill="#c9cdd3" stroke="#0c0b0e" strokeWidth="4" />
      <rect x="18" y="20" width="134" height="110" rx="10" fill="#1d1c22" />
      <rect x="28" y="34" width="114" height="66" rx="5" style={{ fill: label }} />
      <rect x="44" y="52" width="82" height="30" rx="15" fill="#141317" />
      <g className={spin ? "reel" : ""} style={{ transformOrigin: "63px 67px" }}><circle cx="63" cy="67" r="10" fill="#e9e6df" /><path d="M63 59v16M55 67h16" stroke="#141317" strokeWidth="3" /></g>
      <g className={spin ? "reel" : ""} style={{ transformOrigin: "107px 67px" }}><circle cx="107" cy="67" r="10" fill="#e9e6df" /><path d="M107 59v16M99 67h16" stroke="#141317" strokeWidth="3" /></g>
      <rect x="22" y="150" width="34" height="20" rx="5" fill="#ff5a4f" /><rect x="66" y="150" width="34" height="20" rx="5" fill="#2a2930" /><rect x="110" y="150" width="34" height="20" rx="5" fill="#2a2930" />
      <circle cx="85" cy="200" r="12" fill="#2a2930" />
    </svg>
  );
}
