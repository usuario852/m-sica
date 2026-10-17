"use client";
import { useRef, useState } from "react";

/** Editor de reseña con "frase destacada": se elige seleccionando texto de la propia reseña (nunca se inventa). */
export default function QuotePicker({ defaultBody, defaultQuote }: { defaultBody: string; defaultQuote: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [body, setBody] = useState(defaultBody);
  const [quote, setQuote] = useState(defaultQuote);
  const valid = !quote || body.includes(quote);
  function useSelection() {
    const el = ref.current;
    if (!el) return;
    const sel = body.slice(el.selectionStart, el.selectionEnd).trim();
    if (sel) setQuote(sel.slice(0, 280));
  }
  return (
    <div className="stack">
      <div>
        <label htmlFor="body" style={{ fontSize: "1.1rem", fontWeight: 700 }}>Qué te dejó</label>
        <textarea id="body" name="body" ref={ref} value={body} onChange={(e) => setBody(e.target.value)} maxLength={8000} placeholder="Con una frase basta. Nadie la lee hasta la revelación." />
        <p className="hint num">{body.trim() ? body.trim().split(/\s+/).length : 0} palabras</p>
      </div>
      <div>
        <label htmlFor="quote">Tu frase para la revelación (opcional)</label>
        <input id="quote" name="quote" type="text" value={quote} onChange={(e) => setQuote(e.target.value)} maxLength={280} aria-invalid={!valid} />
        <div className="row" style={{ marginTop: 8 }}>
          <button type="button" className="btn ghost small" onClick={useSelection}>Usar el texto seleccionado</button>
          {quote && <button type="button" className="btn ghost small" onClick={() => setQuote("")}>Quitar</button>}
        </div>
        <p className="hint" style={{ color: valid ? undefined : "var(--danger)" }}>
          {valid ? "Sale tal cual, con tu nombre, cuando se revele. Si la dejas vacía, no se muestra ninguna frase tuya." : "Tiene que ser un trozo exacto de lo que escribiste."}
        </p>
      </div>
    </div>
  );
}
