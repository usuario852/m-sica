"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RevealPayload } from "@/lib/domain/reveal";
import { contrast, hexToRgb } from "@/lib/color";

/** Tinta (blanco o casi negro) con el mejor contraste sobre el color de una persona; siempre >= 4.5:1. */
function inkFor(hex: string): string {
  const c = hexToRgb(hex);
  return contrast([255, 255, 255], c) >= contrast([11, 13, 12], c) ? "#ffffff" : "#0b0d0c";
}

type Order = "arrival" | "asc" | "desc";
const SCENE_MS = 7000;

export default function FourPerspectives({ payload, autoplay, exitHref, groupName }: { payload: RevealPayload; autoplay: boolean; exitHref: string; groupName: string }) {
  const [order, setOrder] = useState<Order>("arrival");
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [withNames, setWithNames] = useState(false);
  const [status, setStatus] = useState("");
  const reduce = useRef(false);
  const sx = useRef<number | null>(null);
  const swiped = useRef(false);

  const people = useMemo(() => {
    const p = [...payload.perspectives];
    if (order === "asc") p.sort((a, b) => a.rating - b.rating);
    if (order === "desc") p.sort((a, b) => b.rating - a.rating);
    return p;
  }, [payload.perspectives, order]);

  const scenes = useMemo(() => ["open", ...people.map((_, i) => `p${i}`), "compare", "summary", "end"], [people]);
  const last = scenes.length - 1;
  const go = useCallback((n: number) => setIdx(Math.max(0, Math.min(last, n))), [last]);
  const manual = useCallback((n: number) => { setPlaying(false); go(n); }, [go]);

  useEffect(() => {
    reduce.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (autoplay && !reduce.current) setPlaying(true);
  }, [autoplay]);

  // avance automático: se detiene ante cualquier interacción y al perder el foco
  useEffect(() => {
    if (!playing) return;
    if (idx >= last) { setPlaying(false); return; }
    const t = setTimeout(() => setIdx((i) => Math.min(last, i + 1)), SCENE_MS);
    return () => clearTimeout(t);
  }, [playing, idx, last]);
  useEffect(() => {
    const onHide = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);

  const scene = scenes[idx];
  const pIndex = scene.startsWith("p") ? Number(scene.slice(1)) : -1;
  const person = pIndex >= 0 ? people[pIndex] : null;

  useEffect(() => {
    const label = scene === "open" ? "Inicio" : person ? `Perspectiva de ${person.name}` : scene === "compare" ? "Comparación" : scene === "summary" ? "Resumen" : "Cierre";
    setStatus(`Escena ${idx + 1} de ${scenes.length}: ${label}`);
  }, [idx, scene, person, scenes.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "SELECT" || tag === "INPUT") return;
      if (e.key === "ArrowRight" || (e.key === " " && tag !== "BUTTON")) { e.preventDefault(); manual(idx + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); manual(idx - 1); }
      else if (e.key.toLowerCase() === "p") setPlaying((v) => !v);
      else if (e.key.toLowerCase() === "r") manual(0);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [idx, manual]);

  async function share() {
    const s = payload.stats;
    let text = `${payload.album.title} — ${payload.album.artist}\nMedia del grupo ${groupName}: ${s.mean.toFixed(1)}/10 (${s.votes} votos)`;
    if (withNames) text += "\n" + payload.perspectives.map((p) => `${p.name}: ${p.rating}`).join(" · ");
    try {
      if (navigator.share) await navigator.share({ title: payload.album.title, text });
      else { await navigator.clipboard.writeText(text); setStatus("Texto copiado. Pégalo en WhatsApp."); }
    } catch { /* el usuario canceló */ }
  }

  const maxBar = 10;
  const ink = person ? inkFor(person.color) : null;
  const tint = person && ink ? ({ ["--s-bg" as string]: person.color, ["--s-fg" as string]: ink, ["--s-muted" as string]: ink, ["--s-accent" as string]: ink, ["--s-on" as string]: person.color } as React.CSSProperties) : undefined;
  const onDown = (e: React.PointerEvent) => { sx.current = e.clientX; swiped.current = false; };
  const onUp = (e: React.PointerEvent) => {
    if (sx.current === null) return;
    const dx = e.clientX - sx.current;
    sx.current = null;
    if (Math.abs(dx) > 48) { swiped.current = true; manual(dx < 0 ? idx + 1 : idx - 1); }
  };
  const tap = (n: number) => { if (swiped.current) { swiped.current = false; return; } manual(n); };
  return (
    <section className={`fp ${person ? "solo" : ""}`} style={tint} onPointerDown={onDown} onPointerUp={onUp} aria-roledescription="presentación" aria-label="Four Perspectives">
      <div className="fp-bars" aria-hidden="true">
        {scenes.map((_, i) => (
          <i key={i} className={i < idx ? "done" : i === idx ? `now ${playing ? "playing" : ""}` : ""} style={{ ["--dur" as string]: `${SCENE_MS}ms` }}>{i === idx && <b key={`${idx}-${playing}`} />}</i>
        ))}
      </div>
      <div className="fp-top">
        <span className="fp-label" aria-hidden="true">{payload.album.title}</span>
        <div className="row" style={{ gap: 0 }}>
          <button type="button" className="fp-btn" onClick={() => setPlaying((v) => !v)} aria-pressed={playing} aria-label={playing ? "Pausar avance automático" : "Activar avance automático"}>{playing ? "❚❚" : "▶"}</button>
          <Link className="fp-btn" href={exitHref} aria-label="Salir de Four Perspectives">✕</Link>
        </div>
      </div>
      <p className="sr" role="status" aria-live="polite">{status}</p>

      <div className="fp-scene">
        <button type="button" className="fp-tap l" aria-label="Escena anterior" onClick={() => tap(idx - 1)} disabled={idx === 0} />
        <button type="button" className="fp-tap r" aria-label="Siguiente escena" onClick={() => tap(idx + 1)} disabled={idx === last} />
        <div className={`fp-inner ${person ? "person" : ""}`} key={`${scene}-${order}`}>
          {scene === "open" && (
            <>
              {payload.album.coverUrl /* eslint-disable-next-line @next/next/no-img-element */ ? <span className="fp-dim" style={{ borderRadius: "var(--r-m)" }}><img className="fp-cover" src={payload.album.coverUrl} alt={`Portada de ${payload.album.title}`} referrerPolicy="no-referrer" /></span> : <div className="cover-ph fp-cover">Sin portada</div>}
              <div>
                <h1 style={{ fontSize: "clamp(1.6rem, 5vw, 2.8rem)" }}>{payload.album.title}</h1>
                <p className="muted" style={{ fontSize: "1.1rem", marginTop: 4 }}>{payload.album.artist}</p>
              </div>
              <p style={{ fontSize: "clamp(1.3rem, 4vw, 2rem)", fontWeight: 700 }}>
                {payload.perspectives.length === 4 ? "Cuatro escuchas. Cuatro perspectivas." : `${payload.perspectives.length} escuchas. ${payload.perspectives.length} perspectivas.`}
              </p>
              <div style={{ position: "relative", zIndex: 3 }}>
                <label htmlFor="ord" className="fp-label" style={{ display: "block", marginBottom: 6 }}>Orden de los capítulos</label>
                <select id="ord" value={order} onChange={(e) => setOrder(e.target.value as Order)} style={{ minWidth: 220 }}>
                  <option value="arrival">Por orden de entrega</option>
                  <option value="asc">De menor a mayor nota</option>
                  <option value="desc">De mayor a menor nota</option>
                </select>
              </div>
              <p className="muted small">Toca la derecha para avanzar · ← → en teclado</p>
            </>
          )}

          {person && (
            <>
              <div className="fp-cardwrap">
                <div className="fp-back" aria-hidden="true" />
                <div className="fp-card">
                  <div className="fp-card-head"><h2>{person.name}</h2><span>Perspectiva {pIndex + 1} de {people.length}</span></div>
                  <div className="fp-score" aria-label={`Nota ${person.rating} de 10`}>{person.rating}<small>/10</small></div>
                </div>
              </div>
              {person.quote ? (
                <blockquote className="fp-person-quote">“{person.quote}”</blockquote>
              ) : (
                <p className="fp-person-quote" style={{ opacity: 0.85 }}>No compartió una frase destacada.</p>
              )}
            </>
          )}

          {scene === "compare" && (
            <>
              <p className="fp-label">El grupo</p>
              <div className="fp-score">{payload.stats.mean.toFixed(1)}<small>/10 media</small></div>
              <div className="dots" role="img" aria-label={`Notas: ${people.map((p) => `${p.name} ${p.rating}`).join(", ")}`}>
                {people.map((p) => (
                  <div key={p.userId} style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%", gap: 4 }}>
                    <span className="num small"><strong>{p.rating}</strong></span>
                    <span style={{ height: `${(p.rating / maxBar) * 88}%`, minHeight: 6 }} />
                    <span className="small muted" style={{ maxWidth: 64, overflow: "hidden", textOverflow: "ellipsis" }}>{p.name}</span>
                  </div>
                ))}
              </div>
              <p className="num">{payload.stats.votes} voto{payload.stats.votes === 1 ? "" : "s"} · mínimo {payload.stats.min} · máximo {payload.stats.max} · dispersión {payload.stats.spread.toFixed(1)}</p>
              {payload.abstained.length > 0 && <p className="muted small">Sin reseña (excepción del propietario): {payload.abstained.map((a) => a.name).join(", ")}</p>}
            </>
          )}

          {scene === "summary" && (
            <>
              <p className="fp-label">Resumen</p>
              <p style={{ fontSize: "clamp(1.2rem, 3.4vw, 1.8rem)", fontWeight: 600, maxWidth: "28ch" }}>{payload.stats.summary}</p>
              <span className="ai-tag">Resumen estadístico calculado, sin IA</span>
              <p className="muted small" style={{ maxWidth: "40ch" }}>Las frases anteriores son fragmentos literales de cada reseña, elegidos por su autor. Nada de esto está inventado.</p>
            </>
          )}

          {scene === "end" && (
            <>
              {payload.album.coverUrl /* eslint-disable-next-line @next/next/no-img-element */ ? <img className="fp-cover" src={payload.album.coverUrl} alt="" referrerPolicy="no-referrer" style={{ width: "min(46vw, 220px)" }} /> : null}
              <div>
                <h2>{payload.album.title}</h2>
                <p className="muted">{payload.album.artist}</p>
              </div>
              <div className="fp-score" style={{ fontSize: "clamp(4rem, 16vw, 7rem)" }}>{payload.stats.mean.toFixed(1)}<small>/10</small></div>
              <p className="num muted">{people.map((p) => `${p.name} ${p.rating}`).join(" · ")}</p>
              <div className="row" style={{ justifyContent: "center", position: "relative", zIndex: 3 }}>
                <button type="button" className="btn" onClick={share}>Compartir por WhatsApp</button>
                <button type="button" className="btn ghost" onClick={() => manual(0)}>Repetir</button>
                <Link className="btn ghost" href={exitHref}>Leer reseñas completas</Link>
              </div>
              <div className="row" style={{ position: "relative", zIndex: 3 }}>
                <input id="wn" type="checkbox" checked={withNames} onChange={(e) => setWithNames(e.target.checked)} style={{ width: 22, height: 22 }} />
                <label htmlFor="wn" style={{ margin: 0 }}>Incluir la nota de cada persona al compartir</label>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="fp-foot">
        <button type="button" className="fp-btn" onClick={() => manual(idx - 1)} disabled={idx === 0}>← Atrás</button>
        <span className="fp-pos">{idx + 1} / {scenes.length} · desliza</span>
        <button type="button" className="fp-btn" onClick={() => manual(idx + 1)} disabled={idx === last}>Siguiente →</button>
      </div>
    </section>
  );
}
