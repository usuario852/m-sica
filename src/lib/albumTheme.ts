import type { CSSProperties } from "react";
import { contrast, hexToRgb, luminance, rgbToHex, type RGB } from "./color";
import { personVars } from "./people";

/**
 * Tema de pantalla a partir de la portada: dos tonos para el fondo (degradado), un acento y la tinta.
 * Mantiene el carácter de la portada (tono y saturación) y mueve solo la luminosidad hasta que el texto
 * se lea con contraste >= 4.5:1 sobre los dos tonos del fondo (medido, no supuesto).
 */
function toHsl([r, g, b]: RGB): [number, number, number] {
  const R = r / 255, G = g / 255, B = b / 255;
  const mx = Math.max(R, G, B), mn = Math.min(R, G, B);
  const l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn;
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === R ? ((G - B) / d + (G < B ? 6 : 0)) : mx === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [h * 60, s, l];
}
function toRgb([h, s, l]: [number, number, number]): RGB {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}
const WHITE: RGB = [255, 255, 255];
const INK: RGB = [21, 17, 15];

export interface AlbumGround { bg: string; bg2: string; ink: string; accent: string; onAccent: string }

export function albumGround(palette: string[] | null | undefined): AlbumGround | null {
  const cols = (palette ?? []).filter((c) => /^#[0-9a-f]{6}$/i.test(c)).map(hexToRgb);
  if (cols.length === 0) return null;
  const hsl = cols.map(toHsl);
  // base: el primero con algo de color; si la portada es gris, se queda gris
  const base = hsl.find((c) => c[1] > 0.18) ?? hsl[0];
  const second = hsl.find((c) => c !== base && Math.abs(c[0] - base[0]) > 18 && c[1] > 0.15) ?? [base[0] + 22, base[1], base[2]] as [number, number, number];
  // la portada manda: oscura se queda oscura, clara (o amarilla/lima brillante) se queda clara
  const dark = luminance(toRgb(base)) < 0.3;
  const sat = (s: number) => Math.min(0.78, Math.max(s, s > 0.12 ? 0.42 : s));
  const at = (c: [number, number, number], l: number): RGB => toRgb([((c[0] % 360) + 360) % 360, sat(c[1]), l]);
  const ink = dark ? WHITE : INK;
  let l1 = dark ? Math.min(base[2], 0.34) : Math.max(base[2], 0.72);
  let l2 = dark ? l1 - 0.07 : l1 + 0.06;
  let bg = at(base, l1), bg2 = at(second, l2);
  for (let i = 0; i < 20 && Math.min(contrast(ink, bg), contrast(ink, bg2)) < 4.6; i++) {
    l1 += dark ? -0.02 : 0.02; l2 += dark ? -0.02 : 0.02;
    bg = at(base, Math.max(0.06, Math.min(0.95, l1))); bg2 = at(second, Math.max(0.05, Math.min(0.96, l2)));
  }
  // acento: el color más distinto de la portada, con 3:1 contra el fondo
  const colorful = hsl.filter((c) => c[1] > 0.2);
  const accentSrc = [...(colorful.length ? colorful : [base])].sort((a, b) => b[1] * Math.min(Math.abs(b[0] - base[0]), 360 - Math.abs(b[0] - base[0])) - a[1] * Math.min(Math.abs(a[0] - base[0]), 360 - Math.abs(a[0] - base[0])))[0];
  let al = dark ? Math.max(accentSrc[2], 0.62) : Math.min(accentSrc[2], 0.4);
  let accent = toRgb([accentSrc[0], Math.max(accentSrc[1], 0.55), al]);
  for (let i = 0; i < 20 && contrast(accent, bg) < 3; i++) { al += dark ? 0.03 : -0.03; accent = toRgb([accentSrc[0], Math.max(accentSrc[1], 0.55), Math.max(0.05, Math.min(0.95, al))]); }
  if (contrast(accent, bg) < 3 || colorful.length === 0) accent = ink;
  const onAccent = contrast(WHITE, accent) >= contrast(INK, accent) ? WHITE : INK;
  return { bg: rgbToHex(bg), bg2: rgbToHex(bg2), ink: rgbToHex(ink), accent: rgbToHex(accent), onAccent: rgbToHex(onAccent) };
}

/** Variables CSS de pantalla: portada si hay paleta; si no, el color de la persona como respaldo. */
export function screenVars(palette: string[] | null | undefined, fallbackColor: string | null | undefined): CSSProperties {
  const g = albumGround(palette);
  if (!g) return personVars(fallbackColor);
  const soft = g.ink === "#ffffff" ? "rgba(255,255,255,.14)" : "rgba(21,17,15,.12)";
  return { "--p": g.bg, "--p2": g.bg2, "--on-p": g.ink, "--p-line": g.ink, "--p-soft": soft, "--acc": g.accent, "--on-acc": g.onAccent } as CSSProperties;
}

/** Color base de la pantalla (para pintar el fondo del documento y la barra del sistema). */
export function screenColor(palette: string[] | null | undefined, fallbackColor: string | null | undefined): string {
  return albumGround(palette)?.bg ?? (fallbackColor && /^#[0-9a-f]{6}$/i.test(fallbackColor) ? fallbackColor : "#17151c");
}
