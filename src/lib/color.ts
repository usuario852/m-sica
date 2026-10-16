/** Utilidades de color deterministas: contraste WCAG y derivación de tema a partir de una paleta de portada. */
export type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgbToHex([r, g, b]: RGB): string {
  return "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
}
export function luminance([r, g, b]: RGB): number {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
export function contrast(a: RGB, b: RGB): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}
function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export interface AlbumTheme {
  bg: string;
  bg2: string;
  fg: string;
  muted: string;
  accent: string;
  onAccent: string;
}

/**
 * A partir de hasta 6 colores dominantes, devuelve un tema con texto de contraste >= 4.5:1 sobre el fondo.
 * Si no hay paleta válida, devuelve null y la UI usa los tokens base.
 */
export function deriveTheme(palette: string[] | null | undefined, mode: "light" | "dark"): AlbumTheme | null {
  if (!palette || palette.length === 0) return null;
  const cols = palette.filter((c) => /^#[0-9a-f]{6}$/i.test(c)).map(hexToRgb);
  if (cols.length === 0) return null;
  const base = cols[0];
  const second = cols[1] ?? cols[0];
  const anchor: RGB = mode === "dark" ? [12, 12, 14] : [250, 249, 247];
  const bg = mix(anchor, base, mode === "dark" ? 0.38 : 0.2);
  const bg2 = mix(anchor, second, mode === "dark" ? 0.22 : 0.12);
  const fg: RGB = mode === "dark" ? [246, 245, 243] : [18, 18, 20];
  let accent = mix(base, mode === "dark" ? [255, 255, 255] : [0, 0, 0], 0.15);
  // empuja el acento hasta contraste 3:1 con el fondo (elementos gráficos)
  for (let i = 0; i < 12 && contrast(accent, bg) < 3; i++) {
    accent = mix(accent, mode === "dark" ? [255, 255, 255] : [0, 0, 0], 0.12);
  }
  const onAccent: RGB = contrast([255, 255, 255], accent) >= contrast([0, 0, 0], accent) ? [255, 255, 255] : [0, 0, 0];
  let mutedRgb = mix(fg, bg, 0.3);
  for (let t = 0.3; t > 0 && contrast(mutedRgb, bg) < 4.5; t -= 0.05) mutedRgb = mix(fg, bg, t);
  const muted = contrast(mutedRgb, bg) >= 4.5 ? mutedRgb : fg;
  return {
    bg: rgbToHex(bg),
    bg2: rgbToHex(bg2),
    fg: rgbToHex(fg),
    muted: rgbToHex(muted),
    accent: rgbToHex(accent),
    onAccent: rgbToHex(onAccent),
  };
}
