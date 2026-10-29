/**
 * Color vivo: el fondo, la tinta y el vidrio salen de la portada del disco (como en Gemini).
 * Se calculan los dos modos (claro y oscuro) en el servidor para que no haya parpadeo; el CSS elige.
 */
type RGB = [number, number, number];

const h2r = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;
function rgb2hsl([r, g, b]: RGB): RGB {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (mx + mn) / 2;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h /= 6;
  }
  return [h, s, l];
}
function hsl2rgb([h, s, l]: RGB): RGB {
  if (!s) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t: number) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)];
}
const rgba = ([r, g, b]: RGB, a = 1) => `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`;
const hex = ([r, g, b]: RGB) => "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0")).join("");

export interface Scheme { base: string; ink: string; sub: string; glass: string; line: string; blobs: string[] }

const valid = (p: unknown): string[] => (Array.isArray(p) ? p : []).filter((c): c is string => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c));

/** Paleta de respaldo a partir del color de una persona (cuando no hay portada). */
export function personPalette(color: string): string[] {
  const c = /^#[0-9a-f]{6}$/i.test(color) ? color : "#3A5BFF";
  const [h, s] = rgb2hsl(h2r(c));
  const mk = (dh: number, l: number) => hex(hsl2rgb([(h + dh + 1) % 1, s, l]));
  return [c, mk(0.06, 0.7), mk(-0.07, 0.55), mk(0.12, 0.8)];
}

/**
 * El color principal es el que MÁS se ve en la portada y tiene algo de color (la paleta viene ordenada por presencia),
 * no el más saturado: un sellito rojo en una portada amarilla no debe teñir toda la app.
 */
export function primaryIndex(hs: RGB[]): number {
  let best = 0, bestScore = -1;
  hs.forEach(([, s, l], i) => {
    const usable = l > 0.12 && l < 0.92;
    const score = (usable ? 1 : 0.25) * (0.35 + Math.min(s, 0.8)) * Math.pow(0.72, i);
    if (score > bestScore) { bestScore = score; best = i; }
  });
  return best;
}

/** Intensidad elegida en Ajustes: sin color (neutro), suave, media (la de siempre) o intensa. */
export type ColorLevel = "sin" | "suave" | "media" | "intensa";
const SAT_K: Record<ColorLevel, number> = { sin: 0, suave: 0.6, media: 1, intensa: 1.25 };
export function scheme(palette: unknown, dark: boolean, fallback = "#3A5BFF", level: ColorLevel | boolean = "media"): Scheme {
  const lv: ColorLevel = level === true ? "intensa" : level === false ? "media" : level;
  if (lv === "sin") {
    // Neutro: gris muy claro u oscuro, sin manchas de color.
    const base: RGB = dark ? [0.075, 0.075, 0.08] : [0.95, 0.95, 0.94];
    const ink: RGB = dark ? [0.94, 0.94, 0.95] : [0.07, 0.07, 0.08];
    const b = hex(base);
    return { base: b, ink: hex(ink), sub: rgba(ink, dark ? 0.66 : 0.6), glass: dark ? rgba([0.16, 0.16, 0.17], 0.7) : rgba([1, 1, 1], 0.7), line: rgba(ink, dark ? 0.14 : 0.1), blobs: [b, b, b, b] };
  }
  const intense = lv !== "media";
  let pal = valid(palette);
  if (pal.length === 0) pal = personPalette(fallback);
  const hs = pal.map((h) => rgb2hsl(h2r(h)));
  const pi = primaryIndex(hs);
  const by = [hs[pi], ...hs.filter((_, i) => i !== pi)];
  const [h0, s0] = by[0];
  const grey = s0 < 0.1;
  // Claro: papel luminoso con manchas pastel. Oscuro: noche profunda con manchas del color, sin lavarse.
  // El color del disco manda (un poco más que el claro/oscuro), pero cada modo se sigue notando.
  const sat = (v: number) => (intense ? Math.min(1, v * SAT_K[lv]) : v);
  const lo = dark ? 0.2 : 0.6, hi = dark ? 0.46 : 0.84;
  const keep = (s: number) => (s < 0.1 ? s : sat(Math.min(dark ? 0.92 : 0.88, Math.max(s, dark ? 0.66 : 0.62))));
  const fit = ([h, s]: RGB, k: number) => hsl2rgb([h, keep(s), lo + (hi - lo) * (dark ? 1 - k : k)]);
  const blobs = by.slice(0, 4).map((c, i) => hex(fit(c, [0.35, 0.75, 0.55, 0.9][i % 4])));
  while (blobs.length < 4) blobs.push(blobs[blobs.length % Math.max(1, blobs.length)] ?? hex(fit(by[0], 0.5)));
  const base = hsl2rgb([h0, grey ? s0 : sat(dark ? 0.6 : 0.55), dark ? 0.1 : lv === "intensa" ? 0.87 : lv === "suave" ? 0.92 : 0.9]);
  const ink = hsl2rgb([h0, grey ? s0 : Math.min(s0, 0.35), dark ? 0.94 : 0.07]);
  const glass = dark ? rgba(hsl2rgb([h0, grey ? s0 : sat(0.5), 0.21]), 0.55) : rgba(hsl2rgb([h0, grey ? s0 : sat(0.7), lv === "intensa" ? 0.89 : lv === "suave" ? 0.93 : 0.92]), 0.58);
  return { base: hex(base), ink: hex(ink), sub: rgba(ink, dark ? 0.68 : 0.64), glass, line: rgba(ink, dark ? 0.16 : 0.12), blobs };
}

/** Variables CSS para los dos modos; `.rx` decide cuál usar según el tema. */
export function schemeVars(palette: unknown, fallback = "#3A5BFF"): Record<string, string> {
  const l = scheme(palette, false, fallback), d = scheme(palette, true, fallback);
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(l)) if (typeof v === "string") out[`--l-${k}`] = v;
  for (const [k, v] of Object.entries(d)) if (typeof v === "string") out[`--d-${k}`] = v;
  for (const [lv, tag] of [["intensa", "i"], ["suave", "s"]] as const) {
    const li = scheme(palette, false, fallback, lv), di = scheme(palette, true, fallback, lv);
    for (const [k, v] of Object.entries(li)) if (typeof v === "string") out[`--l${tag}-${k}`] = v;
    for (const [k, v] of Object.entries(di)) if (typeof v === "string") out[`--d${tag}-${k}`] = v;
  }
  out["--l-label"] = l.blobs[1] ?? l.blobs[0];
  out["--d-label"] = l.blobs[1] ?? l.blobs[0];
  return out;
}

/** Color de etiqueta del vinilo / del Rajao para una paleta (siempre el tono claro, se lee en ambos modos). */
export function labelColor(palette: unknown, fallback = "#3A5BFF"): string {
  const l = scheme(palette, false, fallback);
  return l.blobs[1] ?? l.blobs[0];
}
