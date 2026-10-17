"use client";
import { useEffect } from "react";

/**
 * Pinta el fondo del documento (y la barra del sistema) con el color de la pantalla, para que al arrastrar
 * más allá del borde o al achicar no aparezca un fondo blanco de página.
 */
export default function ScreenTint({ color }: { color: string }) {
  useEffect(() => {
    const html = document.documentElement;
    const prev = html.style.backgroundColor;
    html.style.backgroundColor = color;
    document.body.style.backgroundColor = color;
    let meta = document.querySelector('meta[name="theme-color"][data-tint]') as HTMLMetaElement | null;
    if (!meta) { meta = document.createElement("meta"); meta.name = "theme-color"; meta.setAttribute("data-tint", ""); document.head.appendChild(meta); }
    meta.content = color;
    return () => { html.style.backgroundColor = prev; document.body.style.backgroundColor = ""; meta?.remove(); };
  }, [color]);
  // Franja bajo la hora y la batería: el contenido pasa por detrás sin chocar con la barra del sistema.
  return <div className="sb-scrim" style={{ background: color }} aria-hidden="true" />;
}
