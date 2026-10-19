/**
 * Lector del chat exportado de WhatsApp (iPhone y Android). Devuelve mensajes con fecha, autor y texto,
 * y un filtro que deja solo lo musical (recomendaciones, reseñas, notas, tops). Lo demás nunca sale de aquí.
 */
export interface WaMsg { id: number; at: string; date: string; who: string; text: string }

const IOS = /^‎?\[(\d{1,4})[-/.](\d{1,2})[-/.](\d{2,4}),?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap])?\.?\s*m?\.?\]\s([^:]+):\s?([\s\S]*)$/i;
const ANDROID = /^‎?(\d{1,4})[-/.](\d{1,2})[-/.](\d{2,4}),?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap])?\.?\s*m?\.?\s*-\s([^:]+):\s?([\s\S]*)$/i;

export function parseChat(raw: string): WaMsg[] {
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const out: WaMsg[] = [];
  for (const line of lines) {
    const clean = line.replace(/[  ]/g, " ");
    const m = IOS.exec(clean) ?? ANDROID.exec(clean);
    if (m) {
      const [, p1, p2, p3, hRaw, mi, , ap, who, text] = m;
      let h = Number(hRaw);
      if (ap) { const pm = ap.toLowerCase() === "p"; if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; }
      let y: number, mo: number, d: number;
      if (p1.length === 4) {
        y = Number(p1); mo = Number(p2); d = Number(p3);
      } else {
        y = p3.length === 2 ? 2000 + Number(p3) : Number(p3);
        const n1 = Number(p1), n2 = Number(p2);
        if (n1 > 12 && n2 <= 12) { d = n1; mo = n2; }
        else if (n2 > 12 && n1 <= 12) { mo = n1; d = n2; }
        else { d = n1; mo = n2; }
      }
      const date = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      out.push({ id: out.length, at: `${date}T${String(h).padStart(2, "0")}:${mi}`, date, who: who.trim(), text: text.replace(/‎/g, "").trim() });
    } else if (out.length) {
      out[out.length - 1].text += "\n" + line.replace(/‎/g, "");
    }
  }
  return out;
}

const SYSTEM = /(cifrados de extremo a extremo|creó el grupo|te añadió|se unió|salió del grupo|cambió|eliminó este mensaje|Se editó este mensaje)/i;
const NON_MUSIC = /(partido|f[uú]tbol|gol|pol[ií]tica|eleccion|almuerzo|cena|chela|cerveza|tráfico|clima)/i;
const MUSIC = /(álbum|album|disco|reseñ|resen|top|nota|calific|puntaje|puntuac|puntos?|voto|\/\s*10|de\s*10|canci[oó]n|tema|track|recomiend|recomend|music\.youtube|youtube\.com|spotify|apple\.music|bandcamp|deezer|OLAK5uy)/i;
const RATING_FORM = /(?:(?<!\b(?:el|del|al|desde|hasta)\s+)(\d{1,2}(?:[.,]\d)?)\s*(?:\/|de)\s*10(?!\s*[\/\d])|(?:nota|calificaci[oó]n|puntaje|puntos?|le doy|le pongo|un)\s*:?\s*(?:un\s*)?(\d{1,2}(?:[.,]\d)?)\b|^\s*(\d{1,2}(?:[.,]\d)?)\s*$)/i;
const MUSIC_LINKS = /OLAK5uy|music\.youtube\.com|open\.spotify\.com\/(album|track|playlist)|music\.apple\.com|bandcamp\.com|deezer\.com/i;

function isDirectMusicHit(m: WaMsg): boolean {
  if (SYSTEM.test(m.text) && m.text.length < 120) return false;
  if (/^<adjunto:|^‎?<adjunto|\.webp>|STICKER/i.test(m.text)) return false;
  if (NON_MUSIC.test(m.text) && !MUSIC_LINKS.test(m.text) && !RATING_FORM.test(m.text)) return false;
  if (MUSIC_LINKS.test(m.text)) return true;
  if (RATING_FORM.test(m.text)) return true;
  if (m.text.length >= 110) return true;
  if (MUSIC.test(m.text) && m.text.length >= 18) return true;
  if (/^\s*(\d+[.)-]|-|•)\s*\S/m.test(m.text) && m.text.split("\n").length >= 3) return true;
  return false;
}

/**
 * Solo lo musical: enlaces de discos, mensajes con nota o top, reseñas detalladas,
 * y los mensajes contiguos del mismo autor que forman parte de su reseña dividida en varios renglones.
 */
export function musicOnly(msgs: WaMsg[]): WaMsg[] {
  const directHits = new Set<number>();
  for (let i = 0; i < msgs.length; i++) {
    if (isDirectMusicHit(msgs[i])) directHits.add(i);
  }

  // Ventana amplia de contexto: si el autor mandó un mensaje musical, incluir sus mensajes
  // inmediatamente anteriores o posteriores (hasta 3 mensajes de distancia) que completan su reseña
  const keep = new Set<number>(directHits);
  for (const idx of directHits) {
    const author = msgs[idx].who;
    for (let offset = -2; offset <= 2; offset++) {
      const neighborIdx = idx + offset;
      if (neighborIdx >= 0 && neighborIdx < msgs.length && !keep.has(neighborIdx)) {
        const neighbor = msgs[neighborIdx];
        if (
          neighbor.who === author &&
          !SYSTEM.test(neighbor.text) &&
          !NON_MUSIC.test(neighbor.text) &&
          !/^<adjunto:|^‎?<adjunto|\.webp>|STICKER/i.test(neighbor.text)
        ) {
          keep.add(neighborIdx);
        }
      }
    }
  }

  return msgs.filter((_, idx) => keep.has(idx));
}

/** Enlaces de álbum (YouTube Music, Spotify, Apple Music) que aparecen en el chat, con quién y cuándo. */
export function albumLinks(msgs: WaMsg[]): { id: number; date: string; who: string; url: string; list: string }[] {
  const out: { id: number; date: string; who: string; url: string; list: string }[] = [];
  for (const m of msgs) {
    // YouTube Music Playlists
    for (const u of m.text.match(/https:\/\/(?:music\.)?youtube\.com\/playlist\?list=(OLAK5uy_[A-Za-z0-9_-]+)[^\s]*/g) ?? []) {
      const list = /list=(OLAK5uy_[A-Za-z0-9_-]+)/.exec(u)![1];
      out.push({ id: m.id, date: m.date, who: m.who, url: `https://music.youtube.com/playlist?list=${list}`, list });
    }
    // Spotify Albums
    for (const u of m.text.match(/https:\/\/open\.spotify\.com\/album\/([A-Za-z0-9]+)[^\s]*/g) ?? []) {
      const id = /album\/([A-Za-z0-9]+)/.exec(u)![1];
      out.push({ id: m.id, date: m.date, who: m.who, url: `https://open.spotify.com/album/${id}`, list: id });
    }
  }
  return out;
}
