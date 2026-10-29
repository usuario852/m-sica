import sharp from "sharp";
import { rgbToHex } from "./color";

/** Hosts desde los que el SERVIDOR descarga portadas (evita SSRF hacia redes internas). */
const COVER_HOSTS = [/(^|\.)dzcdn\.net$/, /^coverartarchive\.org$/, /(^|\.)archive\.org$/, /^i\.scdn\.co$/, /^is\d-ssl\.mzstatic\.com$/, /^upload\.wikimedia\.org$/];

export function isFetchableCover(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && COVER_HOSTS.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
}

/** Paleta determinista: cuantiza a 4 bits por canal, pondera por saturación y devuelve hasta 5 colores distintos. */
export async function paletteFromBuffer(buf: Buffer): Promise<string[]> {
  const { data, info } = await sharp(buf).resize(64, 64, { fit: "cover" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const bins = new Map<number, { n: number; w: number; r: number; g: number; b: number }>();
  for (let i = 0; i < data.length; i += info.channels) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const sat = mx === 0 ? 0 : (mx - mn) / mx;
    // Presencia primero; el color suma, pero un detalle chico muy saturado no le gana al fondo de la portada.
    const lum = (mx + mn) / 510;
    const weight = (1 + sat * 0.9) * (lum < 0.08 || lum > 0.95 ? 0.55 : 1);
    const e = bins.get(key) ?? { n: 0, w: 0, r: 0, g: 0, b: 0 };
    e.n++; e.w += weight; e.r += r; e.g += g; e.b += b;
    bins.set(key, e);
  }
  const ranked = [...bins.values()].sort((a, b) => b.w - a.w || a.r - b.r);
  const out: [number, number, number][] = [];
  for (const e of ranked) {
    const c: [number, number, number] = [e.r / e.n, e.g / e.n, e.b / e.n];
    if (out.every((o) => Math.hypot(o[0] - c[0], o[1] - c[1], o[2] - c[2]) > 56)) out.push(c);
    if (out.length === 5) break;
  }
  return out.map(rgbToHex);
}

export async function paletteFromUrl(url: string): Promise<string[] | null> {
  if (!isFetchableCover(url)) return null;
  try {
    // Seguir manualmente solo redirecciones hacia dominios públicos de portadas autorizados.
    // Un redirect HTTP sin validar podría eludir la lista y alcanzar servicios internos.
    let target = url;
    let res: Response | null = null;
    for (let n = 0; n < 4; n++) {
      if (!isFetchableCover(target)) return null;
      res = await fetch(target, { signal: AbortSignal.timeout(6000), redirect: "manual", headers: { "User-Agent": process.env.MB_USER_AGENT ?? "musica/0.1" } });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        if (!loc) return null;
        target = new URL(loc, target).toString();
        continue;
      }
      break;
    }
    if (!res?.ok || !(res.headers.get("content-type") ?? "").startsWith("image/")) return null;
    if (Number(res.headers.get("content-length") ?? 0) > 6_000_000) return null;
    const chunks: Uint8Array[] = [];
    let size = 0;
    const reader = res.body?.getReader();
    if (!reader) return null;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 6_000_000) { await reader.cancel(); return null; }
      chunks.push(value);
    }
    const buf = Buffer.concat(chunks.map((c) => Buffer.from(c)), size);
    const p = await paletteFromBuffer(buf);
    return p.length ? p : null;
  } catch {
    return null;
  }
}
