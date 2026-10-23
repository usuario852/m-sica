"use client";
import { useEffect, useRef, useState } from "react";
import { buzz, tick } from "@/lib/sfx";
import { kick } from "./Living";
import { toast } from "./Bits";
import { Ic } from "./Ic";
import Rajao from "./Rajao";
import { talk } from "./Boil";

export interface RvTrack { title: string; preview: string | null }
const STEP = 42;
const VALUES = Array.from({ length: 19 }, (_, i) => 1 + i / 2);
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const caption = (v: number) => v >= 9.5 ? "Obra maestra para ti" : v >= 8.5 ? "De los que se quedan" : v >= 7 ? "Bueno, lo volverías a poner" : v >= 5.5 ? "Ahí nomás" : v >= 4 ? "No te llegó" : "Lo sufriste";

/**
 * La reseña: regla para la nota, top armado desde la lista de temas (con 30 s de cada uno),
 * texto libre. Se guarda sola en la base del club mientras escribes; nadie la ve hasta la revelación.
 */
export default function ReviewForm({ action, slug, cycleId, tracks, initial, submitted, label, hint }: {
  action: (f: FormData) => void | Promise<void>; slug: string; cycleId: string; tracks: RvTrack[]; label: string; hint: string;
  initial: { rating: number | null; top: string[]; body: string; quote: string }; submitted: boolean;
}) {
  const max = Math.min(5, Math.max(1, Math.floor(tracks.length / 3)));
  const [val, setVal] = useState<number | null>(initial.rating);
  const [anim, setAnim] = useState("");
  const [top, setTop] = useState<number[]>(() => {
    const out: number[] = [];
    for (const name of initial.top) { const i = tracks.findIndex((t, j) => t.title === name && !out.includes(j)); if (i >= 0 && out.length < max) out.push(i); }
    return out;
  });
  const [body, setBody] = useState(initial.body);
  const [save, setSave] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const tape = useRef<HTMLDivElement>(null);
  const user = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const talked = useRef(false);

  // temas apartados desde «Escuchar deslizando»
  useEffect(() => {
    try {
      const k = `musica-topadd-${cycleId}`; const add: string[] = JSON.parse(localStorage.getItem(k) ?? "[]");
      if (add.length) { setTop((cur) => { const out = [...cur]; for (const t of add) { const i = tracks.findIndex((x) => x.title === t); if (i >= 0 && !out.includes(i) && out.length < max) out.push(i); } return out; }); localStorage.removeItem(k); }
    } catch {}
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // regla
  useEffect(() => {
    const t = tape.current; if (!t) return;
    const fit = () => t.style.setProperty("--tape-w", `${t.clientWidth}px`);
    fit(); t.scrollLeft = STEP * VALUES.indexOf(initial.rating ?? 5.5);
    const ro = new ResizeObserver(fit); ro.observe(t);
    return () => ro.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const onScroll = () => {
    const t = tape.current; if (!t || !user.current) return;
    requestAnimationFrame(() => {
      const i = Math.round(t.scrollLeft / STEP); const v = Math.min(10, Math.max(1, 1 + i / 2));
      if (v === val) return;
      setVal(v); setAnim(""); requestAnimationFrame(() => setAnim(v === 10 ? "ten" : "roll"));
      tick(v === 10 ? 2400 : 1500 + i * 30, 0.02, 0.05); buzz(v === 10 ? [20, 40, 40] : 6);
      if (v === 10) kick();
    });
  };
  const setByKey = (v: number) => { const c = Math.min(10, Math.max(1, Math.round(v * 2) / 2)); user.current = false; setVal(c); const t = tape.current; if (t) t.scrollTo({ left: STEP * VALUES.indexOf(c), behavior: "smooth" }); };

  // autoguardado (borrador en el servidor), solo antes de entregar
  const snap = JSON.stringify([val, top, body]);
  const lastSaved = useRef(snap);
  useEffect(() => {
    if (submitted || snap === lastSaved.current) return;
    setSave("idle");
    const id = setTimeout(async () => {
      setSave("saving");
      try {
        const r = await fetch("/api/review/autosave", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, cycleId, body, rating: val == null ? "" : String(val), quote: initial.quote, top: JSON.stringify(top.map((i) => tracks[i].title)) }) });
        if (r.ok) lastSaved.current = snap;
        setSave(r.ok ? "saved" : "error");
      } catch { setSave("error"); }
    }, 1100);
    return () => clearTimeout(id);
  }, [snap]); // eslint-disable-line react-hooks/exhaustive-deps

  // muestras de 30 s
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<number | null>(null);
  const [pct, setPct] = useState(0);
  useEffect(() => () => audio.current?.pause(), []);
  const preview = (i: number) => {
    const t = tracks[i]; if (!t.preview) return;
    if (!audio.current) {
      audio.current = new Audio();
      audio.current.ontimeupdate = () => { const a = audio.current!; setPct(a.duration ? a.currentTime / a.duration : 0); };
      audio.current.onended = () => { setPlaying(null); setPct(0); };
    }
    const a = audio.current;
    if (playing === i) { a.pause(); setPlaying(null); return; }
    a.src = t.preview; setPct(0); tick(800 + i * 30, 0.04); buzz(5);
    a.play().then(() => setPlaying(i)).catch(() => { setPlaying(null); toast("No suena", "Este tema no tiene muestra disponible."); });
  };

  const toggle = (i: number) => {
    const k = top.indexOf(i);
    if (k > -1) setTop(top.filter((x) => x !== i));
    else if (top.length < max) setTop([...top, i]);
    else { buzz(30); toast("Tu top está lleno", `En este disco el top es de ${max}: un tercio de los temas, máximo 5.`); return; }
    tick(1200, 0.03); buzz(5);
  };

  // arrastrar para ordenar el top
  const list = useRef<HTMLOListElement>(null);
  const dragStart = (e: React.PointerEvent, from: number) => {
    const li = (e.currentTarget as HTMLElement).closest("li")!; const rows = Array.from(list.current!.querySelectorAll<HTMLElement>("li[data-i]"));
    const h = li.offsetHeight + 8; const y0 = e.clientY; let to = from;
    li.classList.add("lift"); li.setPointerCapture(e.pointerId); buzz(8);
    const mv = (ev: PointerEvent) => {
      const dy = ev.clientY - y0; li.style.transform = `translateY(${dy}px) scale(1.02)`;
      const t = Math.max(0, Math.min(rows.length - 1, from + Math.round(dy / h)));
      if (t !== to) { to = t; tick(1300, 0.015, 0.03); buzz(4); }
      rows.forEach((o, j) => { if (o === li) return; let s = 0; if (from < to && j > from && j <= to) s = -h; if (from > to && j < from && j >= to) s = h; o.style.transform = s ? `translateY(${s}px)` : ""; });
    };
    const up = () => {
      li.removeEventListener("pointermove", mv); li.removeEventListener("pointerup", up); li.removeEventListener("pointercancel", up);
      rows.forEach((o) => { o.style.transform = ""; }); li.classList.remove("lift");
      if (to !== from) setTop((cur) => { const c = [...cur]; const [m] = c.splice(from, 1); c.splice(to, 0, m); return c; });
    };
    li.addEventListener("pointermove", mv); li.addEventListener("pointerup", up); li.addEventListener("pointercancel", up);
  };
  const move = (from: number, d: -1 | 1) => setTop((cur) => { const j = from + d; if (j < 0 || j >= cur.length) return cur; const c = [...cur]; [c[from], c[j]] = [c[j], c[from]]; return c; });

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    const intent = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value;
    if (intent !== "submit") return;
    if (val === null) { e.preventDefault(); toast("Falta tu nota", "Desliza la regla primero."); buzz(30); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    if (!body.trim()) { e.preventDefault(); toast("Falta tu reseña", "Escribe aunque sea una línea, como en el grupo."); buzz(30); return; }
  };

  return (
    <form ref={form} action={action} onSubmit={onSubmit} className="rv-form" data-form>
      <input type="hidden" name="rating" value={val ?? ""} />
      <input type="hidden" name="top" value={JSON.stringify(top.map((i) => tracks[i].title))} />
      <input type="hidden" name="quote" value={initial.quote} />
      <span className={`rpill ${save === "saved" ? "saved" : ""} ${save === "error" ? "err" : ""}`} role="status" aria-live="polite" style={{ position: "absolute", top: "calc(21px + env(safe-area-inset-top))", right: 18 }}>
        <i /><span>{submitted ? "entregada" : save === "saving" ? "guardando…" : save === "saved" ? "guardado" : save === "error" ? "sin conexión" : "se guarda sola"}</span>
      </span>

      <div className="rscore" aria-live="polite">
        <b className={val === null ? "empty" : `disp num ${anim}`} aria-label={val === null ? "Sin nota todavía" : `Nota ${fmt(val)} de 10`}>{val === null ? "Desliza la regla" : fmt(val)}</b>
      </div>
      <p className="cap">{val !== null ? caption(val) : ""}</p>
      <div className="ruler" aria-hidden="true">
        <span className="needle" />
        <div className="tape" ref={tape} onScroll={onScroll} onPointerDown={() => (user.current = true)} onTouchStart={() => (user.current = true)} onWheel={() => (user.current = true)}>
          <div className="ticks"><i className="tk-pad" aria-hidden="true" />{VALUES.map((v) => <div key={v} className={`tk ${Number.isInteger(v) ? "whole" : ""}`}><span>{Number.isInteger(v) ? v : ""}</span><i /></div>)}<i className="tk-pad" aria-hidden="true" /></div>
        </div>
      </div>
      <label className="sr" htmlFor="rating-range">Nota del 1 al 10</label>
      <input id="rating-range" className="sr" type="range" min={1} max={10} step={0.5} value={val ?? 5.5} onChange={(e) => setByKey(Number(e.target.value))} />
      <p className="rhint">De 1 a 10, de medio en medio. No hay nota por defecto.</p>

      {tracks.length > 0 && (
        <>
          <h2 className="h2 disp">Tu top <small className="lim">hasta {max} · un tercio del disco</small></h2>
          <ol className="top5" ref={list} aria-label="Tu top en orden">
            {top.map((i, n) => (
              <li key={i} data-i={i}>
                <span className="pos">{n + 1}</span>
                <span>{tracks[i].title}</span>
                <span className="h" onPointerDown={(e) => dragStart(e, n)} aria-hidden="true"><Ic.grip /></span>
                <span className="sr"><button type="button" onClick={() => move(n, -1)}>Subir {tracks[i].title}</button><button type="button" onClick={() => move(n, 1)}>Bajar {tracks[i].title}</button></span>
              </li>
            ))}
            {top.length < max && <li className="empty">{top.length ? "Toca otro tema para sumarlo" : "Toca temas de abajo para armar tu top"}</li>}
          </ol>
          <p className="rhint" style={{ textAlign: "left", margin: "4px 0 6px" }}>Toca ▶ para oír 30 s. Toca el tema para sumarlo a tu top.</p>
          <ol className="trks pick">
            {tracks.map((t, i) => {
              const k = top.indexOf(i);
              return (
                <li key={i} className={playing === i ? "playing" : ""}>
                  <button type="button" className="tk-add" aria-pressed={k > -1} onClick={() => toggle(i)} aria-label={`${k > -1 ? "Quitar" : "Sumar"} ${t.title} ${k > -1 ? "de" : "a"} tu top`}>
                    <span className="n num">{i + 1}</span><span className="tt">{t.title}</span><span className="badge">{k > -1 ? `#${k + 1}` : "+"}</span>
                  </button>
                  <button type="button" className={`playc press ${t.preview ? "" : "off"}`} onClick={() => preview(i)} aria-label={playing === i ? `Pausar ${t.title}` : `Escuchar 30 segundos de ${t.title}`} disabled={!t.preview}>{playing === i ? <Ic.pause /> : <Ic.play />}</button>
                  <span className="pvbar"><b style={{ transform: `scaleX(${playing === i ? pct : 0})` }} /></span>
                </li>
              );
            })}
          </ol>
        </>
      )}

      <h2 className="h2 disp">Lo que pensaste</h2>
      <label className="sr" htmlFor="rv-body">Tu reseña</label>
      <textarea id="rv-body" className="txt" name="body" value={body} placeholder="Escribe como en el grupo." maxLength={8000}
        onChange={(e) => { setBody(e.target.value); if (e.target.value.length > 40 && !talked.current) { talked.current = true; talk(hintRef.current, 1400); } }} />
      {hint && body.length > 40 && <div className="rj-hint glass" ref={hintRef}><Rajao face="pensando" label={label} /><span>{hint}</span></div>}

      <div className="sendwrap">
        <button className="rcta press" type="submit" name="intent" value="submit">{submitted ? "Guardar cambios" : "Entregar"}</button>
        {!submitted && <button className="btn2 press" type="submit" name="intent" value="draft">Guardar sin entregar</button>}
      </div>
      <p className="fine">Tu nota y tu texto quedan ocultos para todos, también para el admin, hasta la revelación. Antes de eso solo se ve que ya entregaste.{submitted ? " Ya entregaste; puedes cambiarla hasta entonces." : ""}</p>
    </form>
  );
}
