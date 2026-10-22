import "server-only";
import type { Db } from "../db";
import { DomainError, invalid } from "./errors";
import { audit, listMembers, requireOwner } from "./groups";
import { normKey } from "./cycles";
import { parseChat, musicOnly, albumLinks, type WaMsg } from "../import/whatsapp";
import { callOpenAI } from "../ai/oido";
import { requestAlbumResearch } from "../ai/workQueue";
import { findRating, nearbyRating } from "../import/ratings";
import { cycleWindows, windowLines } from "../import/cycleWindows";
import { originalEvidence, ratingOptions, type OriginalMessage, type RatingOption } from "../import/reviewEvidence";
import { suggestExplicitCorrection } from "../import/ratingContext";
import { assessScoreIntent } from "../import/scoreIntent";
import { validateSemanticFlags, flagsForReview, type SemanticFlag } from "../import/semanticReview";
import { unresolvedEvidence, type UnresolvedEvidence } from "../import/unresolvedEvidence";

/**
 * Importador del chat de WhatsApp. Solo el líder lo usa. A ChatGPT le llegan SOLO los mensajes musicales
 * (recomendaciones, reseñas, notas, tops); el resto del chat se descarta en el servidor sin guardarse.
 * El texto de cada reseña se arma con los mensajes originales (ChatGPT solo dice cuáles son), y la nota
 * tiene que aparecer escrita en esos mensajes; si no, queda vacía para que el líder la complete.
 */
export interface DraftReview { who: string; rating: number | null; ratingRaw: string | null; top: string[]; text: string; include: boolean; evidence?: OriginalMessage[]; ratingOptions?: RatingOption[]; ratingMessageId?: number | null; needsRatingReview?: boolean; suggestedRatingMessageId?: number | null; suggestionReason?: string | null }
export interface DraftCycle { key: string; date: string; picker: string; title: string; artist: string; ytm: string | null; reviews: DraftReview[]; status: "pending" | "imported" | "skipped"; note?: string; isOpen?: boolean; importedCycleId?: string }
export interface Draft { unresolvedEvidence?: UnresolvedEvidence[]; unresolvedRemaining?: number; diagnostics?: { totalMessages: number; analyzedMessages: number; linkCount: number; possibleRatings: number; linkedRatings: number; truncatedMessages: number }; createdAt: string; people: { name: string; messages: number }[]; mapping: Record<string, string | null>; cycles: DraftCycle[] }

const KEY = (g: string) => `import:${g}`;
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

export async function buildDraft(db: Db, ownerId: string, groupId: string, raw: string, identify?: (url: string) => Promise<{ title: string | null; artist: string | null } | null>, options: { preselected?: boolean } = {}): Promise<Draft> {
  await requireOwner(db, ownerId, groupId);
  if (raw.length > 3_000_000) throw invalid("El chat es demasiado grande para importarlo de una vez.");
  const all = parseChat(raw);
  if (all.length < 5) throw invalid("No reconocí el formato del chat. Sube el zip que exporta WhatsApp (Exportar chat, sin archivos o con archivos).");
  // La vista previa del navegador permite incluir mensajes sin términos musicales.
  // No volver a descartarlos aquí: el dueño ya aprobó exactamente qué enviar.
  const music = options.preselected ? all : musicOnly(all);
  const links = albumLinks(music);
  // Un recomendador puede haber enviado solo UN enlace: jamás eliminarlo por pocos mensajes.
  const people = [...all.reduce((m, x) => m.set(x.who, (m.get(x.who) ?? 0) + 1), new Map<string, number>())]
    .filter(([name]) => !/^‎?t[uú]$/i.test(name) && !all.some((x) => x.who === name && /cifrados de extremo a extremo/.test(x.text)))
    .map(([name, messages]) => ({ name, messages }));
  // Identificación externa OPCIONAL: las pruebas no hacen peticiones a la red.
  const evidence = new Map<number, { title: string; artist: string }>();
  if (identify) for (const link of links.slice(0, 15)) {
    const data = await identify(link.url).catch(() => null);
    if (data?.title && data?.artist) evidence.set(link.id, { title: data.title, artist: data.artist });
  }
  // Procesamiento profundo por ventanas de ciclo: no se recortan reseñas a 1.500 caracteres.
  // Los mensajes enormes se señalan para revisión en lugar de enviarlos parcialmente.
  const windows = cycleWindows(music, links);
  if (windows.length > 24) throw invalid("El historial contiene demasiados fragmentos para una sola revisión. Selecciona menos semanas.");
  const extracted: any[] = [];
  const unresolved: number[] = [];
  const secondPass = new Map<number, SemanticFlag[] | null>();
  for (const window of windows) {
    if (window.oversize) { unresolved.push(...window.messages.map(m=>m.id)); continue; }
    const enriched = windowLines(window) + "\n\n" + window.messages.filter(m=>evidence.has(m.id)).map(m=>`[${m.id}] METADATOS DEL ENLACE: ${evidence.get(m.id)!.artist} — ${evidence.get(m.id)!.title}`).join("\n");
    const result = await callOpenAI(db, ownerId, groupId, "import", {
      system: `Ayudas a pasar el historial de un club de música de WhatsApp a una app. Cada semana alguien recomienda un álbum (casi siempre con un enlace de YouTube Music, Spotify o texto) y el sábado siguiente cada uno da su reseña, una nota sobre 10 y un top de canciones.
Te paso SOLO mensajes musicales con su número de mensaje entre corchetes.
Devuelve JSON {"cycles":[{"date":"YYYY-MM-DD (día en que se recomendó)","picker":"nombre tal cual en el chat","album":"título","artist":"artista","link_msg":número o null,"isOpen":true o false (true si este álbum es la recomendación más reciente del chat y todavía está en curso o no se ha cerrado la semana),"reviews":[{"who":"nombre tal cual","rating_msg":número o null,"rating":número (entre 1 y 10) o null,"top":["canción", "..."],"msgs":[números de los mensajes que forman su reseña]}]}]}.
Reglas de oro:
1. Una persona puede haber escrito su reseña en varios mensajes consecutivos: incluye en "msgs" todos los números de mensaje que pertenezcan a su reseña.
2. La nota puede estar escrita como '8.5/10', '8 de 10', 'nota: 9', 'le doy 7.5', 'un 8 para mí', o el número en una línea. Extrae la nota en 'rating' y el número de mensaje donde aparece en 'rating_msg'. Si no hay nota, déjala como null.
3. Normalmente SOLO se envía el enlace de álbum/lista, sin título: usa los METADATOS DEL ENLACE si aparecen y siempre cita "link_msg". Un enlace a una CANCIÓN o VIDEO individual no prueba que se recomendó un álbum: nunca lo conviertas en ciclo sin otras evidencias claras.
4. Si el disco no tiene enlace, extrae igualmente título y artista.
5. No inventes nada; si no sabes título o artista, déjalo como "".
6. Ordena los ciclos por fecha ascendente.
7. Analiza solamente este fragmento. No inventes ciclos si no hay evidencia de recomendación. Conserva TODOS los ids de mensajes que componen una reseña.`,
      user: enriched,
      maxOut: 5000,
    }, 240_000);
    if (Array.isArray(result.cycles)) {
      const allowed = new Set(window.messages.map(m=>m.id));
      // Independent adversarial pass: it can flag doubtful evidence, but never invent or change scores.
      // If the second call fails, all ratings from this window require owner confirmation.
      let flags: SemanticFlag[] | null = null;
      try {
        const review = await callOpenAI(db, ownerId, groupId, "import_review", {
          system: `Eres un auditor crítico INDEPENDIENTE de un importador musical. Revisa la conversación ORIGINAL y la primera extracción. Detecta notas sarcásticas, hipotéticas, citadas, de aspectos parciales, correcciones contradictorias y confusiones de álbum o autor. No inventes notas ni reseñas. Devuelve únicamente JSON {"flags":[{"messageId": número de mensaje original, "reason": "explicación breve y específica"}]}. Si no hay problemas devuelve {"flags":[]}. Marca el mensaje concreto que origina la duda; no inventes ids.`,
          user: JSON.stringify({ messages: windowLines(window), firstPass: result.cycles }),
          maxOut: 1500,
        }, 240_000);
        flags = validateSemanticFlags(review, allowed);
      } catch { flags = null; }
      for (const message of window.messages) secondPass.set(message.id, flags);

      for (const cycle of result.cycles) {
        if (!cycle || typeof cycle !== "object") continue;
        const rawReviews = Array.isArray(cycle.reviews) ? cycle.reviews : [];
        const reviews = rawReviews.map((r: any) => ({ ...r,
          msgs: (Array.isArray(r.msgs) ? r.msgs : []).filter((id: unknown) => typeof id === "number" && allowed.has(id)),
          rating_msg: typeof r.rating_msg === "number" && allowed.has(r.rating_msg) ? r.rating_msg : null,
        }));
        extracted.push({ ...cycle, link_msg: typeof cycle.link_msg === "number" && allowed.has(cycle.link_msg) ? cycle.link_msg : null, reviews });
      }
    }
  }
  // Deduplicación conservadora: los fragmentos contiguos del mismo ciclo pueden repetirlo.
  const seen = new Map<string, any>();
  for (const c of extracted) {
    // Mismo álbum+artista+fecha = mismo ciclo, aunque cada ventana cite (o no) el mensaje del enlace.
    // Sin título identificable se conserva el enlace como clave para no fusionar discos distintos.
    const titleKey = n(String(c.album ?? "")) && n(String(c.artist ?? "")) ? `${n(String(c.album))}::${n(String(c.artist))}` : `link:${String(c.link_msg ?? "")}`;
    const key = `${String(c.date ?? "")}::${titleKey}`;
    const prior = seen.get(key);
    if (!prior) { seen.set(key, c); continue; }
    if (prior.link_msg == null && c.link_msg != null) prior.link_msg = c.link_msg;
    if (c.isOpen === true) prior.isOpen = true;
    const merged = [...(Array.isArray(prior.reviews) ? prior.reviews : []), ...(Array.isArray(c.reviews) ? c.reviews : [])];
    prior.reviews = merged.filter((r: any, i: number) => merged.findIndex((x: any) => String(x.who) === String(r.who) && JSON.stringify(x.msgs) === JSON.stringify(r.msgs)) === i);
  }
  const out = { cycles: [...seen.values()].sort((a,b)=>String(a.date??"").localeCompare(String(b.date??""))) };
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
      const text = own.map((m) => m.text.trim()).join("\n\n");
      // Solo números evidentes en el chat; la IA no puede inventar una nota.
      const rm = typeof r.rating_msg === "number" ? byId.get(r.rating_msg) : undefined;
      const detected = findRating([...(rm && rm.who === who ? [rm] : []), ...own]) ?? nearbyRating(all, who, ids);
      const original = originalEvidence(music, ids, who);
      const options = ratingOptions(all, ids, who);
      const differentRatings = new Set(options.map(o => o.rating));
      const riskyOptions = options.filter(o => assessScoreIntent(all, o.messageId, who).intent !== "explicit");
      const riskyDetected = detected && assessScoreIntent(all, detected.messageId, who).intent !== "explicit";
      const reviewIds = [...ids, ...(rm && rm.who === who ? [rm.id] : [])];
      const reviewFlags = reviewIds.map(id => secondPass.get(id)).filter((x): x is SemanticFlag[] | null => x !== undefined);
      const semantic = reviewFlags.length ? flagsForReview(reviewFlags.some(x => x === null) ? null : reviewFlags.flatMap(x => x ?? []), reviewIds, detected?.messageId ?? null) : { review: true, reason: "No hay segunda revisión verificada para esta reseña." };
      const ambiguous = differentRatings.size > 1 || riskyOptions.length > 0 || Boolean(riskyDetected) || semantic.review;
      const suggestion = ambiguous && riskyOptions.length === 0 && !riskyDetected ? suggestExplicitCorrection(all, options, who) : null;
      const rating = ambiguous ? null : (detected?.rating ?? null);
      const ratingRaw = ambiguous ? null : (detected?.raw ?? null);
      if (!text && rating === null) return null;
      const top = (Array.isArray(r.top) ? r.top : []).map((x: any) => String(x).trim()).filter(Boolean).slice(0, 20);
      return { who, rating, ratingRaw, top, text, include: text.length <= 8000, evidence: original, ratingOptions: options, ratingMessageId: ambiguous ? null : (detected?.messageId ?? null), needsRatingReview: ambiguous, suggestedRatingMessageId: suggestion?.messageId ?? null, suggestionReason: (riskyOptions.length || riskyDetected) ? "Posible ironía, negación o hipótesis: revisar los mensajes originales antes de registrar una nota." : semantic.reason ?? suggestion?.reason ?? null };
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
      note: !String(c.album ?? "").trim() || !String(c.artist ?? "").trim() ? "Identificación incompleta: confirmar título y artista antes de importar." : undefined,
      isOpen,
    };
  });
  for (const c of cycles) for (const who of [c.picker, ...c.reviews.map((r) => r.who)]) {
    if (who && !people.some((p) => p.name === who)) people.push({ name: who, messages: 1 });
  }
  const members = await listMembers(db, groupId);
  const mapping: Record<string, string | null> = {};
  for (const p of people) {
    const pn = n(p.name).split(" ")[0];
    const hit = members.find((m) => pn.length >= 3 && (n(m.display_name).split(" ").includes(pn) || n(m.username) === pn || n(m.display_name).startsWith(pn)));
    mapping[p.name] = hit?.user_id ?? null;
  }
  const allRatings = all.filter((m) => !!findRating([m])).length;
  const usedRatingIds = new Set<number>();
  for (const c of (Array.isArray(out.cycles) ? out.cycles : [])) for (const r of (Array.isArray(c.reviews) ? c.reviews : [])) {
    if (typeof r.rating_msg === "number") usedRatingIds.add(r.rating_msg);
  }
  const diagnostics = {
    totalMessages: all.length, analyzedMessages: music.length, linkCount: links.length,
    possibleRatings: allRatings, linkedRatings: usedRatingIds.size,
    truncatedMessages: unresolved.length + music.filter((m) => m.text.length > 8000 && !unresolved.includes(m.id)).length,
  };
  // An independent inbox catches score-bearing messages missed by the first pass.
  // Only selected messages are retained; no automatic attribution or insertion occurs.
  const linked = new Set<number>();
  for (const c of out.cycles ?? []) for (const r of c.reviews ?? []) {
    // Review text may be linked even when its numeric score was missed.
    // Only a cited rating message counts as a linked score.
    if (typeof r.rating_msg === "number") linked.add(r.rating_msg);
  }
  const flagged = new Map<number, string>();
  for (const [id, flags] of secondPass) for (const flag of flags ?? []) {
    if (flag.messageId === id) flagged.set(id, flag.reason);
  }
  const inbox = unresolvedEvidence(music, linked, flagged);
  const draft: Draft = { createdAt: new Date().toISOString(), people, mapping, cycles, diagnostics,
    unresolvedEvidence: inbox.items, unresolvedRemaining: inbox.remaining };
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
export interface ImportMode { addMissing?: boolean; replaceImported?: boolean }

/**
 * Aplicación incremental y segura: añade solo lo que falta por defecto. Nunca reabre
 * revelaciones pasadas ni transforma un disco activo que ya tenga datos.
 */
export async function approveCycle(db: Db, ownerId: string, groupId: string, key: string, deps: {
  findAlbum: (title: string, artist: string) => Promise<{ cover: string | null; tracks: { n: number; title: string; lengthMs: number | null }[]; releaseDate: string | null; label: string | null; genres: string[]; id: number } | null>;
  fallbackAlbum?: (title: string, artist: string) => Promise<{ cover: string | null; mbid?: string | null; tracks?: { n: number; title: string; lengthMs: number | null }[]; releaseDate?: string | null; label?: string | null; genres?: string[] } | null>;
  palette: (url: string) => Promise<string[] | null>;
}, mode: ImportMode = {}) {
  await requireOwner(db, ownerId, groupId);
  const addMissing = mode.addMissing !== false;
  const replaceImported = mode.replaceImported === true;
  if (!addMissing && !replaceImported) throw invalid("Selecciona si deseas añadir reseñas nuevas o corregir las importadas.");
  const d = await getDraft(db, groupId);
  const c = d?.cycles.find((x) => x.key === key);
  if (!d || !c) throw invalid("No encontré ese ciclo en la importación.");
  if (!c.title.trim() || !c.artist.trim()) throw invalid("Completa el título y el artista antes de aprobar.");
  const pickerId = d.mapping[c.picker] ?? null;
  if (c.reviews.some(r => r.include && r.text.length > 8000)) throw invalid("Hay reseñas originales de más de 8.000 caracteres. No se recortarán: revísalas antes de importar.");
  if (c.reviews.some(r => r.include && r.needsRatingReview)) throw invalid("Resuelve primero las notas ambiguas o excluye esas reseñas.");
  const reviews = c.reviews.filter((r) => r.include && d.mapping[r.who] && r.rating !== null && r.text.trim());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.date)) throw invalid("Corrige la fecha del álbum.");
  const dateParts = c.date.split("-").map(Number);
  const day = new Date(Date.UTC(dateParts[0], dateParts[1] - 1, dateParts[2]));
  if (day.toISOString().slice(0, 10) !== c.date) throw invalid("La fecha del álbum no existe en el calendario.");
  const when = new Date(`${c.date}T22:00:00-05:00`);
  const dz = await deps.findAlbum(c.title, c.artist).catch(() => null);
  const alternate = deps.fallbackAlbum ? await deps.fallbackAlbum(c.title, c.artist).catch(() => null) : null;
  const cover = alternate?.cover ?? dz?.cover ?? null; // portada original si Cover Art Archive la confirma
  const pal = cover ? await deps.palette(cover).catch(() => null) : null;
  const originalLink = c.ytm?.startsWith("https://") ? c.ytm : null;
  const isYtm = !!originalLink && originalLink.startsWith("https://music.youtube.com/");
  const otherLink = originalLink && !isYtm ? [{ label: new URL(originalLink).hostname.replace("www.", ""), url: originalLink }] : [];
  let added = 0, updated = 0, untouched = 0;
  let importedCycleId: string | null = null;
  await db.tx(async (t) => {
    // Serializa aprobaciones del mismo club: FOR UPDATE sobre ciclos existentes no impide que dos
    // aprobaciones simultáneas inserten el MISMO ciclo nuevo (reproducido en PostgreSQL real).
    await t.query(`SELECT id FROM groups WHERE id=$1 FOR UPDATE`, [groupId]);
    // Identidad: título + artista + fecha; el mismo disco puede volver en otra semana.
    const existing = (await t.query<any>(
      `SELECT c.id, c.status, c.starts_at, a.title, a.artist FROM cycles c JOIN albums a ON a.id=c.album_id
       WHERE c.group_id=$1 FOR UPDATE OF c`, [groupId],
    )).find((x: any) => normKey(x.title) === normKey(c.title) && normKey(x.artist) === normKey(c.artist)
      && Math.abs(new Date(x.starts_at).getTime() - when.getTime()) < 4 * 86_400_000);
    let cycleId: string;
    if (existing) {
      cycleId = existing.id;
      if (c.isOpen && existing.status === "revealed") throw invalid("El álbum ya fue revelado. No puedes reabrirlo al reimportar el chat. Desactiva «Semana activa» para importar solo correcciones históricas.");
      if (!c.isOpen && existing.status !== "revealed") throw invalid("Este álbum sigue activo: no puedes convertirlo en histórico mediante la importación. Usa la revelación del propietario.");
    } else {
      if (!addMissing) throw invalid("Este álbum aún no existe. Marca «Añadir reseñas que aún no existen» para crear su ciclo; no es posible corregir un álbum inexistente.");
      if (!pickerId) throw new DomainError("INVALID", `Asigna a una cuenta al recomendador «${c.picker}» antes de aprobar.`);
      if (c.isOpen) {
        const [open] = await t.query<any>(`SELECT id, status, album_id FROM cycles WHERE group_id=$1 AND status<>'revealed' FOR UPDATE`, [groupId]);
        if (open && (open.status !== "awaiting_album" || open.album_id)) throw invalid("Ya existe un álbum activo. No se reemplazará ni se moverán sus reseñas. Desactiva «Semana activa» o resuelve el ciclo actual antes.");
        if (open && (await t.query(`SELECT 1 FROM reviews WHERE cycle_id=$1 LIMIT 1`, [open.id]))[0]) throw invalid("El ciclo actual tiene reseñas: no se puede reemplazar.");
      }
      const album = await t.query<{ id: string }>(
        `INSERT INTO albums (group_id,title,artist,release_date,label,genres,cover_url,palette,tracklist,ytm_url,ytm_kind,alt_links,source,deezer_id,mbid)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'import',$13,$14) RETURNING id`,
        [groupId, c.title.trim(), c.artist.trim(), alternate?.releaseDate ?? dz?.releaseDate ?? null,
         alternate?.label ?? dz?.label ?? null, alternate?.genres?.length ? alternate.genres : dz?.genres ?? [],
         cover, pal ? JSON.stringify(pal) : null,
         JSON.stringify((alternate?.tracks?.length ? alternate.tracks : dz?.tracks ?? []).map((x) => ({ n: x.n, title: x.title, lengthMs: x.lengthMs }))),
         isYtm ? originalLink : null, isYtm ? "album" : null, JSON.stringify(otherLink), dz ? String(dz.id) : null, alternate?.mbid ?? null],
      );
      const mx = await t.query<{ m: number }>(`SELECT COALESCE(max(ordinal),0)+1 AS m FROM cycles WHERE group_id=$1`, [groupId]);
      if (c.isOpen) {
        const [open] = await t.query<{ id: string }>(`SELECT id FROM cycles WHERE group_id=$1 AND status='awaiting_album' FOR UPDATE`, [groupId]);
        const target = new Date(Date.now() + 7 * 86_400_000);
        if (open) {
          cycleId = open.id;
          await t.query(`UPDATE cycles SET picker_id=$2,album_id=$3,status='listening',starts_at=$4,target_at=$5 WHERE id=$1`, [cycleId, pickerId, album[0].id, when, target]);
        } else {
          const inserted = await t.query<{ id: string }>(
            `INSERT INTO cycles (group_id,ordinal,picker_id,album_id,status,starts_at,target_at) VALUES ($1,$2,$3,$4,'listening',$5,$6) RETURNING id`,
            [groupId, mx[0].m, pickerId, album[0].id, when, target],
          );
          cycleId = inserted[0].id;
        }
      } else {
        const end = new Date(when.getTime() + 7 * 86_400_000);
        const inserted = await t.query<{ id: string }>(
          `INSERT INTO cycles (group_id,ordinal,picker_id,album_id,status,starts_at,target_at,revealed_at,revealed_by)
           VALUES ($1,$2,$3,$4,'revealed',$5,$6,$6,$7) RETURNING id`,
          [groupId, mx[0].m, pickerId, album[0].id, when, end, ownerId],
        );
        cycleId = inserted[0].id;
      }
    }
    importedCycleId = cycleId;
    const hasRealReveal = !!(await t.query(`SELECT 1 FROM reveal_events WHERE cycle_id=$1`, [cycleId]))[0];
    const submittedAt = c.isOpen ? new Date() : new Date(when.getTime() + 7 * 86_400_000);
    for (const r of reviews) {
      const uid = d.mapping[r.who]!;
      const [prior] = await t.query<any>(`SELECT * FROM reviews WHERE cycle_id=$1 AND user_id=$2 FOR UPDATE`, [cycleId, uid]);
      if (prior) {
        if (!replaceImported || !prior.imported || hasRealReveal) { untouched++; continue; }
        const next = { body: r.text.trim().slice(0, 8000), rating: r.rating, top: r.top };
        if (prior.body === next.body && Number(prior.rating) === next.rating && JSON.stringify(prior.top ?? []) === JSON.stringify(next.top)) { untouched++; continue; }
        // Respaldo POR FILA antes de corregir una reconstrucción de WhatsApp.
        await t.query(`INSERT INTO import_review_changes (group_id,cycle_id,user_id,imported_by,old_record,new_record) VALUES ($1,$2,$3,$4,$5,$6)`,
          [groupId, cycleId, uid, ownerId, JSON.stringify(prior), JSON.stringify(next)]);
        await t.query(`INSERT INTO review_revisions (cycle_id,user_id,body,rating) VALUES ($1,$2,$3,$4)`, [cycleId, uid, prior.body, prior.rating]);
        await t.query(`UPDATE reviews SET body=$3,rating=$4,top=$5,fav_track=$6,updated_at=now() WHERE cycle_id=$1 AND user_id=$2`,
          [cycleId, uid, next.body, next.rating, JSON.stringify(next.top), next.top[0] ?? null]);
        if (Number(prior.rating) !== next.rating) {
          await t.query(`INSERT INTO rating_corrections (group_id,cycle_id,user_id,corrected_by,source,previous_rating,corrected_rating,reason)
            VALUES ($1,$2,$3,$4,'reimport',$5,$6,'Reimportación corregida desde el chat de WhatsApp')`, [groupId, cycleId, uid, ownerId, prior.rating, next.rating]);
          await t.query(`DELETE FROM ai_outputs WHERE group_id=$1 AND key = ANY($2::text[])`, [groupId, [`sum:${cycleId}`, `wa:${cycleId}`, `wrapped:${cycleId}`]]);
        }
        updated++;
      } else if (addMissing) {
        await t.query(`INSERT INTO reviews (cycle_id,user_id,body,rating,submitted_at,fav_track,top,imported)
          VALUES ($1,$2,$3,$4,$5,$6,$7,true)`,
          [cycleId, uid, r.text.trim().slice(0, 8000), r.rating, submittedAt, r.top[0] ?? null, JSON.stringify(r.top)]);
        await t.query(`INSERT INTO listening (cycle_id,user_id,listened,listened_at) VALUES ($1,$2,true,$3) ON CONFLICT (cycle_id,user_id) DO NOTHING`, [cycleId, uid, when]);
        added++;
      } else untouched++;
    }
    if (!c.isOpen) await requestAlbumResearch(t, groupId, (await t.query<{ album_id: string }>(`SELECT album_id FROM cycles WHERE id=$1`, [cycleId]))[0].album_id, ownerId);
    // Archivo histórico ordenado, sin alterar la fecha o el estado de revelaciones existentes.
    await t.query(`UPDATE cycles SET ordinal=ordinal+100000 WHERE group_id=$1`, [groupId]);
    await t.query(`UPDATE cycles c SET ordinal=r.rn FROM (SELECT id,row_number() OVER (ORDER BY starts_at,created_at) AS rn FROM cycles WHERE group_id=$1) r WHERE c.id=r.id`, [groupId]);
  });
  c.status = "imported";
  if (importedCycleId) c.importedCycleId = importedCycleId;
  const unmapped = [...new Set(c.reviews.filter((r) => r.include && !d.mapping[r.who]).map((r) => r.who))];
  c.note = `${added} reseña(s) nueva(s), ${updated} reconstrucción(es) corregida(s), ${untouched} sin tocar.${unmapped.length ? ` Sin cuenta: ${unmapped.join(", ")}.` : ""}${c.isOpen ? " El ciclo sigue en escucha; la revelación sigue siendo manual." : ""}`;
  await saveDraft(db, groupId, d);
  await audit(db, groupId, ownerId, "import_cycle", { title: c.title, added, updated, untouched, isOpen: !!c.isOpen });
  return c.note;
}

/** Vincula una nota omitida con una reseña del mismo autor, sin alterar su texto original.
 * En un ciclo ya importado, solo se corrigen reseñas importadas; la revisión queda auditada.
 */
export async function linkUnresolvedRating(db: Db, ownerId: string, groupId: string, messageId: number, cycleKey: string, reviewIndex: number) {
  const { resolveEvidenceLink } = await import('../import/evidenceLink');
  return db.tx(async t => {
    await requireOwner(t, ownerId, groupId);
    // Serializar correcciones del mismo borrador y bloquear aprobaciones concurrentes.
    await t.query(`SELECT id FROM groups WHERE id=$1 FOR UPDATE`, [groupId]);
    const d = await getDraft(t, groupId);
    if (!d) throw invalid('No existe un borrador de WhatsApp.');
    const { message, cycle, review, rating } = resolveEvidenceLink(d, messageId, cycleKey, reviewIndex);
    const targetUser = d.mapping[review.who];
    if (!targetUser) throw invalid('Asigna primero una cuenta al autor de la reseña.');
    const oldRating = review.rating;
    if (cycle.status === 'imported') {
      if (!cycle.importedCycleId) throw invalid('Esta importación antigua no conserva el ID del ciclo. Vuelve a analizar el chat antes de corregirlo.');
      const [row] = await t.query<any>(`SELECT r.body,r.rating,r.imported,c.group_id,c.status
        FROM reviews r JOIN cycles c ON c.id=r.cycle_id
        WHERE r.cycle_id=$1 AND r.user_id=$2 AND c.group_id=$3 FOR UPDATE OF r`, [cycle.importedCycleId, targetUser, groupId]);
      if (!row || !row.imported) throw invalid('Solo pueden corregirse notas de reseñas importadas desde WhatsApp.');
      if (Number(row.rating) !== rating) {
        await t.query(`INSERT INTO review_revisions(cycle_id,user_id,body,rating) VALUES ($1,$2,$3,$4)`, [cycle.importedCycleId,targetUser,row.body,row.rating]);
        await t.query(`UPDATE reviews SET rating=$3,updated_at=now() WHERE cycle_id=$1 AND user_id=$2`, [cycle.importedCycleId,targetUser,rating]);
        // Evidencia permanente: sobrevive aunque se reimporte o elimine el borrador de IA.
        await t.query(`INSERT INTO import_evidence_history
          (group_id,cycle_id,user_id,corrected_by,source_message_id,source_author,source_at,source_text,previous_rating,corrected_rating)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [groupId,cycle.importedCycleId,targetUser,ownerId,message.id,message.who,message.at ?? null,message.text,row.rating,rating]);
        await t.query(`INSERT INTO rating_corrections (group_id,cycle_id,user_id,corrected_by,source,previous_rating,corrected_rating,reason)
          VALUES ($1,$2,$3,$4,'whatsapp_evidence',$5,$6,$7)`, [groupId,cycle.importedCycleId,targetUser,ownerId,row.rating,rating,`Mensaje original de WhatsApp #${message.id}`]);
        // La ficha, el resumen de Oído y el Wrapped cacheados ya no representan las notas vigentes.
        await t.query(`DELETE FROM ai_outputs WHERE group_id=$1 AND key = ANY($2::text[])`,
          [groupId,[`sum:${cycle.importedCycleId}`,`wa:${cycle.importedCycleId}`,`wrapped:${cycle.importedCycleId}`]]);
      }
    } else if (cycle.status === 'skipped') throw invalid('Primero vuelve a incluir este ciclo.');
    review.rating = rating;
    review.ratingRaw = String(rating);
    review.ratingMessageId = messageId;
    review.needsRatingReview = false;
    review.ratingOptions = [...(review.ratingOptions ?? []), { messageId, rating, raw: String(rating), at: message.at, text: message.text }]
      .filter((v,i,a) => a.findIndex(x => x.messageId === v.messageId) === i);
    review.evidence = [...(review.evidence ?? []), { id: message.id, at: message.at, who: message.who, text: message.text }]
      .filter((v,i,a) => a.findIndex(x => x.id === v.id) === i);
    d.unresolvedEvidence = d.unresolvedEvidence?.filter(m => m.id !== messageId);
    await saveDraft(t, groupId, d);
    await audit(t, groupId, ownerId, 'whatsapp_evidence_linked', { cycle: cycle.importedCycleId ?? cycleKey, user: targetUser, messageId, previousRating: oldRating, rating, afterImport: cycle.status === 'imported' });
    return { rating, afterImport: cycle.status === 'imported' };
  });
}
