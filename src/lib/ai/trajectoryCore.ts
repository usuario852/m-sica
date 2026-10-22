import type { TrajectoryEntry } from "../domain/memberTrajectory";

/** La IA puede proponer interpretaciones; únicamente citas verificadas pueden mostrarse como prueba. */
export interface TrajectoryEvidence { cycleId: string; albumTitle: string; quote: string }
export interface TrajectoryObservation { title: string; interpretation: string; evidence: TrajectoryEvidence[] }
export interface TrajectoryReading {
  version: 1;
  fingerprint: string;
  createdAt: string;
  analyzed: number;
  total: number;
  truncated: number;
  observations: TrajectoryObservation[];
}

const clean = (x: unknown, max = 300) => typeof x === "string"
  ? x.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max)
  : "";

/** Dos álbumes DISTINTOS con fragmentos literales. No basta la nota ni un solo texto. */
export function verifyTrajectoryObservations(raw: unknown, entries: TrajectoryEntry[]): TrajectoryObservation[] {
  const allowed = new Map(entries.map((e) => [e.cycleId, e]));
  const out: TrajectoryObservation[] = [];
  const signatures = new Set<string>();
  for (const proposed of Array.isArray(raw) ? raw.slice(0, 10) : []) {
    const title = clean(proposed?.titulo, 120);
    const interpretation = clean(proposed?.lectura, 360);
    const evidence: TrajectoryEvidence[] = [];
    const used = new Set<string>();
    for (const item of Array.isArray(proposed?.evidencias) ? proposed.evidencias : []) {
      const id = String(item?.ciclo ?? "");
      const entry = allowed.get(id);
      if (!entry || used.has(id)) continue;
      const quote = clean(item?.cita, 180);
      if (quote.length < 12 || !entry.body.includes(quote)) continue;
      used.add(id);
      evidence.push({ cycleId: id, albumTitle: entry.albumTitle, quote });
    }
    const signature = `${title.toLowerCase()}:${evidence.map((e) => e.cycleId).sort().join("|")}`;
    if (!title || !interpretation || evidence.length < 2 || signatures.has(signature)) continue;
    signatures.add(signature);
    out.push({ title, interpretation, evidence: evidence.slice(0, 4) });
    if (out.length >= 3) break;
  }
  return out;
}
