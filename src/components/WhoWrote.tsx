"use client";
import { useEffect, useState } from "react";
import type { WhoQ } from "@/lib/domain/games";
import { buzz, sfx } from "@/lib/sfx";

/** "¿Quién escribió esto?": una frase real de una reseña ya revelada; adivinas de quién es. */
export default function WhoWrote({ qs }: { qs: WhoQ[] }) {
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [copied, setCopied] = useState(false);
  const [results, setResults] = useState<boolean[]>([]);

  const isDone = i >= qs.length;

  useEffect(() => {
    if (isDone && qs.length > 0) {
      if (score >= Math.ceil(qs.length / 2)) {
        sfx.celebrate();
        buzz(25);
      } else {
        sfx.kick();
        buzz(15);
      }
    }
  }, [isDone, score, qs.length]);

  if (qs.length === 0) {
    return <p className="muted small">Hacen falta reseñas reveladas de al menos dos personas para jugar.</p>;
  }

  const getShareText = () => {
    const medal = score === qs.length ? "🏆" : score >= qs.length / 2 ? "🕵️" : "🎧";
    return `${medal} Jugué a «¿Quién escribió esto?» en el Club de Música y saqué ${score} de ${qs.length} aciertos reconociendo las frases de la tribu. ¿Puedes superarme?`;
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
          {perfect ? "🏆" : good ? "🕵️" : "🎧"}
        </span>
        <p className="big-num" style={{ fontSize: "3.2rem", margin: "4px 0" }}>
          {score} de {qs.length}
        </p>
        <p style={{ fontWeight: 700, fontSize: "1.1rem", margin: 0 }}>
          {perfect ? "¡Los conoces de memoria!" : good ? "¡Nada mal! Tienes a tus amigos bastante leídos." : "Hay que leerse un poco más."}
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
              title={`Frase ${idx + 1}: ${ok ? "Acertada" : "Fallada"}`}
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
          Frase {i + 1} de {qs.length} · {q.album}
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

      <blockquote className="who-quote" style={{ margin: "6px 0 12px" }}>
        “{q.text}”
      </blockquote>

      <div className="who-opts">
        {q.options.map((o) => {
          const state = pick === null ? "" : o === q.answer ? "ok" : o === pick ? "bad" : "";
          const isCorrectChoice = pick !== null && o === q.answer;
          const isWrongChoice = pick !== null && o === pick && o !== q.answer;

          return (
            <button
              key={o}
              type="button"
              className={`who-opt ${state}`}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
              disabled={pick !== null}
              onClick={() => {
                setPick(o);
                const isCorrect = o === q.answer;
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
          className="row"
          style={{
            justifyContent: "space-between",
            alignItems: "center",
            marginTop: 12,
            padding: "12px 16px",
            borderRadius: 14,
            background: "rgba(255, 255, 255, 0.04)",
            border: "1px solid rgba(255, 255, 255, 0.1)",
          }}
        >
          <p style={{ margin: 0, fontWeight: 700, fontSize: "0.95rem" }}>
            <span style={{ color: pick === q.answer ? "#10b981" : "#f87171" }}>
              {pick === q.answer ? "¡Bien visto!" : "No era de esa persona."}
            </span>{" "}
            Era de <strong>{q.answer}</strong>.
          </p>
          <button
            type="button"
            className="btn small"
            onClick={() => {
              sfx.click();
              buzz(6);
              setI(i + 1);
              setPick(null);
            }}
          >
            {i + 1 < qs.length ? "Siguiente" : "Ver resultado"}
          </button>
        </div>
      )}
    </div>
  );
}
