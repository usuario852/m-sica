"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RevealPayload, Perspective } from "@/lib/domain/reveal";
import type { WrappedData } from "@/lib/domain/wrapped";
import { inkOn } from "@/lib/people";
import { albumGround } from "@/lib/albumTheme";
import { buzz, sfx } from "@/lib/sfx";

type Order = "arrival" | "asc" | "desc";
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const PAPER = { bg: "#F4F0E6", fg: "#15110F" };
const INK = { bg: "#15110F", fg: "#F4F0E6" };

interface Scene { key: string; dur: number; bg: string; fg: string; kind: "intro" | "person" | "avg" | "wk" | "end"; p?: Perspective; i?: number; node?: React.ReactNode }

function CountUp({ to, ms = 750, onDone }: { to: number; ms?: number; onDone?: () => void }) {
  const [v, setV] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setV(to); done.current?.(); return; }
    let raf = 0; const t0 = performance.now();
    const step = (t: number) => { const p = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - p, 3); setV(p < 1 ? Math.round(e * to * 2) / 2 : to); if (p < 1) raf = requestAnimationFrame(step); else done.current?.(); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return <>{fmt(v)}</>;
}
const Words = ({ text, delay = 0 }: { text: string; delay?: number }) => <>{text.split(" ").map((w, i) => <span key={i} className="wr-word" style={{ animationDelay: `${delay + i * 85}ms` }}>{w} </span>)}</>;

/**
 * La revelación tipo Wrapped. Primero las notas: la portada se parte, cada pedazo se voltea y su color se abre a toda
 * la pantalla con la nota y la frase. Luego el promedio con los pedazos juntos, y después lo que dijeron: en qué
 * coincidieron, dónde chocaron, el tema de la semana, la palabra más repetida, quién le atinó y más.
 */
export default function WrappedReveal({
  payload,
  wrapped,
  autoplay,
  exitHref,
  groupName,
  slug,
  aiSummary,
  resumeAt = 0,
  predictionWinner,
}: {
  payload: RevealPayload;
  wrapped: WrappedData;
  autoplay: boolean;
  exitHref: string;
  groupName: string;
  slug: string;
  aiSummary?: React.ReactNode;
  resumeAt?: number;
  predictionWinner?: { name: string; color: string; guess: number; diff: number } | null;
}) {
  const [order, setOrder] = useState<Order>("arrival");
  // Si la persona la interrumpió antes, se reanuda en la escena donde quedó.
  const [idx, setIdx] = useState(Math.max(0, resumeAt));
  const [playing, setPlaying] = useState(false);
  const [withNames, setWithNames] = useState(false);
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState("");
  const [landed, setLanded] = useState(-1);
  const [wave, setWave] = useState<{ x: number; y: number; out: boolean } | null>(null);
  const celebratedEnd = useRef(false);
  const reduce = useRef(false);
  const stage = useRef<HTMLElement>(null);
  const cells = useRef<(HTMLDivElement | null)[]>([]);

  const people = useMemo(() => {
    const p = [...payload.perspectives];
    if (order === "asc") p.sort((a, b) => a.rating - b.rating);
    if (order === "desc") p.sort((a, b) => b.rating - a.rating);
    return p;
  }, [payload.perspectives, order]);
  const ag = useMemo(() => albumGround(payload.album.palette), [payload.album.palette]);
  const BASE = ag ? { bg: ag.bg, fg: ag.ink } : INK;
  const n = people.length;
  const cols = n <= 2 ? Math.max(1, n) : n === 3 ? 3 : n === 4 ? 2 : 3;
  const rows = Math.max(1, Math.ceil(n / cols));
  const hi = [...people].sort((a, b) => b.rating - a.rating)[0];
  const lo = [...people].sort((a, b) => a.rating - b.rating)[0];
  const W = wrapped;

  const scenes: Scene[] = useMemo(() => {
    const list: Scene[] = [{ key: "intro", dur: 2600, bg: BASE.bg, fg: BASE.fg, kind: "intro" }];
    people.forEach((p, i) => list.push({ key: `p${i}`, dur: 4400, bg: BASE.bg, fg: BASE.fg, kind: "person", p, i }));
    if (n > 0) list.push({ key: "avg", dur: 4600, bg: BASE.bg, fg: BASE.fg, kind: "avg" });
    const alt = [PAPER, INK, BASE];
    let k = 0;
    const wk = (key: string, node: React.ReactNode, g?: { bg: string; fg: string }) => { const c = g ?? alt[k++ % alt.length]; list.push({ key, dur: 5200, bg: c.bg, fg: c.fg, kind: "wk", node }); };
    if (W.coinciden) wk("coinciden", <>
      <p className="wk-k">En esto coincidieron</p>
      <p className="wk-big">{W.coinciden.tema}</p>
      {W.coinciden.citas.map((c, i) => { const p = payload.perspectives.find((x) => x.name === c.name); const col = p?.color ?? "#888"; return <div key={i} className={`wk-q ${i % 2 ? "r" : ""}`} style={{ ["--c" as string]: col, ["--o" as string]: inkOn(col) }}><b>{c.name}</b>“{c.frase}”</div>; })}
    </>);
    if (W.choque) wk("choque", <>
      <p className="wk-k">Dónde chocaron</p>
      <p className="wk-big" style={{ fontSize: "1.8rem" }}>{W.choque.pregunta ?? `${fmt(W.choque.gap)} puntos de distancia`}</p>
      <div className="wk-vs">
        {[W.choque.a, W.choque.b].map((x) => <div key={x.name} style={{ background: x.color, color: inkOn(x.color) }}><b>{x.name}</b><strong>{fmt(x.rating)}</strong><span>“{x.quote}”</span></div>)}
      </div>
      <p className="wk-foot">{W.choque.pregunta ? `${fmt(W.choque.gap)} puntos de distancia: la más grande de la semana.` : "La distancia más grande de la semana."}</p>
    </>, INK);
    if (W.tema) wk("tema", <>
      <p className="wk-k">El tema de la semana</p>
      <p className="wk-song">{W.tema.title}</p>
      <div className="wk-tops">{W.tema.positions.map((x) => <span key={x.name} style={{ ["--c" as string]: x.color, ["--o" as string]: inkOn(x.color) }}><b>{x.name}</b>{x.pos}.º</span>)}</div>
      <p className="wk-foot">Está en {W.tema.inTops === W.tema.of ? `los ${W.tema.of} tops` : `${W.tema.inTops} de ${W.tema.of} tops`}.{W.tema.nobody ? ` Nadie puso «${W.tema.nobody}».` : ""}</p>
    </>);
    if (W.palabra) wk("palabra", <>
      <p className="wk-k">La palabra que más se repitió</p>
      <p className="wk-word">{W.palabra.word}</p>
      <p className="wk-foot">{W.palabra.count} veces, en {W.palabra.people} reseñas.{W.palabra.next.length ? ` Después: ${W.palabra.next.map((x) => `«${x.word}» (${x.count})`).join(" y ")}.` : ""}</p>
    </>);
    if (W.atino) wk("atino", <>
      <p className="wk-k">Quién le atinó al grupo</p>
      <p className="wk-big" style={{ fontSize: "1.7rem" }}>{W.atino.names.length > 1 ? `${W.atino.names.slice(0, -1).join(", ")} y ${W.atino.names.at(-1)}` : W.atino.names[0]} {W.atino.diff === 0 ? `${W.atino.names.length > 1 ? "pusieron" : "puso"} justo la media.` : `quedó${W.atino.names.length > 1 ? "ron" : ""} a ${fmt(W.atino.diff)} de la media.`}</p>
      <div className="wk-axis" role="img" aria-label={`Media ${fmt(W.atino.mean)}. ${W.atino.points.map((p) => `${p.name} ${fmt(p.rating)}`).join(", ")}`}>
        <i className="wk-avg" style={{ left: `${((W.atino.mean - 1) / 9) * 100}%` }}><b>media {fmt(W.atino.mean)}</b></i>
        {W.atino.points.map((p, i) => <span key={p.name} style={{ left: `${((p.rating - 1) / 9) * 100}%`, ["--c" as string]: p.color, bottom: `${-18 + (i % 3) * 18}px`, animationDelay: `${300 + i * 140}ms` }}>{p.name.charAt(0)}</span>)}
        <em style={{ left: 0 }}>1</em><em style={{ left: "100%" }}>10</em>
      </div>
    </>);
    if (predictionWinner) wk("quiniela", <>
      <p className="wk-k">🏆 La Quiniela: Oído de Oro</p>
      <p className="wk-big" style={{ fontSize: "2rem" }}>{predictionWinner.name}</p>
      <div style={{ margin: "14px 0", fontSize: "1.2rem", fontWeight: 700 }}>
        Pronosticó un <b>{fmt(predictionWinner.guess)}</b>
        <span style={{ display: "block", fontSize: "0.95rem", opacity: 0.85, marginTop: 4 }}>
          La media real fue {fmt(payload.stats.mean)} (margen de apenas {fmt(predictionWinner.diff)} pts).
        </span>
      </div>
      <p className="wk-foot">¡Ganador del Oído de Oro de esta semana!</p>
    </>, { bg: predictionWinner.color, fg: inkOn(predictionWinner.color) });
    if (W.trajo) wk("trajo", <>
      <p className="wk-k">¿Les gustó lo que trajo {W.trajo.picker}?</p>
      <div className="wk-bars2">
        <div><span>{W.trajo.picker}, a su propio disco</span><i style={{ ["--w" as string]: `${W.trajo.own * 10}%` }} /><b>{fmt(W.trajo.own)}</b></div>
        <div><span>Los demás</span><i style={{ ["--w" as string]: `${W.trajo.others * 10}%` }} /><b>{fmt(W.trajo.others)}</b></div>
      </div>
      <p className="wk-foot">{W.trajo.verdict}</p>
    </>, { bg: W.trajo.color, fg: inkOn(W.trajo.color) });
    if (W.anterior) {
      const prev = W.anterior;
      wk("anterior", <>
        <p className="wk-k">Contra la semana pasada</p>
        <div className="wk-two">
          <div>{/* eslint-disable-next-line @next/next/no-img-element */}{payload.album.coverUrl ? <img className="wk-mc" src={payload.album.coverUrl} alt="" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.src = `/api/cover/${encodeURIComponent(payload.album.title)}`; }} /> : <span className="wk-mc" />}<b>{payload.album.title}</b><strong>{fmt(prev.mean)}</strong></div>
          <div className="wk-arrow" aria-hidden="true">{prev.mean >= prev.prevMean ? "↑" : "↓"}</div>
          <div>{/* eslint-disable-next-line @next/next/no-img-element */}{prev.prevCover ? <img className="wk-mc" src={prev.prevCover} alt="" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.src = `/api/cover/${encodeURIComponent(prev.prevTitle)}`; }} /> : <span className="wk-mc" />}<b>{prev.prevTitle}</b><strong>{fmt(prev.prevMean)}</strong></div>
        </div>
        <p className="wk-foot">{prev.month ? `Va ${prev.month.rank}.º de ${prev.month.of} en lo que va de ${prev.month.name}.` : prev.mean >= prev.prevMean ? "Le ganó a la semana pasada." : "Quedó por debajo de la semana pasada."}</p>
      </>);
    }
    list.push({ key: "end", dur: 0, bg: BASE.bg, fg: BASE.fg, kind: "end" });
    return list;
  }, [people, n, W, BASE.bg, BASE.fg, payload.perspectives, payload.album.coverUrl, payload.album.title, predictionWinner, payload.stats.mean]);

  const last = scenes.length - 1;
  const scene = scenes[Math.min(idx, last)];
  // Progreso en el servidor: la revelación solo cuenta como VISTA al llegar al final (no al abrirla),
  // así la pendiente vuelve a abrirse y se reanuda si se interrumpió. Solo se informa al avanzar.
  const reported = useRef(-1);
  useEffect(() => {
    const at = Math.min(idx, last);
    if (at <= reported.current) return;
    reported.current = at;
    fetch("/api/reveal/seen", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug, cycleId: payload.cycleId, scene: at, completed: at >= last }), keepalive: true }).catch(() => {});
  }, [idx, last, slug, payload.cycleId]);
  const go = useCallback((k: number) => setIdx(Math.max(0, Math.min(last, k))), [last]);
  const manual = useCallback((k: number) => { setPlaying(false); sfx.click(); buzz(6); go(k); }, [go]);
  const start = () => { setPlaying(true); sfx.click(); buzz(6); go(1); };

  useEffect(() => { reduce.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches; if (autoplay && !reduce.current) setPlaying(true); }, [autoplay]);
  useEffect(() => {
    if (!playing || idx >= last) { if (idx >= last) setPlaying(false); return; }
    const t = setTimeout(() => go(idx + 1), reduce.current ? 2500 : scene.dur);
    return () => clearTimeout(t);
  }, [playing, idx, last, go, scene.dur]);
  useEffect(() => { const h = () => { if (document.hidden) setPlaying(false); }; document.addEventListener("visibilitychange", h); return () => document.removeEventListener("visibilitychange", h); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "SELECT" || tag === "INPUT") return;
      if (e.key === "ArrowRight" || (e.key === " " && tag !== "BUTTON")) { e.preventDefault(); manual(idx + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); manual(idx - 1); }
      else if (e.key.toLowerCase() === "p") setPlaying((v) => !v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [idx, manual]);

  // Al entrar a la escena de una persona: se voltea su pedazo y su color se abre a toda la pantalla.
  useEffect(() => {
    setLanded(-1); setWave(null);
    if (scene.kind !== "person") { if (scene.kind === "wk" || scene.kind === "avg") { sfx.whoosh(0.4); buzz(6); } return; }
    const i = scene.i!;
    const t1 = setTimeout(() => {
      const st = stage.current?.getBoundingClientRect(), c = cells.current[i]?.getBoundingClientRect();
      if (!st || !c) return;
      setWave({ x: c.left - st.left + c.width / 2, y: c.top - st.top + c.height / 2, out: false }); sfx.whoosh(0.5);
    }, reduce.current ? 0 : 650);
    return () => clearTimeout(t1);
  }, [scene]);

  // En modo automático (playing = true), prepara la salida de la ola antes de pasar a la siguiente escena.
  useEffect(() => {
    if (!playing || scene.kind !== "person") {
      setWave((w) => (w && w.out ? { ...w, out: false } : w));
      return;
    }
    const t2 = setTimeout(() => setWave((w) => (w ? { ...w, out: true } : w)), reduce.current ? 3800 : scene.dur - 700);
    return () => clearTimeout(t2);
  }, [scene, playing]);
  useEffect(() => {
    const label = scene.kind === "intro" ? "Inicio" : scene.kind === "person" ? `Nota de ${scene.p!.name}: ${fmt(scene.p!.rating)}` : scene.kind === "avg" ? `Media del grupo: ${fmt(payload.stats.mean)}` : scene.kind === "end" ? "Cierre" : "Lo que dijeron";
    setStatus(`Escena ${idx + 1} de ${scenes.length}: ${label}`);
    if (scene.kind === "end" && !celebratedEnd.current) {
      celebratedEnd.current = true;
      sfx.celebrate();
      buzz(18);
    }
  }, [idx, scene, scenes.length, payload.stats.mean]);

  const getShareText = useCallback(() => {
    const s = payload.stats;
    let text = `🎧 ${payload.album.title}, de ${payload.album.artist}\n${groupName}: ${fmt(s.mean)} de media (${s.votes} notas)`;
    if (withNames) text += "\n" + payload.perspectives.map((p) => `${p.name} ${fmt(p.rating)}`).join(", ");
    if (W.tema) text += `\nEl tema de la semana: ${W.tema.title}`;
    if (predictionWinner) text += `\n🏆 Oído de Oro (Quiniela): ${predictionWinner.name} (${fmt(predictionWinner.guess)})`;
    return text;
  }, [payload.stats, payload.album, groupName, withNames, payload.perspectives, W.tema, predictionWinner]);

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

  const flippedUpTo = scene.kind === "person" ? scene.i! : scene.kind === "intro" ? -1 : n - 1;
  const showGrid = scene.kind === "intro" || scene.kind === "person" || scene.kind === "avg";
  const fg = scene.kind === "person" && wave && !wave.out ? inkOn(scene.p!.color) : scene.fg;
  const cover = payload.album.coverUrl;

  return (
    <section ref={stage} className="wr" style={{ background: scene.bg, color: fg, ["--wr-bg" as string]: scene.bg, ["--wr-fg" as string]: scene.fg }} aria-roledescription="presentación" aria-label="Revelación">
      <div className="wr-bars" aria-hidden="true">
        {scenes.slice(0, -1).map((s, k) => <i key={s.key + order} className={k < idx ? "done" : k === idx && playing ? "run" : k === idx ? "here" : ""} style={k === idx ? ({ "--d": `${s.dur}ms` } as React.CSSProperties) : undefined}><b /></i>)}
      </div>
      <div className="wr-top">
        <span className="wr-meta">{payload.album.title} · {payload.album.artist}</span>
        <span className="row" style={{ gap: 4 }}>
          {idx < scenes.length - 1 && (
            <button
              type="button"
              className="fp-btn"
              onClick={() => { manual(scenes.length - 1); }}
              aria-label="Saltar al resumen final"
              title="Saltar al resumen"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M5 4l10 8-10 8V4zm11 0h3v16h-3V4z" />
              </svg>
            </button>
          )}
          <button type="button" className="fp-btn" onClick={() => { setPlaying((v) => !v); sfx.click(); buzz(6); }} aria-pressed={playing} aria-label={playing ? "Pausar" : "Avanzar solo"}>
            {playing ? <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3v14H7zM14 5h3v14h-3z" fill="currentColor" /></svg> : <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>}
          </button>
          <Link className="fp-btn" href={exitHref} aria-label="Salir"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></Link>
        </span>
      </div>
      <p className="sr" role="status" aria-live="polite">{status}</p>

      {showGrid && (
        <div className={`wr-grid ${scene.kind === "intro" ? "" : "split"} ${scene.kind === "avg" ? "joined" : ""} ${n === 4 ? "four" : ""}`} style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, aspectRatio: `${cols} / ${rows}` }} aria-hidden="true">
          {people.map((p, i) => {
            const col = i % cols, row = Math.floor(i / cols);
            return (
              <div key={p.userId} ref={(el) => { cells.current[i] = el; }} className={`wr-cell ${i <= flippedUpTo ? "flip" : ""}`}>
                <div className="wr-cell-in">
                  <div className="wr-cell-f" style={cover ? { backgroundImage: `url("${cover}")`, backgroundSize: `${cols * 100}% ${rows * 100}%`, backgroundPosition: `${cols > 1 ? (col / (cols - 1)) * 100 : 0}% ${rows > 1 ? (row / (rows - 1)) * 100 : 0}%` } : { background: ag?.accent ?? "#555" }} />
                  <div className="wr-cell-b" style={{ background: p.color, color: inkOn(p.color) }}><b>{p.name}</b><strong>{fmt(p.rating)}</strong></div>
                </div>
              </div>
            );
          })}
          {scene.kind === "avg" && <div className="wr-avg"><CountUp to={payload.stats.mean} ms={900} onDone={() => { sfx.kick(); setTimeout(() => sfx.kick(), 160); buzz(20); }} /></div>}
        </div>
      )}

      <div className="wr-scene" key={scene.key + order}>
        {scene.kind === "intro" && (
          <div className="wr-intro">
            <h1 className="wr-title">{payload.album.title}</h1>
            <p className="wr-sub">{payload.album.artist}.{payload.picker ? ` Lo trajo ${payload.picker.name}.` : ""}</p>
            <div className="wr-intro-row">
              {!playing && <button type="button" className="wr-start" onClick={start}>Empezar</button>}
              <label className="sr" htmlFor="ord">Orden</label>
              <select id="ord" value={order} onChange={(e) => { sfx.click(); buzz(6); setOrder(e.target.value as Order); }}>
                <option value="arrival">Como fueron entregando</option>
                <option value="asc">De la más baja a la más alta</option>
                <option value="desc">De la más alta a la más baja</option>
              </select>
            </div>
          </div>
        )}
        {scene.kind === "avg" && (
          <div className="wr-avgtxt">
            <p className="wr-big2">{payload.album.title} queda con {fmt(payload.stats.mean)}</p>
            {n >= 2 && hi.rating !== lo.rating && <p>La más alta fue de {hi.name}; la más baja, de {lo.name}.</p>}
            {payload.abstained.length > 0 && <p className="small">Sin reseña, con permiso del propietario: {payload.abstained.map((a) => a.name).join(", ")}.</p>}
          </div>
        )}
        {scene.kind === "wk" && <div className="wk">{scene.node}</div>}
        {scene.kind === "end" && (
          <div className="wr-end">
            <div className="wr-enddisc" aria-hidden="true" style={{ background: `conic-gradient(${people.map((p, k) => `${p.color} ${(k / Math.max(1, n)) * 100}% ${((k + 1) / Math.max(1, n)) * 100}%`).join(", ")})` }}><i style={{ background: scene.bg }} /></div>
            <p className="wr-endn">{fmt(payload.stats.mean)}</p>
            <p className="wr-endt">Eso fue {payload.album.title}.</p>
            <p className="small" style={{ fontWeight: 600 }}>{payload.stats.summary}</p>
            {aiSummary}
            <div className="row" style={{ justifyContent: "center", gap: 10, width: "100%", maxWidth: 440, flexWrap: "wrap", margin: "14px 0 6px" }}>
              <button
                type="button"
                className="btn big"
                onClick={share}
                style={{ background: scene.fg, color: scene.bg, flex: "1 1 180px", minWidth: 160 }}
              >
                Mandar a WhatsApp
              </button>
              <button
                type="button"
                className="btn big ghost"
                onClick={copySummary}
                style={{
                  borderColor: scene.fg,
                  color: scene.fg,
                  flex: "1 1 160px",
                  minWidth: 140,
                  background: copied ? "rgba(16, 185, 129, 0.22)" : "transparent",
                  transition: "background 0.2s ease, border-color 0.2s ease",
                }}
              >
                {copied ? "✓ Copiado" : "📋 Copiar texto"}
              </button>
            </div>
            <label className="toggle" style={{ margin: 0, alignSelf: "center" }}><input type="checkbox" checked={withNames} onChange={(e) => { sfx.click(); buzz(6); setWithNames(e.target.checked); }} />Incluir la nota de cada uno</label>
            <div className="row" style={{ justifyContent: "center" }}>
              <Link className="btn ghost" href={exitHref} style={{ color: scene.fg, borderColor: scene.fg }}>Leer las reseñas completas</Link>
              <button type="button" className="btn ghost" onClick={() => { manual(0); }} style={{ color: scene.fg, borderColor: scene.fg }}>Ver de nuevo</button>
            </div>
          </div>
        )}
      </div>

      {scene.kind === "person" && wave && (
        <div className={`wr-wave ${wave.out ? "out" : ""}`} style={{ background: scene.p!.color, color: inkOn(scene.p!.color), ["--x" as string]: `${wave.x}px`, ["--y" as string]: `${wave.y}px` }}>
          <div className="wr-wave-in">
            <p className="wr-name">{scene.p!.name}{scene.p!.late ? <span className="small"> · tarde</span> : null}</p>
            <p className={`wr-num ${landed === scene.i ? "pop" : ""}`} aria-label={`Nota ${fmt(scene.p!.rating)} de 10`}>
              <CountUp to={scene.p!.rating} onDone={() => { setLanded(scene.i!); sfx.kick(); buzz(14); }} />
            </p>
            {landed === scene.i && (scene.p!.quote ? <p className="wr-quote"><Words text={`“${scene.p!.quote}”`} /></p> : <p className="wr-quote" style={{ opacity: 0.85 }}>No dejó frase. Su reseña completa está al final.</p>)}
            {landed === scene.i && scene.p!.top.length > 0 && <ol className="wr-top3">{scene.p!.top.slice(0, 3).map((t, k) => <li key={t} style={{ animationDelay: `${400 + k * 120}ms` }}><b>{k + 1}</b>{t}</li>)}</ol>}
          </div>
        </div>
      )}

      {scene.kind !== "end" && scene.kind !== "intro" && (
        <>
          <button type="button" className="wr-tap l" aria-label="Escena anterior" onClick={() => manual(idx - 1)} />
          <button type="button" className="wr-tap r" aria-label="Siguiente escena" onClick={() => manual(idx + 1)} />
        </>
      )}
    </section>
  );
}
