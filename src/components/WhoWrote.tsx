"use client";
import { useState } from "react";
import type { WhoQ } from "@/lib/domain/games";
import { buzz, sfx } from "@/lib/sfx";

/** "¿Quién escribió esto?": una frase real de una reseña ya revelada; adivinas de quién es. */
export default function WhoWrote({ qs }: { qs: WhoQ[] }) {
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  if (qs.length === 0) return <p>Hacen falta reseñas reveladas de al menos dos personas para jugar.</p>;
  const done = i >= qs.length;
  if (done) {
    const shareToWhatsApp = () => {
      buzz(12);
      sfx.click();
      const text = `🕵️ Jugué a «¿Quién escribió esto?» en el Club de Música y saqué ${score} de ${qs.length} aciertos reconociendo las frases de la tribu!`;
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    };

    return (
      <div className="stack-s">
        <p className="big-num" style={{ fontSize: "3.4rem" }}>{score} de {qs.length}</p>
        <p style={{ fontWeight: 600 }}>{score === qs.length ? "Los conoces de memoria." : score >= qs.length / 2 ? "Nada mal: los tienes bastante leídos." : "Hay que leerse más."}</p>
        <div className="row" style={{ gap: 8, flexWrap: "wrap", marginTop: 6 }}>
          <button type="button" className="btn small" onClick={shareToWhatsApp} style={{ background: "#25D366", color: "#053d1b", fontWeight: 800 }}>
            💬 Compartir en WhatsApp
          </button>
          <button type="button" className="btn ghost small" onClick={() => { setI(0); setPick(null); setScore(0); }}>
            Jugar otra vez
          </button>
        </div>
      </div>
    );
  }
  const q = qs[i];
  return (
    <div className="stack" aria-live="polite">
      <p className="small muted">Frase {i + 1} de {qs.length}, de la reseña de {q.album}</p>
      <blockquote className="who-quote">“{q.text}”</blockquote>
      <div className="who-opts">
        {q.options.map((o) => {
          const state = pick === null ? "" : o === q.answer ? "ok" : o === pick ? "bad" : "";
          return (
            <button
              key={o}
              type="button"
              className={`who-opt ${state}`}
              disabled={pick !== null}
              onClick={() => {
                setPick(o);
                if (o === q.answer) {
                  buzz(10);
                  sfx.click();
                  setScore((s) => s + 1);
                } else {
                  buzz(18);
                  sfx.kick();
                }
              }}
            >
              {o}
            </button>
          );
        })}
      </div>
      {pick !== null && (
        <div className="row" style={{ justifyContent: "space-between" }}>
          <p style={{ fontWeight: 700 }}>{pick === q.answer ? "Bien visto." : `Era de ${q.answer}.`}</p>
          <button type="button" className="btn" onClick={() => { setI(i + 1); setPick(null); }}>{i + 1 < qs.length ? "Siguiente" : "Ver resultado"}</button>
        </div>
      )}
    </div>
  );
}
