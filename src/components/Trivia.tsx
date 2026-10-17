"use client";
import { useState } from "react";
import type { TriviaQ } from "@/lib/ai/oido";

/** Trivia del disco: preguntas con datos de las fuentes; al responder, se explica el porqué. */
export default function Trivia({ qs, album }: { qs: TriviaQ[]; album: string }) {
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  if (i >= qs.length) {
    return (
      <div className="stack-s">
        <p className="big-num" style={{ fontSize: "3.2rem" }}>{score} de {qs.length}</p>
        <p style={{ fontWeight: 600 }}>{score === qs.length ? `Sabes todo de ${album}.` : score >= qs.length / 2 ? "Bien: ya sabes más que la mayoría." : "Ahora ya sabes un poco más."}</p>
        <button type="button" className="btn" onClick={() => { setI(0); setPick(null); setScore(0); }}>Jugar otra vez</button>
      </div>
    );
  }
  const q = qs[i];
  return (
    <div className="stack" aria-live="polite">
      <p className="small muted">Pregunta {i + 1} de {qs.length}</p>
      <p className="who-quote" style={{ fontSize: "1.25rem" }}>{q.q}</p>
      <div className="stack-s">
        {q.options.map((o, k) => {
          const st = pick === null ? "" : k === q.answer ? "ok" : k === pick ? "bad" : "";
          return <button key={k} type="button" className={`who-opt ${st}`} style={{ textAlign: "left", padding: "10px 18px", borderRadius: 20 }} disabled={pick !== null} onClick={() => { setPick(k); if (k === q.answer) setScore((s) => s + 1); }}>{o}</button>;
        })}
      </div>
      {pick !== null && (
        <div className="stack-s">
          <p><strong>{pick === q.answer ? "Exacto." : "No era esa."}</strong> {q.why}</p>
          <button type="button" className="btn" onClick={() => { setI(i + 1); setPick(null); }}>{i + 1 < qs.length ? "Siguiente" : "Ver resultado"}</button>
        </div>
      )}
    </div>
  );
}
