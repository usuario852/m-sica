/** Contrato verificable del análisis de reseñas. Este archivo no llama a ninguna IA. */
export interface OriginalReview {
  userId: string;
  name: string;
  color: string;
  rating: number;
  body: string;
}

export interface ReviewPortrait {
  userId: string;
  name: string;
  color: string;
  rating: number;
  idea: string;
  destaco: string;
  cuestiono: string;
  estilo: string;
  quote: string | null;
}

export interface SupportedQuote { userId: string; name: string; quote: string }
export interface SharedPoint { theme: string; evidence: SupportedQuote[] }
export interface ContrastPoint { question: string; evidence: SupportedQuote[] }
export interface ReviewReading {
  version: 1;
  fingerprint: string;
  createdAt: string;
  participants: number;
  partialExcerpts: number;
  portraits: ReviewPortrait[];
  shared: SharedPoint[];
  contrasts: ContrastPoint[];
  scope: "todo_el_grupo" | "por_secciones";
}

const text = (value: unknown, max = 240) => typeof value === "string"
  ? value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max)
  : "";

/** Nunca se muestran citas inventadas ni se permite adjudicar una opinión a otro integrante. */
export function verifiedQuote(raw: unknown, original: OriginalReview): string | null {
  const q = text(raw, 190);
  // Exigir coincidencia LITERAL, sin normalizar la reseña; no se permiten fragmentos demasiado genéricos.
  return q.length >= 12 && original.body.includes(q) ? q : null;
}

/** IDs y notas siempre salen de PostgreSQL, nunca de lo que diga el modelo. */
export function verifyPortraits(raw: unknown, originals: OriginalReview[]): ReviewPortrait[] {
  const proposed = Array.isArray(raw) ? raw : [];
  const byId = new Map(proposed.map((o: any) => [String(o?.id ?? ""), o]));
  return originals.map((r) => {
    const item: any = byId.get(r.userId) ?? {};
    const idea = text(item.idea, 340);
    const destaco = text(item.destaco, 240);
    const cuestiono = text(item.cuestiono, 240);
    const estilo = text(item.estilo, 220);
    return {
      userId: r.userId, name: r.name, color: r.color, rating: r.rating,
      idea: idea || "El Rajao todavía no identificó una idea central con suficiente claridad.",
      destaco, cuestiono, estilo, quote: verifiedQuote(item.cita, r),
    };
  });
}

/** Toda coincidencia debe aportar extractos literales de DOS autores diferentes. */
export function verifyShared(raw: unknown, originals: OriginalReview[]): SharedPoint[] {
  const byId = new Map(originals.map((r) => [r.userId, r]));
  const seen = new Set<string>();
  return (Array.isArray(raw) ? raw : []).flatMap((entry: any) => {
    const theme = text(entry?.tema, 190);
    const quotes: SupportedQuote[] = [];
    const used = new Set<string>();
    for (const e of Array.isArray(entry?.evidencias) ? entry.evidencias : []) {
      const id = String(e?.id ?? "");
      const original = byId.get(id);
      if (!original || used.has(id)) continue;
      const quote = verifiedQuote(e?.cita, original);
      if (quote) { quotes.push({ userId: id, name: original.name, quote }); used.add(id); }
    }
    const signature = quotes.map((q) => q.userId).sort().join("|") + ":" + theme.toLowerCase();
    if (!theme || quotes.length < 2 || seen.has(signature)) return [];
    seen.add(signature);
    return [{ theme, evidence: quotes.slice(0, 4) }];
  }).slice(0, 4);
}

export function verifyContrasts(raw: unknown, originals: OriginalReview[]): ContrastPoint[] {
  const byId = new Map(originals.map((r) => [r.userId, r]));
  return (Array.isArray(raw) ? raw : []).flatMap((entry: any) => {
    const question = text(entry?.pregunta, 180);
    const evidence: SupportedQuote[] = [];
    const used = new Set<string>();
    for (const e of Array.isArray(entry?.evidencias) ? entry.evidencias : []) {
      const id = String(e?.id ?? "");
      const original = byId.get(id);
      if (!original || used.has(id)) continue;
      const quote = verifiedQuote(e?.cita, original);
      if (quote) { evidence.push({ userId: id, name: original.name, quote }); used.add(id); }
    }
    return question && evidence.length >= 2 ? [{ question, evidence: evidence.slice(0, 4) }] : [];
  }).slice(0, 3);
}
