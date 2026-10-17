"use client";
import { useRef, useState } from "react";

/** Editor de reseña con "frase destacada": se elige seleccionando texto de la propia reseña (nunca se inventa). */
export default function QuotePicker({ defaultBody, defaultQuote, slug }: { defaultBody: string; defaultQuote: string; slug?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [body, setBody] = useState(defaultBody);
  const [quote, setQuote] = useState(defaultQuote);
  const valid = !quote || body.includes(quote);
  const [sug, setSug] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function polish() {
    if (!slug) return;
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/oido/polish", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, text: body }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setSug(j.text);
    } catch (e: any) { setErr(e?.message || "No se pudo."); } finally { setBusy(false); }
  }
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
        <div className="row" style={{ justifyContent: "space-between", marginTop: 6 }}>
          <p className="hint num" style={{ margin: 0 }}>{body.trim() ? body.trim().split(/\s+/).length : 0} palabras</p>
          {slug && <button type="button" className="btn ghost small" onClick={polish} disabled={busy || body.trim().length < 15} aria-busy={busy}>{busy ? "Ordenando…" : "Ordenar mis ideas con Oído"}</button>}
        </div>
        {err && <p className="hint" role="alert">{err}</p>}
        {sug && (
          <div className="panel stack-s" style={{ marginTop: 10 }}>
            <p className="small" style={{ fontWeight: 700 }}>Tus ideas, ordenadas (no agrega opiniones ni cambia tu nota):</p>
            <p style={{ whiteSpace: "pre-wrap" }}>{sug}</p>
            <div className="row">
              <button type="button" className="btn small" onClick={() => { setBody(sug); setSug(null); }}>Usar este texto</button>
              <button type="button" className="btn ghost small" onClick={() => setSug(null)}>Dejar el mío</button>
            </div>
          </div>
        )}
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
