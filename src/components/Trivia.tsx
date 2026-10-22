"use client";
import { useEffect, useState } from "react";
import type { TriviaQ } from "@/lib/ai/oido";
import { buzz, sfx } from "@/lib/sfx";

/** Trivia del disco: preguntas con datos de las fuentes; al responder, se explica el porqué. */
export default function Trivia({ qs, album }: { qs: TriviaQ[]; album: string }) {
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [copied, setCopied] = useState(false);
  const [results, setResults] = useState<boolean[]>([]);

  const isDone = i >= qs.length;

  useEffect(() => {
    if (isDone) {
      if (score >= Math.ceil(qs.length / 2)) {
        sfx.celebrate();
        buzz(25);
      } else {
        sfx.kick();
        buzz(15);
      }
    }
  }, [isDone, score, qs.length]);

  const getShareText = () => {
    const medal = score === qs.length ? "🏆" : score >= qs.length / 2 ? "🎯" : "🎧";
    return `${medal} Hice la Trivia de «${album}» en el Club de Música y saqué ${score} de ${qs.length} aciertos (${Math.round((score / qs.length) * 100)}%). ¿Puedes superarme?`;
  };

  const copyResult = async () => {
    sfx.click();
    buzz(8);
    try {
      await navigator.clipboard.writeText(getShareText());
      setCopied(true);
      sfx.celebrate();
      buzz(14);
      setTimeout(() => setCopied(false), 3000);
    } catch {}
  };

  const shareToWhatsApp = () => {
    buzz(12);
    sfx.click();
    window.open(`https://wa.me/?text=${encodeURIComponent(getShareText())}`, "_blank", "noopener,noreferrer");
  };

  if (isDone) {
    const perfect = score === qs.length;
    const good = score >= Math.ceil(qs.length / 2);

    return (
      <div className="card stack-s" style={{ padding: "20px 24px", borderRadius: 20, textAlign: "center" }}>
        <span style={{ fontSize: "2.6rem" }} aria-hidden="true">
          {perfect ? "🏆" : good ? "🌟" : "🎧"}
        </span>
        <p className="big-num" style={{ fontSize: "3.2rem", margin: "4px 0" }}>
          {score} de {qs.length}
        </p>
        <p style={{ fontWeight: 700, fontSize: "1.1rem", margin: 0 }}>
          {perfect ? `¡Perfección! Eres el gurú de ${album}.` : good ? `¡Muy bien! Sabes bastante sobre ${album}.` : "¡Buen intento! Ya aprendiste datos nuevos."}
        </p>

        {/* Barra de progreso de aciertos */}
        <div className="row" style={{ justifyContent: "center", gap: 6, margin: "12px 0" }}>
          {results.map((ok, idx) => (
            <span
              key={idx}
              style={{
                width: 14,
                height: 14,
                borderRadius: "50%",
                background: ok ? "#10b981" : "#f87171",
                display: "inline-block",
              }}
              title={`Pregunta ${idx + 1}: ${ok ? "Acertada" : "Fallada"}`}
            />
          ))}
        </div>

        <div className="row" style={{ gap: 8, justifyContent: "center", flexWrap: "wrap", marginTop: 8 }}>
          <button
            type="button"
            className="btn small"
            onClick={shareToWhatsApp}
            style={{
              background: "#25D366",
              color: "#053d1b",
              fontWeight: 800,
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <span>💬 Compartir en WhatsApp</span>
          </button>
          <button type="button" className="btn ghost small" onClick={copyResult}>
            {copied ? "✓ Copiado" : "📋 Copiar texto"}
          </button>
          <button
            type="button"
            className="btn ghost small"
            onClick={() => {
              sfx.click();
              buzz(8);
              setI(0);
              setPick(null);
              setScore(0);
              setResults([]);
            }}
          >
            Jugar otra vez
          </button>
        </div>
      </div>
    );
  }

  const q = qs[i];

  return (
    <div className="stack" aria-live="polite">
      <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
        <p className="small muted" style={{ margin: 0 }}>
          Pregunta {i + 1} de {qs.length}
        </p>
        <div className="row" style={{ gap: 5 }}>
          {qs.map((_, idx) => (
            <span
              key={idx}
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background:
                  idx < results.length
                    ? results[idx]
                      ? "#10b981"
                      : "#f87171"
                    : idx === i
                    ? "var(--accent, #3A5BFF)"
                    : "rgba(255,255,255,0.2)",
                transition: "all 0.2s ease",
              }}
            />
          ))}
        </div>
      </div>

      <p className="who-quote" style={{ fontSize: "1.25rem", margin: "6px 0 12px" }}>{q.q}</p>

      <div className="stack-s">
        {q.options.map((o, k) => {
          const st = pick === null ? "" : k === q.answer ? "ok" : k === pick ? "bad" : "";
          const isCorrectChoice = pick !== null && k === q.answer;
          const isWrongChoice = pick !== null && k === pick && k !== q.answer;

          return (
            <button
              key={k}
              type="button"
              className={`who-opt ${st}`}
              style={{
                textAlign: "left",
                padding: "10px 18px",
                borderRadius: 20,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
              disabled={pick !== null}
              onClick={() => {
                setPick(k);
                const isCorrect = k === q.answer;
                setResults((prev) => [...prev, isCorrect]);
                if (isCorrect) {
                  buzz(10);
                  sfx.click();
                  setScore((s) => s + 1);
                } else {
                  buzz(18);
                  sfx.kick();
                }
              }}
            >
              <span>{o}</span>
              {isCorrectChoice && <span style={{ color: "#10b981", fontWeight: 800 }}>✓</span>}
              {isWrongChoice && <span style={{ color: "#f87171", fontWeight: 800 }}>✕</span>}
            </button>
          );
        })}
      </div>

      {pick !== null && (
        <div
          className="stack-s"
          style={{
            marginTop: 12,
            padding: "12px 16px",
            borderRadius: 14,
            background: "rgba(255, 255, 255, 0.04)",
            border: "1px solid rgba(255, 255, 255, 0.1)",
          }}
        >
          <p style={{ margin: 0, fontSize: "0.95rem" }}>
            <strong style={{ color: pick === q.answer ? "#10b981" : "#f87171" }}>
              {pick === q.answer ? "¡Exacto!" : "No era esa."}
            </strong>{" "}
            {q.why}
          </p>
          <div style={{ marginTop: 8 }}>
            <button
              type="button"
              className="btn"
              onClick={() => {
                sfx.click();
                buzz(6);
                setI(i + 1);
                setPick(null);
              }}
            >
              {i + 1 < qs.length ? "Siguiente pregunta" : "Ver mi resultado final"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
