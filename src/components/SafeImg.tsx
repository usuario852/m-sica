"use client";
import { useState } from "react";

/** Imagen que, si falla al cargar, se reemplaza por un cuadro neutro en vez del icono de imagen rota. */
export default function SafeImg({ src, size, alt = "", radius = 14 }: { src: string; size: number; alt?: string; radius?: number }) {
  const [bad, setBad] = useState(false);
  if (bad) return <span aria-hidden="true" style={{ display: "block", width: size, height: size, borderRadius: radius, background: "color-mix(in srgb, currentColor 14%, transparent)", flex: "none" }} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} width={size} height={size} onError={() => setBad(true)} referrerPolicy="no-referrer" style={{ width: size, height: size, borderRadius: radius, objectFit: "cover", flex: "none" }} />;
}
