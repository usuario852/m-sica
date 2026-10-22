"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RevealPayload } from "@/lib/domain/reveal";
import { inkOn } from "@/lib/people";
import { albumGround } from "@/lib/albumTheme";
import { buzz, sfx } from "@/lib/sfx";
import Disc from "./Disc";

type Order = "arrival" | "asc" | "desc";
const SCENE_MS = 7000;
const NEUTRAL = { c: "#17151c", on: "#f4f4f2" };
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/**
 * La revelación: cada nota entra con el color de quien la puso, en un círculo que se abre desde el disco.
 * El disco de arriba se llena una porción por persona. Al final: media, barras y compartir.
 */
export default function FourPerspectives({ payload, autoplay, exitHref, groupName, aiSummary }: { payload: RevealPayload; autoplay: boolean; exitHref: string; groupName: string; aiSummary?: React.ReactNode }) {
  const [order, setOrder] = useState<Order>("arrival");
  const [idx, setIdx] = useState(0);
  const [prev, setPrev] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [withNames, setWithNames] = useState(false);
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState("");
  const celebratedEnd = useRef(false);
  const reduce = useRef(false);
  const sx = useRef<number | null>(null);
  const swiped = useRef(false);

  const people = useMemo(() => {
    const p = [...payload.perspectives];
    if (order === "asc") p.sort((a, b) => a.rating - b.rating);
    if (order === "desc") p.sort((a, b) => b.rating - a.rating);
    return p;
  }, [payload.perspectives, order]);

  const scenes = useMemo(() => ["open", ...people.map((_, i) => `p${i}`), "compare", "end"], [people]);
  const last = scenes.length - 1;
  const go = useCallback((n: number) => setIdx((cur) => { const j = Math.max(0, Math.min(last, n)); if (j !== cur) { setPrev(cur); sfx.whoosh(0.3); } return j; }), [last]);
  const manual = useCallback((n: number) => { setPlaying(false); sfx.click(); buzz(6); go(n); }, [go]);

  useEffect(() => {
    reduce.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (autoplay && !reduce.current) setPlaying(true);
  }, [autoplay]);
  useEffect(() => {
    if (!playing) return;
    if (idx >= last) { setPlaying(false); return; }
    const t = setTimeout(() => go(idx + 1), SCENE_MS);
    return () => clearTimeout(t);
  }, [playing, idx, last, go]);
  useEffect(() => {
    const onHide = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);

  const sceneOf = (i: number) => scenes[i] ?? "open";
  const personAt = (i: number) => { const s = sceneOf(i); return s.startsWith("p") ? people[Number(s.slice(1))] : null; };
  const scene = sceneOf(idx);
  const person = personAt(idx);
  const pIndex = person ? Number(scene.slice(1)) : -1;
  const ag = useMemo(() => albumGround(payload.album.palette), [payload.album.palette]);
  const DARK = ag ? { c: ag.bg, on: ag.ink } : NEUTRAL;
  const groundOf = (i: number) => { const p = personAt(i); return p ? { c: p.color, on: inkOn(p.color) } : DARK; };
  const g = groundOf(idx);
  const pg = groundOf(prev);
  const revealedCount = scene === "open" ? 0 : person ? pIndex + 1 : people.length;

  useEffect(() => {
    const label = scene === "open" ? "Inicio" : person ? `Nota de ${person.name}: ${fmt(person.rating)}` : scene === "compare" ? "El grupo" : "Cierre";
    setStatus(`Escena ${idx + 1} de ${scenes.length}: ${label}`);
    if ((scene === "compare" || scene === "end") && !celebratedEnd.current) {
      celebratedEnd.current = true;
      sfx.celebrate();
      buzz(18);
    }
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

  const getShareText = useCallback(() => {
    const s = payload.stats;
    let text = `🎧 ${payload.album.title}, de ${payload.album.artist}\n${groupName}: ${fmt(s.mean)} de media (${s.votes} notas)`;
    if (withNames) text += "\n" + payload.perspectives.map((p) => `${p.name} ${fmt(p.rating)}`).join(", ");
    return text;
  }, [payload.stats, payload.album, groupName, withNames, payload.perspectives]);

  async function share() {
    sfx.click();
    buzz(6);
    const text = getShareText();
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: payload.album.title, text });
      } else {
        const wa = `https://wa.me/?text=${encodeURIComponent(text)}`;
        window.open(wa, "_blank", "noopener,noreferrer");
      }
    } catch { /* canceló */ }
  }

  async function copySummary() {
    sfx.click();
    buzz(8);
    const text = getShareText();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      sfx.celebrate();
      buzz(16);
      setTimeout(() => setCopied(false), 2600);
    } catch {
      const wa = `https://wa.me/?text=${encodeURIComponent(text)}`;
      window.open(wa, "_blank", "noopener,noreferrer");
    }
  }

  const onDown = (e: React.PointerEvent) => { sx.current = e.clientX; swiped.current = false; };
  const onUp = (e: React.PointerEvent) => {
    if (sx.current === null) return;
    const dx = e.clientX - sx.current;
    sx.current = null;
    if (Math.abs(dx) > 48) { swiped.current = true; manual(dx < 0 ? idx + 1 : idx - 1); }
  };
  const tap = (n: number) => { if (swiped.current) { swiped.current = false; return; } manual(n); };
  const empty = ["#ffffff", "#f4f4f2"].includes(g.on.toLowerCase()) ? "rgba(255,255,255,.16)" : "rgba(21,17,15,.16)";
  const top = [...people].sort((a, b) => b.rating - a.rating)[0];
  const groupTop = useMemo(() => {
    const sc = new Map<string, { points: number; votes: number }>();
    for (const p of payload.perspectives) p.top.forEach((t, i) => { const e = sc.get(t) ?? { points: 0, votes: 0 }; e.points += p.top.length - i; e.votes += 1; sc.set(t, e); });
    return [...sc.entries()].map(([title, e]) => ({ title, ...e })).sort((a, b) => b.points - a.points || b.votes - a.votes).slice(0, 3);
  }, [payload.perspectives]);
  const low = [...people].sort((a, b) => a.rating - b.rating)[0];

  return (
    <section className="fp2" style={{ background: pg.c, color: g.on }} onPointerDown={onDown} onPointerUp={onUp} aria-roledescription="presentación" aria-label="Revelación">
      <div key={`w${idx}`} className="fp2-wipe" style={{ background: g.c }} aria-hidden="true" />
      <div className="fp2-grain" aria-hidden="true" />
      <div className="fp2-top">
        <Disc slices={people.map((p, i) => ({ color: p.color, filled: i < revealedCount }))} size={60} ink={g.on} hole={g.c} empty={empty} stroke={4} holeR={14} label={`${revealedCount} de ${people.length} notas reveladas`} />
        <div className="row" style={{ gap: 0 }}>
          <button type="button" className="fp-btn" onClick={() => { setPlaying((v) => !v); sfx.click(); buzz(6); }} aria-pressed={playing} aria-label={playing ? "Pausar el avance automático" : "Avanzar solo"}>
            {playing ? <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3v14H7zM14 5h3v14h-3z" fill="currentColor" /></svg> : <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>}
          </button>
          <Link className="fp-btn" href={exitHref} aria-label="Salir"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></Link>
        </div>
      </div>
      <p className="sr" role="status" aria-live="polite">{status}</p>

      <div className="fp2-scene">
        <button type="button" className="fp-tap l" aria-label="Escena anterior" onClick={() => tap(idx - 1)} disabled={idx === 0} />
        <button type="button" className="fp-tap r" aria-label="Siguiente escena" onClick={() => tap(idx + 1)} disabled={idx === last} />
        <div className="fp2-inner" key={`${scene}-${order}`}>
          {scene === "open" && (
            <>
              {payload.album.coverUrl /* eslint-disable-next-line @next/next/no-img-element */ ? (
                <img
                  className="fp2-cover"
                  src={payload.album.coverUrl}
                  alt={`Portada de ${payload.album.title}`}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.src = `/api/cover/${encodeURIComponent(payload.album.title)}`;
                  }}
                />
              ) : (
                <div className="cover-ph fp2-cover">Sin portada</div>
              )}
              <h1 className="display-m">{payload.album.title}</h1>
              <p style={{ fontSize: "1.1rem", fontWeight: 600 }}>
                {payload.album.artist}.{payload.picker ? ` Lo trajo ${payload.picker.name}.` : ""} Ya cerró la semana: a ver qué dijeron.
              </p>
              <div style={{ position: "relative", zIndex: 3, maxWidth: 280 }}>
                <label htmlFor="ord" style={{ fontWeight: 700 }}>Orden</label>
                <select id="ord" value={order} onChange={(e) => setOrder(e.target.value as Order)}>
                  <option value="arrival">Como fueron entregando</option>
                  <option value="asc">De la nota más baja a la más alta</option>
                  <option value="desc">De la más alta a la más baja</option>
                </select>
              </div>
            </>
          )}

          {person && (
            <div className="fp2-person">
              <p className="fp2-name">{person.name}</p>
              <p className="fp2-score big-num" aria-label={`Nota ${fmt(person.rating)} de 10`} style={{ fontSize: Number.isInteger(person.rating) ? undefined : "clamp(9rem, 56vw, 15rem)" }}>{fmt(person.rating)}</p>
              {person.top.length > 0 ? (
                <ol className="fp2-ptop" aria-label={`Top de ${person.name}`}>{person.top.slice(0, 5).map((t, i) => <li key={t}><b>{i + 1}</b>{t}</li>)}</ol>
              ) : person.favTrack ? <p className="fp2-fav">Su tema: <strong>{person.favTrack}</strong></p> : null}
              {person.quote ? <blockquote className="fp2-quote">“{person.quote}”</blockquote> : <p className="fp2-quote" style={{ opacity: 0.85 }}>No dejó frase. Su reseña completa está al final.</p>}
            </div>
          )}

          {scene === "compare" && (
            <div className="fp2-compare">
              <p style={{ fontWeight: 800, fontSize: "1.8rem", letterSpacing: "-0.035em", lineHeight: 1 }}>{payload.album.title} queda con</p>
              <p className="big-num" style={{ fontSize: "clamp(7rem, 44vw, 11rem)" }}>{fmt(payload.stats.mean)}</p>
              <div className="fp2-bars" role="img" aria-label={`Notas: ${people.map((p) => `${p.name} ${fmt(p.rating)}`).join(", ")}`}>
                {people.map((p) => (
                  <div key={p.userId} className="fp2-bar">
                    <span className="fp2-bar-name">{p.name}</span>
                    <span className="fp2-track"><span style={{ width: `${p.rating * 10}%`, background: p.color }} /></span>
                    <span className="big-num" style={{ fontSize: "1.2rem", letterSpacing: "-0.02em", textAlign: "right" }}>{fmt(p.rating)}</span>
                  </div>
                ))}
              </div>
              {groupTop.length > 0 && (
                <div className="fp2-gtop">
                  <p style={{ fontWeight: 800 }}>El top del grupo</p>
                  <ol>{groupTop.map((t, i) => <li key={t.title}><b>{i + 1}</b>{t.title}<span className="small"> {t.votes} de {people.length}</span></li>)}</ol>
                </div>
              )}
              {people.length >= 2 && top.rating !== low.rating && <p style={{ fontWeight: 600 }}>La más alta fue de {top.name}; la más baja, de {low.name}.</p>}
              {payload.abstained.length > 0 && <p className="small">Sin reseña, con permiso del propietario: {payload.abstained.map((a) => a.name).join(", ")}.</p>}
              {aiSummary}
            </div>
          )}

          {scene === "end" && (
            <div className="fp2-compare" style={{ position: "relative", zIndex: 3 }}>
              <p style={{ fontWeight: 800, fontSize: "2rem", letterSpacing: "-0.04em", lineHeight: 1 }}>Eso fue {payload.album.title}.</p>
              <p style={{ fontWeight: 600 }}>{payload.stats.summary}</p>
              <div className="row" style={{ justifyContent: "center", gap: 10, width: "100%", maxWidth: 440, flexWrap: "wrap", margin: "14px 0 6px" }}>
                <button
                  type="button"
                  className="btn big"
                  onClick={share}
                  style={{ background: g.on, color: g.c, flex: "1 1 180px", minWidth: 160 }}
                >
                  Mandar a WhatsApp
                </button>
                <button
                  type="button"
                  className="btn big ghost"
                  onClick={copySummary}
                  style={{
                    borderColor: g.on,
                    color: g.on,
                    flex: "1 1 160px",
                    minWidth: 140,
                    background: copied ? "rgba(16, 185, 129, 0.22)" : "transparent",
                    transition: "background 0.2s ease, border-color 0.2s ease",
                  }}
                >
                  {copied ? "✓ Copiado" : "📋 Copiar texto"}
                </button>
              </div>
              <label className="toggle" style={{ margin: 0, alignSelf: "flex-start" }}>
                <input type="checkbox" checked={withNames} onChange={(e) => { sfx.click(); buzz(6); setWithNames(e.target.checked); }} />Incluir la nota de cada uno
              </label>
              <div className="row">
                <Link className="btn ghost" href={exitHref} style={{ color: g.on, borderColor: g.on }}>Leer las reseñas completas</Link>
                <button type="button" className="btn ghost" onClick={() => manual(0)} style={{ color: g.on, borderColor: g.on }}>Ver de nuevo</button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="fp2-foot">
        <button type="button" className="fp2-nav" onClick={() => manual(idx - 1)} disabled={idx === 0} aria-label="Anterior" style={{ borderColor: g.on, color: g.on }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
        </button>
        <span style={{ fontWeight: 700, fontVariantNumeric: "normal" }}>{idx + 1} de {scenes.length}</span>
        <button type="button" className="fp2-nav" onClick={() => manual(idx + 1)} disabled={idx === last} aria-label="Siguiente" style={{ background: g.on, color: g.c, borderColor: g.on }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        </button>
      </div>
    </section>
  );
}
