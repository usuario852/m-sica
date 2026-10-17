import type { CSSProperties } from "react";
import { contrast, hexToRgb } from "./color";

/**
 * Paleta de personas: 12 colores que combinan entre sí en el disco y se leen con su propia tinta
 * (contraste >= 4.5:1, medido). Sobre fondo oscuro estos colores van como relleno, nunca como texto.
 */
export const INK = "#15110F";
export const PEOPLE_PALETTE: { name: string; c: string; on: string }[] = [
  { name: "Azul eléctrico", c: "#3A5BFF", on: "#FFFFFF" },
  { name: "Naranja", c: "#F2542D", on: INK },
  { name: "Verde", c: "#17A864", on: INK },
  { name: "Amarillo", c: "#FFBE0B", on: INK },
  { name: "Turquesa", c: "#19C2B8", on: INK },
  { name: "Rosa", c: "#FF6FA8", on: INK },
  { name: "Violeta", c: "#7255F5", on: "#FFFFFF" },
  { name: "Lima", c: "#B6E43A", on: INK },
  { name: "Rojo", c: "#D42A42", on: "#FFFFFF" },
  { name: "Celeste", c: "#5EC8FF", on: INK },
  { name: "Durazno", c: "#FFA07A", on: INK },
  { name: "Bosque", c: "#1F7A4D", on: "#FFFFFF" },
];

export const isPaletteColor = (hex: string) => PEOPLE_PALETTE.some((p) => p.c.toLowerCase() === hex.toLowerCase());

/** Tinta legible para cualquier color (también los antiguos que no están en la paleta). */
export function inkOn(hex: string): string {
  const known = PEOPLE_PALETTE.find((p) => p.c.toLowerCase() === hex.toLowerCase());
  if (known) return known.on;
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return "#FFFFFF";
  const rgb = hexToRgb(hex);
  return contrast(rgb, [255, 255, 255]) >= contrast(rgb, hexToRgb(INK)) ? "#FFFFFF" : INK;
}

/** Variables CSS para pintar una pantalla o un bloque con el color de una persona. */
export function personVars(hex: string | null | undefined): CSSProperties {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return {};
  const on = inkOn(hex);
  return { "--p": hex, "--on-p": on, "--p-line": on, "--p-soft": on === "#FFFFFF" ? "rgba(255,255,255,.16)" : "rgba(21,17,15,.14)" } as CSSProperties;
}

export function randomPaletteColor(exclude: string[] = []): string {
  const free = PEOPLE_PALETTE.filter((p) => !exclude.map((e) => e.toLowerCase()).includes(p.c.toLowerCase()));
  const list = free.length ? free : PEOPLE_PALETTE;
  return list[Math.floor(Math.random() * list.length)].c;
}
