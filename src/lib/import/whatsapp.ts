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
const MUSIC = /(álbum|album|disco|reseñ|resen|top|nota|calific|\/\s*10|canci[oó]n|tema|recomiend|recomend|music\.youtube|youtube\.com\/playlist|spotify|OLAK5uy)/i;

/** Solo lo musical: enlaces de discos, mensajes con nota o top, y mensajes largos cerca de esos (reseñas). */
export function musicOnly(msgs: WaMsg[]): WaMsg[] {
  return msgs.filter((m) => {
    if (SYSTEM.test(m.text) && m.text.length < 120) return false;
    if (/^<adjunto:|^‎?<adjunto|\.webp>|STICKER/i.test(m.text)) return false;
    if (/OLAK5uy|music\.youtube\.com|open\.spotify\.com\/album/.test(m.text)) return true;
    if (/(?:^|[^\w/])(?<!\b(?:el|del|al|desde|hasta)\s+)(\d{1,2}(?:[.,]\d)?)\s*\/\s*10(?!\s*[\/\d])/i.test(m.text)) return true;
    if (m.text.length >= 140) return true;
    if (MUSIC.test(m.text) && m.text.length >= 25) return true;
    if (/^\s*(\d+[.)-]|-|•)\s*\S/m.test(m.text) && m.text.split("\n").length >= 3) return true; // listas tipo top
    return false;
  });
}

/** Enlaces de álbum de YouTube Music que aparecen en el chat, con quién y cuándo. */
export function albumLinks(msgs: WaMsg[]): { id: number; date: string; who: string; url: string; list: string }[] {
  const out: { id: number; date: string; who: string; url: string; list: string }[] = [];
  for (const m of msgs) {
    for (const u of m.text.match(/https:\/\/(?:music\.)?youtube\.com\/playlist\?list=(OLAK5uy_[A-Za-z0-9_-]+)[^\s]*/g) ?? []) {
      const list = /list=(OLAK5uy_[A-Za-z0-9_-]+)/.exec(u)![1];
      out.push({ id: m.id, date: m.date, who: m.who, url: `https://music.youtube.com/playlist?list=${list}`, list });
    }
  }
  return out;
}
