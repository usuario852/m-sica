/**
 * Lector local del historial de WhatsApp. Nunca interpreta un texto largo como musical
 * por el mero hecho de ser largo. El propietario puede revisar qué mensajes se envían.
 */
export interface WaMsg { id: number; at: string; date: string; who: string; text: string }
export type DateOrder = "DMY" | "MDY";

const IOS = /^\u200e?\[(\d{1,4})[-/.](\d{1,2})[-/.](\d{2,4}),?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap])?\.?\s*m?\.?\]\s([^:]+):\s?([\s\S]*)$/i;
const ANDROID = /^\u200e?(\d{1,4})[-/.](\d{1,2})[-/.](\d{2,4}),?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap])?\.?\s*m?\.?\s*-\s([^:]+):\s?([\s\S]*)$/i;

function isoParts(p1: string, p2: string, p3: string, order: DateOrder): string | null {
  const y = p1.length === 4 ? Number(p1) : p3.length === 2 ? 2000 + Number(p3) : Number(p3);
  const d = p1.length === 4 ? Number(p3) : order === "DMY" ? Number(p1) : Number(p2);
  const m = p1.length === 4 ? Number(p2) : order === "DMY" ? Number(p2) : Number(p1);
  const valid = new Date(Date.UTC(y, m - 1, d));
  if (y < 2000 || y > 2100 || valid.getUTCFullYear() !== y || valid.getUTCMonth() + 1 !== m || valid.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Fechas ambiguas se interpretan DMY por defecto; el usuario puede escoger MDY en la vista previa. */
export function parseChat(raw: string, order: DateOrder = "DMY"): WaMsg[] {
  const out: WaMsg[] = [];
  for (const line of raw.replace(/\r\n?/g, "\n").split("\n")) {
    const clean = line.replace(/[\u202f\u00a0]/g, " ");
    const m = IOS.exec(clean) ?? ANDROID.exec(clean);
    if (m) {
      const [, p1, p2, p3, hRaw, mi, , ap, who, text] = m;
      let date = isoParts(p1, p2, p3, order);
      // Fechas no ambiguas pueden corregir automáticamente el orden elegido.
      if (!date) date = isoParts(p1, p2, p3, order === "DMY" ? "MDY" : "DMY");
      let h = Number(hRaw);
      if (ap) { const pm = ap.toLowerCase() === "p"; if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; }
      if (!date || h > 23 || Number(mi) > 59) continue;
      out.push({ id: out.length, at: `${date}T${String(h).padStart(2, "0")}:${mi}`, date, who: who.trim(), text: text.replace(/\u200e/g, "").trim() });
    } else if (out.length) {
      out[out.length - 1].text += "\n" + line.replace(/\u200e/g, "");
    }
  }
  return out;
}

const SYSTEM = /(cifrados de extremo a extremo|creó el grupo|te añadió|se unió|salió del grupo|eliminó este mensaje|se editó este mensaje)/i;
const NON_MUSIC = /\b(partido|f[uú]tbol|gol|pol[ií]tica|elecci[oó]n|almuerzo|cena|cerveza|tr[aá]fico|clima|contrase[nñ]a|direcci[oó]n)\b/i;
const ATTACHMENT = /^\s*(?:<adjunto:|<attached:|\u200e?<adjunto|\u200e?<attached|STICKER|imagen omitida|video omitido)/i;
const MUSIC_LINKS = /(?:music\.youtube\.com|youtube\.com\/playlist|open\.spotify\.com\/(?:album|track|playlist)|spotify\.link\/|music\.apple\.com|bandcamp\.com\/album|deezer\.com\/album|tidal\.com\/album)/i;
const MUSIC_TERMS = /\b(?:[aá]lbum|disco|rese[nñ]a|rese[ñn]as|top\s*\d*|nota|calificaci[oó]n|puntaje|puntuaci[oó]n|canci[oó]n|canciones|tracklist|temazos?|producci[oó]n musical|recomiendo|recomendaci[oó]n|escuch[eé]|letras? de la canci[oó]n)\b/i;
// Sin un indicador textual específico, «8» o «8.5» solo cuentan como nota si son un mensaje aislado.
const SCORE_EXPLICIT = /(?:\b(?:un\s+)?\d{1,2}(?:[.,]5)?\s+(?:para\s+m[ií](?=\s|$|[.,;!?])|puntos\b)|\b(?:nota|calificaci[oó]n|puntaje|puntuaci[oó]n|le doy|le pongo|le dar[ií]a|le pondr[ií]a|mi nota es|para m[ií] es)\s*:?[\s]*(?:un\s*)?\d{1,2}(?:[.,]5)?\b|\b\d{1,2}(?:[.,]\d)?\s*(?:\/|de)\s*10\b|^\s*(?:un\s*)?\d{1,2}\s+y\s+medio\s*[.!]?\s*$|^\s*\d{1,2}(?:[.,]5)?\s*$)/im;

export function isDirectMusicHit(m: WaMsg): boolean {
  const text = m.text.trim();
  if (ATTACHMENT.test(text) || SYSTEM.test(text)) return false;
  if (MUSIC_LINKS.test(text)) return true;
  if (NON_MUSIC.test(text) && !SCORE_EXPLICIT.test(text)) return false;
  if (SCORE_EXPLICIT.test(text)) return true;
  return MUSIC_TERMS.test(text) && text.length >= 14;
}

function minutesApart(a: WaMsg, b: WaMsg): number {
  if (a.date !== b.date) return Infinity;
  const stamp = (s: string) => Number(s.slice(11, 13)) * 60 + Number(s.slice(14, 16));
  return Math.abs(stamp(a.at) - stamp(b.at));
}

/** Conserva mensajes musicales y fragmentos adyacentes del mismo autor, no todos los textos largos. */
export function musicOnly(msgs: WaMsg[]): WaMsg[] {
  const keep = new Set<number>();
  msgs.forEach((m, i) => { if (isDirectMusicHit(m)) keep.add(i); });
  for (const idx of [...keep]) {
    for (let offset = -3; offset <= 3; offset++) {
      const j = idx + offset;
      if (j < 0 || j >= msgs.length || keep.has(j)) continue;
      const target = msgs[j], anchor = msgs[idx];
      if (target.who !== anchor.who || minutesApart(target, anchor) > 12) continue;
      if (ATTACHMENT.test(target.text) || SYSTEM.test(target.text) || NON_MUSIC.test(target.text)) continue;
      // Una frase de la reseña dividida en varios mensajes, no un «ok» de otro asunto.
      if (target.text.trim().length >= 30 && !MUSIC_LINKS.test(anchor.text)) keep.add(j);
    }
  }
  return msgs.filter((_, i) => keep.has(i));
}

export interface WaAlbumLink { id: number; date: string; who: string; url: string; list: string }
/** Extrae enlaces originales, aunque el mensaje no incluya el nombre del álbum. */
export function albumLinks(msgs: WaMsg[]): WaAlbumLink[] {
  const out: WaAlbumLink[] = [];
  const matchUrl = /https?:\/\/[^\s<>"'\u201d\u201c]+/gi;
  for (const m of msgs) for (const candidate of m.text.match(matchUrl) ?? []) {
    try {
      const raw = candidate.replace(/[),.;!?]+$/, "");
      const u = new URL(raw);
      const host = u.hostname.toLowerCase();
      let canonical: string | null = null;
      let identifier = "";
      if ((host === "music.youtube.com" || host === "www.youtube.com" || host === "youtube.com") && u.pathname === "/playlist") {
        identifier = u.searchParams.get("list") ?? "";
        if (/^[A-Za-z0-9_-]{8,100}$/.test(identifier)) canonical = `https://music.youtube.com/playlist?list=${identifier}`;
      } else if (host === "music.youtube.com" && u.pathname.startsWith("/browse/")) {
        identifier = u.pathname.split("/")[2] ?? "";
        if (/^[A-Za-z0-9_-]{8,100}$/.test(identifier)) canonical = `https://music.youtube.com/browse/${identifier}`;
      } else if (host === "open.spotify.com") {
        const parts = u.pathname.split("/").filter(Boolean);
        const idx = parts.findIndex((x) => x === "album");
        if (idx >= 0 && /^[A-Za-z0-9]{12,32}$/.test(parts[idx + 1] ?? "")) {
          identifier = parts[idx + 1]; canonical = `https://open.spotify.com/album/${identifier}`;
        }
      } else if (host === "music.apple.com") {
        if (/\/album\//.test(u.pathname)) { identifier = u.pathname.split("/").pop() ?? ""; canonical = `https://${host}${u.pathname}`; }
      } else if (host === "www.deezer.com" || host === "deezer.com") {
        const parts = u.pathname.split("/").filter(Boolean);
        const idx = parts.indexOf("album");
        if (idx >= 0 && /^\d+$/.test(parts[idx + 1] ?? "")) { identifier = parts[idx + 1]; canonical = `https://www.deezer.com/album/${identifier}`; }
      } else if (host.endsWith(".bandcamp.com") && u.pathname.startsWith("/album/")) {
        identifier = u.pathname.split("/")[2] ?? ""; canonical = `${u.origin}/album/${identifier}`;
      }
      if (canonical) out.push({ id: m.id, date: m.date, who: m.who, url: canonical, list: identifier });
    } catch { /* enlace dañado: nunca hacer fallar la importación completa */ }
  }
  return out;
}
