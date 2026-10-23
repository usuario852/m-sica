"use client";
import { useEffect } from "react";
import { getMotion } from "./Living";

/** Hace «hervir» el trazo del Rajao y de los íconos (cambia la semilla del ruido 7 veces por segundo). */
export default function Boil() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let i = 0;
    const id = setInterval(() => {
      if (document.hidden || getMotion() === "suave") return;
      i = (i + 1) % 3;
      const seed = String([2, 7, 13][i]);
      document.getElementById("rx-boil-t")?.setAttribute("seed", seed);
      document.getElementById("rx-boil-ts")?.setAttribute("seed", seed);
    }, 140);
    return () => clearInterval(id);
  }, []);
  return null;
}

/** Mueve la boca del Rajao como si hablara durante `ms`. */
export function talk(root: Element | null | undefined, ms = 900) {
  const m = root?.querySelector<SVGPathElement>(".rj-m");
  if (!m || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let on = false;
  const iv = setInterval(() => { on = !on; m.setAttribute("d", (on ? m.dataset.mo : m.dataset.m) ?? ""); }, 115);
  setTimeout(() => { clearInterval(iv); m.setAttribute("d", m.dataset.m ?? ""); }, ms);
}
