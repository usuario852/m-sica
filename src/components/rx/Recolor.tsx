"use client";
import { useEffect } from "react";

/** Cambia el fondo vivo al color de otro disco mientras esta pantalla esté abierta; al salir vuelve al de la semana. */
export default function Recolor({ palette, fallback }: { palette: unknown; fallback?: string }) {
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("rx-palette", { detail: { palette, fallback } }));
    return () => { window.dispatchEvent(new CustomEvent("rx-palette", { detail: null })); };
  }, [JSON.stringify(palette), fallback]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
