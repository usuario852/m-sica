import "server-only";
import type { Db } from "../db";
import { DomainError, invalid } from "./errors";
import { audit, listMembers, requireOwner } from "./groups";
import { normKey } from "./cycles";
import { parseChat, musicOnly, albumLinks, type WaMsg } from "../import/whatsapp";
import { callOpenAI } from "../ai/oido";

/**
 * Importador del chat de WhatsApp. Solo el líder lo usa. A ChatGPT le llegan SOLO los mensajes musicales
 * (recomendaciones, reseñas, notas, tops); el resto del chat se descarta en el servidor sin guardarse.
 * El texto de cada reseña se arma con los mensajes originales (ChatGPT solo dice cuáles son), y la nota
 * tiene que aparecer escrita en esos mensajes; si no, queda vacía para que el líder la complete.
 */
export interface DraftReview { who: string; rating: number | null; ratingRaw: string | null; top: string[]; text: string; include: boolean }
export interface DraftCycle { key: string; date: string; picker: string; title: string; artist: string; ytm: string | null; reviews: DraftReview[]; status: "pending" | "imported" | "skipped"; note?: string; isOpen?: boolean }
export interface Draft { createdAt: string; people: { name: string; messages: number }[]; mapping: Record<string, string | null>; cycles: DraftCycle[] }

const KEY = (g: string) => `import:${g}`;
const half = (x: number) => Math.min(10, Math.max(1, Math.round(x * 2) / 2));
const n = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").trim();

export async function getDraft(db: Db, groupId: string): Promise<Draft | null> {
  const r = await db.query<any>(`SELECT payload FROM ai_outputs WHERE key=$1`, [KEY(groupId)]);
  return r[0]?.payload ?? null;
}
async function saveDraft(db: Db, groupId: string, d: Draft) {
  await db.query(`INSERT INTO ai_outputs (key, group_id, payload) VALUES ($1,$2,$3) ON CONFLICT (key) DO UPDATE SET payload=$3, created_at=now()`, [KEY(groupId), groupId, JSON.stringify(d)]);
}
export async function discardDraft(db: Db, ownerId: string, groupId: string) {
  await requireOwner(db, ownerId, groupId);
  await db.query(`DELETE FROM ai_outputs WHERE key=$1`, [KEY(groupId)]);
}

export async function buildDraft(db: Db, ownerId: string, groupId: string, raw: string): Promise<Draft> {
  await requireOwner(db, ownerId, groupId);
  if (raw.length > 3_000_000) throw invalid("El chat es demasiado grande para importarlo de una vez.");
  const all = parseChat(raw);
  if (all.length < 5) throw invalid("No reconocí el formato del chat. Sube el zip que exporta WhatsApp (Exportar chat, sin archivos o con archivos).");
  const music = musicOnly(all);
  const links = albumLinks(all);
  const people = [...all.reduce((m, x) => m.set(x.who, (m.get(x.who) ?? 0) + 1), new Map<string, number>())]
    .filter(([name, c]) => c > 3 && !/^‎?t[uú]$/i.test(name) && !all.slice(0, 3).some((x) => x.who === name && /cifrados/.test(x.text)))
    .map(([name, messages]) => ({ name, messages }));
  const lines = music.map((m) => `[${m.id}] ${m.date} ${m.who}: ${m.text.replace(/\n+/g, " / ").slice(0, 1500)}`).join("\n");
  const out = await callOpenAI(db, ownerId, groupId, "import", {
    system: `Ayudas a pasar el historial de un club de música de WhatsApp a una app. Cada semana alguien recomienda un álbum (casi siempre con un enlace de YouTube Music, Spotify o texto) y el sábado siguiente cada uno da su reseña, una nota sobre 10 y un top de canciones.
Te paso SOLO mensajes musicales con su número de mensaje entre corchetes.
Devuelve JSON {"cycles":[{"date":"YYYY-MM-DD (día en que se recomendó)","picker":"nombre tal cual en el chat","album":"título","artist":"artista","link_msg":número o null,"isOpen":true o false (true si este álbum es la recomendación más reciente del chat y todavía está en curso o no se ha cerrado la semana),"reviews":[{"who":"nombre tal cual","rating_msg":número o null,"rating":número (entre 1 y 10) o null,"top":["canción", "..."],"msgs":[números de los mensajes que forman su reseña]}]}]}.
Reglas de oro:
1. Una persona puede haber escrito su reseña en varios mensajes consecutivos: incluye en "msgs" todos los números de mensaje que pertenezcan a su reseña.
2. La nota puede estar escrita como '8.5/10', '8 de 10', 'nota: 9', 'le doy 7.5', 'un 8 para mí', o el número en una línea. Extrae la nota en 'rating' y el número de mensaje donde aparece en 'rating_msg'. Si no hay nota, déjala como null.
3. Si un álbum no tiene enlace web pero fue propuesto en el chat, extrae igualmente su título y artista ("link_msg": null).
4. No inventes nada; si no sabes el título o el artista, déjalo como "".
5. Ordena los ciclos por fecha ascendente.`,
    user: lines,
    maxOut: 6000,
  }, 240_000);
  // solo se aceptan mensajes del conjunto musical que vio la IA (nunca otro texto del chat)
  const byId = new Map<number, WaMsg>(music.map((m) => [m.id, m]));
  const allById = new Map<number, WaMsg>(all.map((m) => [m.id, m]));
  const cycles: DraftCycle[] = (Array.isArray(out.cycles) ? out.cycles : []).slice(0, 80).map((c: any, i: number, arr: any[]): DraftCycle => {
    const isLast = i === arr.length - 1;
    const linkMsg = typeof c.link_msg === "number" ? allById.get(c.link_msg) : undefined;
    const pickerName = String(c.picker ?? linkMsg?.who ?? "");
    // el enlace del mensaje indicado; si no lo tiene, el enlace más cercano de quien lo recomendó
    const link = (linkMsg ? links.find((l) => l.id === linkMsg.id) : undefined)?.url
      ?? (linkMsg ? links.filter((l) => l.who === pickerName && Math.abs(l.id - linkMsg.id) <= 15).sort((a, b) => Math.abs(a.id - linkMsg.id) - Math.abs(b.id - linkMsg.id))[0]?.url : undefined)
      ?? links.find((l) => l.who === pickerName && l.date === String(c.date))?.url ?? null;
    const reviews: DraftReview[] = (Array.isArray(c.reviews) ? c.reviews : []).map((r: any): DraftReview | null => {
      const who = String(r.who ?? "");
      const ids: number[] = (Array.isArray(r.msgs) ? r.msgs : []).filter((x: any) => typeof x === "number");
      const own = ids.map((id) => byId.get(id)).filter((m): m is WaMsg => !!m && m.who === who);
      const text = own.map((m) => m.text.trim()).join("\n\n").slice(0, 8000);
      // la nota tiene que estar escrita: se busca el número en el mensaje indicado o en su reseña
      let rating: number | null = null, ratingRaw: string | null = null;
      const rm = typeof r.rating_msg === "number" ? byId.get(r.rating_msg) : undefined;
      const pool = [rm, ...own].filter((m): m is WaMsg => !!m && m.who === who).map((m) => m.text).join("\n");
      const slash10 = /(?:^|[^\w/])(?<!\b(?:el|del|al|desde|hasta)\s+)(\d{1,2}(?:[.,]\d)?)\s*(?:\/|de)\s*10(?!\s*[\/\d])/i.exec(pool);
      if (slash10) {
        const v = Number(slash10[1].replace(",", "."));
        if (v >= 0 && v <= 10) { ratingRaw = slash10[1]; rating = half(Math.max(1, v)); }
      }
      if (rating === null) {
        const descriptive = /(?:nota|calificaci[oó]n|puntaje|puntos?|le doy|le pongo|un)\s*:?\s*(?:un\s*)?(\d{1,2}(?:[.,]\d)?)\b/i.exec(pool);
        if (descriptive) {
          const v = Number(descriptive[1].replace(",", "."));
          if (v >= 1 && v <= 10) { ratingRaw = descriptive[1]; rating = half(v); }
        }
      }
      if (rating === null && typeof r.rating === "number" && r.rating >= 1 && r.rating <= 10) {
        const aiVal = half(r.rating);
        const regexNum = new RegExp(`\\b${String(aiVal).replace(".", "[,.]")}\\b`);
        if (regexNum.test(pool) || new RegExp(`\\b${Math.round(aiVal)}\\b`).test(pool)) {
          rating = aiVal;
          ratingRaw = String(r.rating);
        }
      }
      if (!text && rating === null) return null;
      const top = (Array.isArray(r.top) ? r.top : []).map((x: any) => String(x).trim()).filter(Boolean).slice(0, 20);
      return { who, rating, ratingRaw, top, text, include: true };
    }).filter((r: DraftReview | null): r is DraftReview => !!r);
    const cycleDateMs = c.date ? new Date(c.date).getTime() : (linkMsg?.date ? new Date(linkMsg.date).getTime() : 0);
    const isRecent = cycleDateMs > 0 ? (Date.now() - cycleDateMs < 14 * 86_400_000) : false;
    const isOpen = Boolean(c.isOpen ?? (isLast && (isRecent || reviews.length === 0)));
    return {
      key: `c${i}-${String(c.date ?? "").slice(0, 10)}`,
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(c.date)) ? String(c.date) : (linkMsg?.date ?? ""),
      picker: pickerName,
      title: String(c.album ?? "").slice(0, 200),
      artist: String(c.artist ?? "").slice(0, 200),
      ytm: link,
      reviews,
      status: "pending",
      isOpen,
    };
  });
  const members = await listMembers(db, groupId);
  const mapping: Record<string, string | null> = {};
  for (const p of people) {
    const pn = n(p.name).split(" ")[0];
    const hit = members.find((m) => pn.length >= 3 && (n(m.display_name).split(" ").includes(pn) || n(m.username) === pn || n(m.display_name).startsWith(pn)));
    mapping[p.name] = hit?.user_id ?? null;
  }
  const draft: Draft = { createdAt: new Date().toISOString(), people, mapping, cycles };
  await saveDraft(db, groupId, draft);
  await audit(db, groupId, ownerId, "import_draft", { cycles: cycles.length, messagesSentToAi: music.length, totalMessages: all.length });
  return draft;
}

export async function updateDraft(db: Db, ownerId: string, groupId: string, patch: (d: Draft) => void) {
  await requireOwner(db, ownerId, groupId);
  const d = await getDraft(db, groupId);
  if (!d) throw invalid("No hay ninguna importación en curso.");
  patch(d);
  await saveDraft(db, groupId, d);
}

/**
 * Aprueba un ciclo del borrador: busca el disco (Deezer para portada y temas), y crea un ciclo (revelado o en escucha
 * si sigue abierto) con las reseñas de quienes tienen cuenta. Si el disco ya está en el grupo, solo agrega las reseñas que falten.
 * Al final renumera los ciclos por fecha para que el archivo quede en orden.
 */
export async function approveCycle(db: Db, ownerId: string, groupId: string, key: string, deps: {
  findAlbum: (title: string, artist: string) => Promise<{ cover: string | null; tracks: { n: number; title: string; lengthMs: number | null }[]; releaseDate: string | null; label: string | null; genres: string[]; id: number } | null>;
  palette: (url: string) => Promise<string[] | null>;
}) {
  await requireOwner(db, ownerId, groupId);
  const d = await getDraft(db, groupId);
  const c = d?.cycles.find((x) => x.key === key);
  if (!d || !c) throw invalid("No encontré ese ciclo en la importación.");
  if (!c.title.trim() || !c.artist.trim()) throw invalid("Completa el título y el artista antes de aprobar.");
  const pickerId = d.mapping[c.picker] ?? null;
  const reviews = c.reviews.filter((r) => r.include && d.mapping[r.who] && r.rating !== null && r.text.trim());
  const dz = await deps.findAlbum(c.title, c.artist).catch(() => null);
  const pal = dz?.cover ? await deps.palette(dz.cover).catch(() => null) : null;
  const when = new Date(`${c.date || new Date().toISOString().slice(0, 10)}T22:00:00-05:00`);
  let added = 0;
  await db.tx(async (t) => {
    const existing = (await t.query<any>(
      `SELECT c.id, c.status, a.title, a.artist FROM cycles c JOIN albums a ON a.id=c.album_id WHERE c.group_id=$1`, [groupId],
    )).find((x: any) => normKey(x.title) === normKey(c.title) && normKey(x.artist) === normKey(c.artist));
    let cycleId: string;
    if (existing) {
      cycleId = existing.id;
      if (c.isOpen && existing.status !== "listening") {
        await t.query(`UPDATE cycles SET status='listening', revealed_at=NULL, revealed_by=NULL WHERE id=$1`, [cycleId]);
      }
    } else {
      if (!pickerId) throw new DomainError("INVALID", `Asigna a qué cuenta corresponde «${c.picker}» (quien lo recomendó) antes de aprobar.`);
      const al = await t.query<{ id: string }>(
        `INSERT INTO albums (group_id,title,artist,release_date,label,genres,cover_url,palette,tracklist,ytm_url,ytm_kind,source,deezer_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'import',$12) RETURNING id`,
        [groupId, c.title.trim(), c.artist.trim(), dz?.releaseDate ?? null, dz?.label ?? null, dz?.genres ?? [], dz?.cover ?? null, pal ? JSON.stringify(pal) : null,
          JSON.stringify(dz?.tracks.map((x) => ({ n: x.n, title: x.title, lengthMs: x.lengthMs })) ?? []), c.ytm, c.ytm ? "album" : null, dz ? String(dz.id) : null],
      );

      if (c.isOpen) {
        const openCycle = await t.query<any>(`SELECT id, status FROM cycles WHERE group_id=$1 AND status<>'revealed' FOR UPDATE`, [groupId]);
        const target = new Date(Date.now() + 7 * 86_400_000);
        if (openCycle[0]) {
          cycleId = openCycle[0].id;
          await t.query(
            `UPDATE cycles SET picker_id=$2, album_id=$3, status='listening', starts_at=$4, target_at=$5, revealed_at=NULL, revealed_by=NULL WHERE id=$1`,
            [cycleId, pickerId, al[0].id, when, target],
          );
        } else {
          const mx = await t.query<{ m: number }>(`SELECT COALESCE(max(ordinal),0)+1 AS m FROM cycles WHERE group_id=$1`, [groupId]);
          const cy = await t.query<{ id: string }>(
            `INSERT INTO cycles (group_id, ordinal, picker_id, album_id, status, starts_at, target_at, revealed_at, revealed_by)
             VALUES ($1,$2,$3,$4,'listening',$5,$6,NULL,NULL) RETURNING id`,
            [groupId, mx[0].m, pickerId, al[0].id, when, target],
          );
          cycleId = cy[0].id;
        }
      } else {
        const mx = await t.query<{ m: number }>(`SELECT COALESCE(max(ordinal),0)+1 AS m FROM cycles WHERE group_id=$1`, [groupId]);
        const end = new Date(when.getTime() + 7 * 86_400_000);
        const cy = await t.query<{ id: string }>(
          `INSERT INTO cycles (group_id, ordinal, picker_id, album_id, status, starts_at, target_at, revealed_at, revealed_by) VALUES ($1,$2,$3,$4,'revealed',$5,$6,$6,$7) RETURNING id`,
          [groupId, mx[0].m, pickerId, al[0].id, when, end, ownerId],
        );
        cycleId = cy[0].id;
      }
    }
    const reviewSubmittedAt = c.isOpen ? new Date() : new Date(when.getTime() + 7 * 86_400_000);
    for (const r of reviews) {
      const uid = d.mapping[r.who]!;
      const ins = await t.query(
        `INSERT INTO reviews (cycle_id,user_id,body,rating,submitted_at,fav_track,top,imported)
         VALUES ($1,$2,$3,$4,$5,$6,$7,true)
         ON CONFLICT (cycle_id,user_id) DO UPDATE
           SET body=EXCLUDED.body, rating=EXCLUDED.rating, submitted_at=EXCLUDED.submitted_at, fav_track=EXCLUDED.fav_track, top=EXCLUDED.top, imported=true
         RETURNING 1`,
        [cycleId, uid, r.text.trim().slice(0, 8000), r.rating, reviewSubmittedAt, r.top[0] ?? null, JSON.stringify(r.top)],
      );
      if (ins.length) {
        added++;
        await t.query(`INSERT INTO listening (cycle_id,user_id,listened,listened_at) VALUES ($1,$2,true,$3) ON CONFLICT (cycle_id,user_id) DO NOTHING`, [cycleId, uid, when]);
      }
    }
    // archivo en orden de fecha
    await t.query(`UPDATE cycles SET ordinal = ordinal + 100000 WHERE group_id=$1`, [groupId]);
    await t.query(
      `UPDATE cycles c SET ordinal = r.rn FROM (SELECT id, row_number() OVER (ORDER BY starts_at, created_at) AS rn FROM cycles WHERE group_id=$1) r WHERE c.id=r.id`,
      [groupId],
    );
  });
  const skipped = c.reviews.filter((r) => r.include && !d.mapping[r.who]).map((r) => r.who);
  c.status = "imported";
  if (c.isOpen) {
    c.note = `${added} reseña${added === 1 ? "" : "s"} importada${added === 1 ? "" : "s"}; el álbum quedó como la semana activa en curso (en escucha) para que los demás miembros puedan reseñar antes de revelar.${skipped.length ? ` Sin cuenta todavía: ${[...new Set(skipped)].join(", ")}` : ""}`;
  } else {
    c.note = `${added} reseña${added === 1 ? "" : "s"} importada${added === 1 ? "" : "s"}${skipped.length ? `; sin cuenta todavía: ${[...new Set(skipped)].join(", ")}` : ""}.`;
  }
  await saveDraft(db, groupId, d);
  await audit(db, groupId, ownerId, "import_cycle", { title: c.title, reviews: added, isOpen: !!c.isOpen });
  return c.note;
}
