"use client";

import { useEffect, useRef, useState } from "react";
import { buzz, sfx } from "@/lib/sfx";
import { autoSaveDraftAction } from "@/app/actions";

const INSPIRATION_PROMPTS = [
  { label: "⚡ Lo mejor del disco", text: "¿Qué tema o momento te atrapó de inmediato?" },
  { label: "🔊 Sonido y producción", text: "¿Qué te pareció la mezcla, los instrumentos y la voz?" },
  { label: "💭 Atmósfera y vibra", text: "¿Qué vibra, época o emoción te transmitió este álbum?" },
  { label: "🔁 ¿Lo volverías a oír?", text: "¿Es un disco para guardar en favoritos o solo de una escucha?" },
];

/** Editor de reseña con "frase destacada", guardado automático en servidor + backup local y disparadores de inspiración. */
export default function QuotePicker({
  defaultBody,
  defaultQuote,
  slug,
  cycleId,
}: {
  defaultBody: string;
  defaultQuote: string;
  slug?: string;
  cycleId?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [body, setBody] = useState(defaultBody);
  const [quote, setQuote] = useState(defaultQuote);
  const [sug, setSug] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [quoteBusy, setQuoteBusy] = useState(false);
  const [err, setErr] = useState("");
  const [quoteErr, setQuoteErr] = useState("");
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [hasLocalBackup, setHasLocalBackup] = useState(false);
  const saveTimer = useRef<NodeJS.Timeout | null>(null);

  const localKey = slug && cycleId ? `musica_draft_${slug}_${cycleId}` : null;

  // Comprobar backup local si el cuerpo inicial estaba vacío
  useEffect(() => {
    if (!localKey || defaultBody.trim()) return;
    try {
      const saved = localStorage.getItem(localKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.body && parsed.body.trim()) {
          setHasLocalBackup(true);
        }
      }
    } catch {
      // Ignorar errores de localStorage
    }
  }, [localKey, defaultBody]);

  const restoreLocalBackup = () => {
    if (!localKey) return;
    try {
      const saved = localStorage.getItem(localKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.body) {
          setBody(parsed.body);
          if (parsed.quote) setQuote(parsed.quote);
          sfx.click();
          buzz(10);
          setHasLocalBackup(false);
          scheduleSave(parsed.body, parsed.quote ?? quote);
        }
      }
    } catch {
      setHasLocalBackup(false);
    }
  };

  const scheduleSave = (currentBody: string, currentQuote: string) => {
    // Backup instantáneo local
    if (localKey && typeof window !== "undefined") {
      try {
        localStorage.setItem(localKey, JSON.stringify({ body: currentBody, quote: currentQuote, time: Date.now() }));
      } catch {
        // Ignorar
      }
    }

    if (!slug || !cycleId) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSaveStatus("Escribiendo...");
    saveTimer.current = setTimeout(async () => {
      try {
        setSaveStatus("Guardando borrador...");
        const res = await autoSaveDraftAction(slug, cycleId, currentBody, currentQuote);
        if (res?.ok) {
          setSaveStatus(`✓ Guardado a las ${res.savedAt}`);
        }
      } catch {
        setSaveStatus(null);
      }
    }, 1500);
  };

  const handleBodyChange = (newBody: string) => {
    setBody(newBody);
    scheduleSave(newBody, quote);
  };

  const handleQuoteChange = (newQuote: string) => {
    setQuote(newQuote);
    scheduleSave(body, newQuote);
  };

  const insertPrompt = (promptText: string) => {
    sfx.click();
    buzz(8);
    const separator = body.trim() ? "\n\n" : "";
    const updated = `${body.trim()}${separator}• ${promptText}\n`;
    setBody(updated);
    scheduleSave(updated, quote);
    setTimeout(() => {
      if (ref.current) {
        ref.current.focus();
        ref.current.setSelectionRange(updated.length, updated.length);
      }
    }, 50);
  };

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (body !== defaultBody && (!saveStatus || !saveStatus.startsWith("✓"))) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [body, defaultBody, saveStatus]);

  async function polish() {
    if (!slug) return;
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/oido/polish", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, text: body }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setSug(j.text);
      sfx.click();
      buzz(6);
    } catch (e: any) { setErr(e?.message || "No se pudo."); } finally { setBusy(false); }
  }

  async function generateAIQuote() {
    if (!slug) return;
    if (!body.trim()) {
      setQuoteErr("Escribe primero tu reseña.");
      return;
    }
    setQuoteBusy(true); setQuoteErr("");
    try {
      const r = await fetch("/api/oido/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, text: body }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      if (j.quote) {
        setQuote(j.quote);
        scheduleSave(body, j.quote);
        sfx.kick();
        buzz(8);
      }
    } catch (e: any) { setQuoteErr(e?.message || "No se pudo sugerir la frase."); } finally { setQuoteBusy(false); }
  }

  function useSelection() {
    const el = ref.current;
    if (!el) return;
    const sel = body.slice(el.selectionStart, el.selectionEnd).trim();
    if (sel) {
      const trimmed = sel.slice(0, 280);
      setQuote(trimmed);
      scheduleSave(body, trimmed);
      sfx.click();
      buzz(6);
    }
  }

  return (
    <div className="stack">
      {hasLocalBackup && (
        <div
          className="card row"
          style={{
            alignItems: "center",
            justifyContent: "space-between",
            background: "rgba(58, 91, 255, 0.12)",
            border: "1px solid rgba(58, 91, 255, 0.35)",
            padding: "10px 14px",
            borderRadius: 14,
            gap: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontSize: "1.2rem" }} aria-hidden="true">💾</span>
            <span className="small">Tienes un borrador anterior guardado en este navegador.</span>
          </div>
          <div className="row" style={{ gap: 6 }}>
            <button type="button" className="btn small" onClick={restoreLocalBackup}>
              Restaurar
            </button>
            <button
              type="button"
              className="btn ghost small"
              onClick={() => {
                sfx.click();
                buzz(6);
                if (localKey) localStorage.removeItem(localKey);
                setHasLocalBackup(false);
              }}
            >
              Descartar
            </button>
          </div>
        </div>
      )}

      <div>
        <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline", marginBottom: 4 }}>
          <label htmlFor="body" style={{ fontSize: "1.1rem", fontWeight: 700, margin: 0 }}>Reseña</label>
          {saveStatus && (
            <span className="small muted" style={{ fontSize: "0.78rem", color: saveStatus.startsWith("✓") ? "#10b981" : "inherit" }}>
              {saveStatus}
            </span>
          )}
        </div>
        <textarea
          id="body"
          name="body"
          ref={ref}
          value={body}
          onChange={(e) => handleBodyChange(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
              e.preventDefault();
              sfx.kick();
              buzz(10);
              const form = e.currentTarget.form;
              if (form) {
                const submitBtn = form.querySelector('button[value="submit"]') as HTMLButtonElement;
                if (submitBtn) submitBtn.click();
                else form.requestSubmit();
              }
            }
          }}
          maxLength={8000}
          placeholder="Con una frase basta. Nadie la lee hasta la revelación."
        />

        {/* Sugerencias de inspiración para romper el bloqueo del escritor */}
        {!body.trim() && (
          <div className="stack-s" style={{ marginTop: 10 }}>
            <span className="small muted" style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
              💡 ¿No sabes qué decir? Toca una para empezar:
            </span>
            <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
              {INSPIRATION_PROMPTS.map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="btn ghost small"
                  style={{
                    fontSize: "0.78rem",
                    padding: "5px 10px",
                    borderRadius: 20,
                    background: "rgba(255, 255, 255, 0.04)",
                  }}
                  onClick={() => insertPrompt(p.text)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="row" style={{ justifyContent: "space-between", alignItems: "center", marginTop: 6, flexWrap: "wrap", gap: 8 }}>
          <div className="row" style={{ alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <p className="hint num" style={{ margin: 0, fontWeight: 700 }}>
              {(() => {
                const words = body.trim() ? body.trim().split(/\s+/).length : 0;
                const chars = body.length;
                return `${words} ${words === 1 ? "palabra" : "palabras"} · ${chars} caracteres`;
              })()}
            </p>
            {(() => {
              const words = body.trim() ? body.trim().split(/\s+/).length : 0;
              if (words === 0) return null;
              if (words < 10) return <span style={{ fontSize: "0.78rem", color: "#f59e0b", fontWeight: 600 }}>💡 Cuéntanos un poco más</span>;
              if (words < 35) return <span style={{ fontSize: "0.78rem", color: "#10b981", fontWeight: 600 }}>✓ Buena longitud</span>;
              return <span style={{ fontSize: "0.78rem", color: "#3A5BFF", fontWeight: 600 }}>🔥 Gran detalle</span>;
            })()}
            <span className="small muted" style={{ fontSize: "0.74rem" }}>⌨️ Ctrl+Enter para enviar</span>
          </div>
          {slug && (
            <button
              type="button"
              className="btn ghost small"
              onClick={polish}
              disabled={busy || body.trim().length < 15}
              aria-busy={busy}
              style={{
                borderColor: busy ? "#3A5BFF" : undefined,
                boxShadow: busy ? "0 0 12px rgba(58, 91, 255, 0.3)" : undefined,
                transition: "all 0.2s ease",
              }}
            >
              {busy ? "🪄 Ordenando…" : "🪄 Ordenar mis ideas con Oído"}
            </button>
          )}
        </div>
        {err && <p className="hint" role="alert">{err}</p>}
        {sug && (
          <div className="panel stack-s" style={{ marginTop: 10 }}>
            <p className="small" style={{ fontWeight: 700 }}>Tus ideas, ordenadas (no agrega opiniones ni cambia tu nota):</p>
            <p style={{ whiteSpace: "pre-wrap" }}>{sug}</p>
            <div className="row">
              <button
                type="button"
                className="btn small"
                onClick={() => {
                  sfx.click();
                  buzz(8);
                  setBody(sug);
                  scheduleSave(sug, quote);
                  setSug(null);
                }}
              >
                Usar este texto
              </button>
              <button type="button" className="btn ghost small" onClick={() => { sfx.click(); buzz(6); setSug(null); }}>
                Dejar el mío
              </button>
            </div>
          </div>
        )}
      </div>

      <div>
        <label htmlFor="quote" style={{ fontWeight: 700 }}>Frase destacada (opcional)</label>
        <input
          id="quote"
          name="quote"
          type="text"
          value={quote}
          onChange={(e) => handleQuoteChange(e.target.value)}
          maxLength={280}
          placeholder="Ej. El disco más atmosférico del año..."
        />
        <div className="row" style={{ marginTop: 8, gap: 8, flexWrap: "wrap" }}>
          {slug && (
            <button
              type="button"
              className="btn ghost small"
              onClick={generateAIQuote}
              disabled={quoteBusy || !body.trim()}
              aria-busy={quoteBusy}
              style={{
                borderColor: quoteBusy ? "#10b981" : undefined,
                boxShadow: quoteBusy ? "0 0 12px rgba(16, 185, 129, 0.3)" : undefined,
                transition: "all 0.2s ease",
              }}
            >
              {quoteBusy ? "✨ Generando frase…" : "✨ Sugerir frase con IA"}
            </button>
          )}
          <button type="button" className="btn ghost small" onClick={useSelection}>Usar texto seleccionado</button>
          {quote && (
            <button
              type="button"
              className="btn ghost small"
              onClick={() => {
                sfx.click();
                buzz(6);
                setQuote("");
                scheduleSave(body, "");
              }}
            >
              Quitar frase
            </button>
          )}
        </div>
        {quoteErr && <p className="hint" role="alert" style={{ color: "var(--danger)" }}>{quoteErr}</p>}
        <p className="hint" style={{ marginTop: 6 }}>
          Una frase corta que resuma lo que piensas. Sale destacada junto a tu nombre en la revelación. Si la dejas vacía, Oído tomará una frase representativa de tu reseña.
        </p>
      </div>
    </div>
  );
}
