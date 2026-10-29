"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RevealPayload, Perspective } from "@/lib/domain/reveal";
import type { WrappedData } from "@/lib/domain/wrapped";
import { intense } from "./ColorPicker2";
import { scheme, personPalette } from "@/lib/scheme";
import { buzz, chord, tick } from "@/lib/sfx";
import Rajao, { defaultFace, type Face } from "./Rajao";
import { RxCover } from "./Bits";
import { Ic } from "./Ic";

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const ini = (s: string) => s.trim().charAt(0).toUpperCase();
interface Scene { key: string; pal: unknown; fb?: string; dur: number; final?: boolean; body: React.ReactNode; count?: number }

function isDark() { const t = document.documentElement.dataset.theme; return t === "dark" || (t !== "light" && matchMedia("(prefers-color-scheme: dark)").matches); }

/**
 * La revelación como historias: barras arriba, tocar a la izquierda o derecha para ir y volver, mantener para pausar.
 * Las notas aparecen de la más baja a la más alta; al final se saca el vinilo de la funda para ver el promedio.
 */
export default function Stories({ payload, wrapped, slug, exitHref, rank, resumeAt = 0, moods = {}, comment = null }: {
  payload: RevealPayload; wrapped: WrappedData; slug: string; exitHref: string; rank: { pos: number; of: number } | null; resumeAt?: number;
  moods?: Record<string, { face: Face; why: string | null }>; comment?: string | null;
}) {
  const a = payload.album;
  const ps = useMemo(() => [...payload.perspectives].filter((p) => !p.late).sort((x, y) => x.rating - y.rating), [payload.perspectives]);
  const mean = ps.length ? ps.reduce((s, p) => s + p.rating, 0) / ps.length : 0;
  const year = a.releaseDate?.slice(0, 4);
  const labs = (i: number, n: number) => (i === 0 ? "La nota más baja" : i === n - 1 ? "La más alta" : i === n - 2 ? "Casi arriba" : "Le sigue");
  const verdictFace = mean >= 8 ? "emocionado" : mean < 6.5 ? "indignado" : "esceptico";

  // Solo lo importante: el disco, la nota y la opinión de cada uno, lo que opina El Rajao y el promedio.
  const scenes: Scene[] = useMemo(() => {
    const S: Scene[] = [];
    S.push({ key: "intro", pal: a.palette, fb: payload.picker?.color, dur: 5000, body: <div className="sc-mid">
      <span className="sc-k in1">Se abrió la rajada</span>
      <div className="easel sm"><RxCover url={a.coverUrl} title={a.title} /></div>
      <h1 className="sc-t disp in2">{a.title}</h1>
      <p className="sc-p in3">{a.artist}{year ? ` · ${year}` : ""}{payload.picker ? ` · la eligió ${payload.picker.name}` : ""}</p>
      <div className="crowd sm in4">{ps.map((p) => <Rajao key={p.userId} face={moods[p.userId]?.face ?? defaultFace(p.userId)} label={p.color} />)}</div>
      <p className="sc-p in4 sc-s">{ps.length} {ps.length === 1 ? "nota" : "notas"}{payload.abstained.length ? ` · ${payload.abstained.length} sin entregar` : ""}. De la más baja a la más alta.</p>
    </div> });
    ps.forEach((p: Perspective, i) => {
      const top = (p.top.length ? p.top : p.favTrack ? [p.favTrack] : []).slice(0, 3);
      S.push({ key: `p-${p.userId}`, pal: personPalette(p.color), dur: 6500, count: p.rating, body: <div className="sc-mid">
        <span className="sc-k in1">{labs(i, ps.length)}</span>
        <div className="sc-card in2">
          <div className="sc-who"><Rajao face={moods[p.userId]?.face ?? defaultFace(p.userId)} label={p.color} /><b className="disp">{p.name}</b><span className="bignum sm disp num" data-count={p.rating}>0</span></div>
          {p.excerpt && (p.summarized ? <p className="sc-sum">{p.excerpt}</p> : <p className="quote">“{p.excerpt}”</p>)}
          {top.length > 0 && <>
            <p className="sc-l">Su top</p>
            <ol className="sc-top">{top.map((t, k) => <li key={t}><span className="num">{k + 1}</span>{t}</li>)}</ol>
          </>}
        </div>
      </div> });
    });
    S.push({ key: "rajao", pal: ["#2B2724", "#F3E3A6", ...(Array.isArray(a.palette) ? a.palette.slice(0, 2) : [])], dur: 6500, body: <div className="verdict sc-mid">
      <span className="sc-k in1">El Rajao opina</span>
      <Rajao face={verdictFace} label="#F3E3A6" />
      <h1 className="sc-t disp in2">{rank ? (rank.pos === 1 ? "El mejor del archivo" : `Puesto ${rank.pos} de ${rank.of}`) : mean >= 8 ? "Este se queda" : "Ahí nomás"}</h1>
      {comment && <p className="sc-p in3">{comment}</p>}
      <p className="sc-p in3 sc-s">{wrapped.anterior ? `La semana pasada, ${wrapped.anterior.prevTitle} sacó ${fmt(Math.round(wrapped.anterior.prevMean * 10) / 10)}. ${mean > wrapped.anterior.prevMean ? "Este le ganó." : mean < wrapped.anterior.prevMean ? "Este no llegó." : "Empate exacto."}` : payload.stats.summary}</p>
    </div> });
    S.push({ key: "final", pal: a.palette, fb: payload.picker?.color, dur: 0, final: true, body: null });
    return S;
  }, [payload, wrapped, ps, rank, moods, comment]); // eslint-disable-line react-hooks/exhaustive-deps

  const last = scenes.length - 1;
  const [si, setSi] = useState(Math.min(last, Math.max(0, resumeAt)));
  const [paused, setPaused] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const bar = useRef<(HTMLElement | null)[]>([]);
  const cv = useRef<HTMLCanvasElement>(null);
  const t0 = useRef(performance.now());
  const pauseAt = useRef(0);

  // colores de la escena (fondo vivo propio de las historias)
  const live = useRef<{ set: (pal: unknown, fb?: string) => void; kick: () => void } | null>(null);
  useEffect(() => {
    const canvas = cv.current!; const ctx = canvas.getContext("2d")!; const W = 64, H = 138; canvas.width = W; canvas.height = H;
    type RGB = [number, number, number];
    const toRgb = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
    const css = ([r, g, b]: RGB, al = 1) => `rgba(${r | 0},${g | 0},${b | 0},${al})`;
    const lerp = (x: RGB, y: RGB, t: number): RGB => [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t];
    let from: { base: RGB; blobs: RGB[] } | null = null, to: { base: RGB; blobs: RGB[] } | null = null, k = 1, lastT = performance.now(), pulse = 0, raf = 0;
    const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cur = () => { if (!from || k >= 1) return to!; const e = 1 - Math.pow(1 - k, 3); return { base: lerp(from.base, to!.base, e), blobs: to!.blobs.map((b, i) => lerp(from!.blobs[i % from!.blobs.length], b, e)) }; };
    live.current = {
      set(pal, fb) {
        const s = scheme(pal, isDark(), fb, intense()); const el = root.current;
        if (el) { el.style.setProperty("--base", s.base); el.style.setProperty("--ink", s.ink); el.style.setProperty("--sub", s.sub); el.style.setProperty("--glass", s.glass); el.style.setProperty("--line", s.line); }
        const next = { base: toRgb(s.base), blobs: s.blobs.map(toRgb) }; from = to ? cur() : null; to = next; k = from ? 0 : 1;
      },
      kick() { pulse = 1; },
    };
    const seeds = [[0.31, 0.17, 0], [0.23, 0.29, 2.1], [0.19, 0.21, 4.2], [0.27, 0.13, 5.3]];
    const loop = (now: number) => {
      const dt = now - lastT; lastT = now; if (k < 1) k = Math.min(1, k + dt / 900); pulse = Math.max(0, pulse - dt / 700);
      if (to) {
        const c = cur(); const t = RM ? 0 : now / 1000; ctx.fillStyle = css(c.base); ctx.fillRect(0, 0, W, H);
        const breath = 1 + 0.2 * Math.sin((t * 2 * Math.PI) / 2.6) + pulse * 0.35;
        c.blobs.forEach((col, i) => { const [x1, y1, ph] = seeds[i % 4]; const x = W * (0.5 + 0.42 * Math.sin(t * x1 * 0.5 + ph)), y = H * (0.5 + 0.4 * Math.cos(t * y1 * 0.5 + ph * 1.3)); const r = W * (0.78 + 0.12 * Math.sin(t * 0.3 + i)) * breath; const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, css(col, 0.95)); g.addColorStop(1, css(col, 0)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // cambio de escena: colores, conteo, sonido, progreso guardado
  useEffect(() => {
    const s = scenes[si]; live.current?.set(s.pal, s.fb);
    t0.current = performance.now();
    bar.current.forEach((b, i) => { if (b) b.style.transform = `scaleX(${i < si ? 1 : 0})`; });
    tick(600 + si * 90, 0.05, 0.04); buzz(8);
    const el = root.current?.querySelector<HTMLElement>("[data-count]");
    let raf = 0; const tm = setTimeout(() => {
      if (!el) return; const tgt = Number(el.dataset.count); let st0 = 0;
      const run = (ts: number) => { st0 = st0 || ts; const kk = Math.min(1, (ts - st0) / 1200); const v = Math.round(tgt * (1 - Math.pow(1 - kk, 3)) * 2) / 2; el.textContent = fmt(v); if (kk < 1) raf = requestAnimationFrame(run); else { tick(1700, 0.06); buzz(12); live.current?.kick(); } };
      raf = requestAnimationFrame(run);
    }, 350);
    fetch("/api/reveal/seen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, cycleId: payload.cycleId, scene: si, completed: si >= last }), keepalive: true }).catch(() => {});
    return () => { clearTimeout(tm); cancelAnimationFrame(raf); };
  }, [si]); // eslint-disable-line react-hooks/exhaustive-deps

  // avance automático
  useEffect(() => {
    let raf = 0;
    const loop = (now: number) => {
      const s = scenes[si]; const b = bar.current[si];
      if (s.dur && !paused) { const k = Math.min(1, (now - t0.current) / s.dur); if (b) b.style.transform = `scaleX(${k})`; if (k >= 1) { setSi((x) => Math.min(last, x + 1)); return; } }
      else if (s.final && b) b.style.transform = "scaleX(1)";
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [si, paused, scenes, last]);

  const go = useCallback((n: number) => setSi(Math.max(0, Math.min(last, n))), [last]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "ArrowRight") go(si + 1); if (e.key === "ArrowLeft") go(si - 1); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [si, go]);

  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const down = () => { hold.current = setTimeout(() => { setPaused(true); pauseAt.current = performance.now(); }, 220); };
  const up = (e: React.PointerEvent) => {
    if (hold.current) clearTimeout(hold.current);
    if (paused) { setPaused(false); t0.current += performance.now() - pauseAt.current; return; }
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    go(e.clientX - r.left < r.width / 3 ? si - 1 : si + 1);
  };
  const s = scenes[si];

  return (
    <div className="st" ref={root}>
      <canvas ref={cv} className="st-live" aria-hidden="true" />
      <div className="rx-grain" aria-hidden="true" style={{ position: "absolute" }} />
      <div className="sbars" aria-hidden="true">{scenes.map((x, i) => <i key={x.key}><b ref={(el) => { bar.current[i] = el; }} /></i>)}</div>
      <div className="st-top">
        {payload.picker && <span className="av" style={{ ["--pc" as string]: payload.picker.color }}>{ini(payload.picker.name)}</span>}
        <span>{a.title}</span>
        <Link className="x" href={exitHref} aria-label="Cerrar"><Ic.x /></Link>
      </div>
      {!s.final && <div className="tapz" onPointerDown={down} onPointerUp={up} onPointerCancel={() => hold.current && clearTimeout(hold.current)} role="button" aria-label="Tocar a la derecha para avanzar, a la izquierda para volver" />}
      <div className="scene" key={s.key} aria-live="polite">{s.final ? <Final payload={payload} ps={ps} mean={mean} exitHref={exitHref} again={() => go(0)} kick={() => live.current?.kick()} /> : s.body}</div>
      <div className={`paused ${paused ? "on" : ""}`}>en pausa</div>
      <span className="sr" aria-live="polite">Escena {si + 1} de {scenes.length}</span>
    </div>
  );
}

function Final({ payload, ps, mean, exitHref, again, kick }: { payload: RevealPayload; ps: Perspective[]; mean: number; exitHref: string; again: () => void; kick: () => void }) {
  const fs = useRef<HTMLDivElement>(null);
  const [p, setP] = useState(0);
  const [drag, setDrag] = useState(false);
  const [done, setDone] = useState(false);
  const [avg, setAvg] = useState<string>("?");
  const [cx, setCx] = useState(60);
  const x0 = useRef(0); const lastStep = useRef(0);
  const R = [95, 86, 77, 68, 59, 50];
  const maxX = () => Math.max(140, (fs.current?.clientWidth ?? 360) - 240);
  const fin = () => {
    setDone(true); setCx(((fs.current?.clientWidth ?? 360) - 224) / 2 - 8); buzz([12, 60, 30]); chord(); kick();
    let t0 = 0; const run = (ts: number) => { t0 = t0 || ts; const k = Math.min(1, (ts - t0) / 1300); setAvg((mean * (1 - Math.pow(1 - k, 3))).toFixed(2)); if (k < 1) requestAnimationFrame(run); };
    setTimeout(() => requestAnimationFrame(run), 500);
    ps.forEach((_, i) => setTimeout(() => tick(800 + i * 180, 0.08), 500 + i * 260));
  };
  return (
    <>
      <span className="sc-k in1">El promedio</span>
      <h1 className="sc-t disp in2">Saca el disco</h1>
      <div className="fin-stage" ref={fs}
        onPointerDown={(e) => { if (done) return; setDrag(true); x0.current = e.clientX - p; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (!drag) return; const v = Math.max(0, Math.min(maxX() + 40, e.clientX - x0.current)); setP(v); const st = Math.floor(v / 24); if (st !== lastStep.current) { lastStep.current = st; tick(1500 + st * 40, 0.015, 0.03); buzz(4); } }}
        onPointerUp={() => { if (!drag) return; setDrag(false); if (p > maxX() * 0.5) fin(); else setP(0); }}
        onPointerCancel={() => { setDrag(false); setP(0); }}>
        <div className={`fin-v ${drag ? "drag" : ""} ${done ? "done" : ""}`} style={{ ["--p" as string]: p, ["--cx" as string]: `${cx}px` }}>
          <div className="rvinyl" style={{ ["--label" as string]: "#F4F1EA" }} />
          <svg className="rings" viewBox="0 0 200 200" aria-hidden="true">
            {ps.slice(0, R.length).map((x, i) => { const c = 2 * Math.PI * R[i]; return <circle key={x.userId} cx="100" cy="100" r={R[i]} style={{ stroke: x.color, strokeDasharray: c, strokeDashoffset: done ? c * (1 - x.rating / 10) : c, transitionDelay: `${0.5 + i * 0.26}s` }} transform="rotate(-90 100 100)" />; })}
          </svg>
          <span className="lab disp num">{avg}<small>promedio</small></span>
        </div>
        <div className="fin-sleeve" style={done ? { transform: "translateX(-130%) rotate(-12deg)", opacity: 0 } : undefined}><RxCover url={payload.album.coverUrl} title={payload.album.title} /></div>
        {!done && <div className="pull">Arrastra a la derecha <Ic.arrow /></div>}
        {!done && <button className="sr" type="button" onClick={fin}>Mostrar el promedio</button>}
      </div>
      {done && <ol className="fin-rank">{[...ps].reverse().map((x, i) => <li key={x.userId} style={{ animationDelay: `${0.6 + i * 0.12}s` }}><span className="av" style={{ ["--pc" as string]: x.color }}>{ini(x.name)}</span><b>{x.name}</b><span className="tr"><i style={{ width: `${x.rating * 10}%`, background: x.color }} /></span><b className="num">{fmt(x.rating)}</b></li>)}</ol>}
      <div className={`fin-btns ${done ? "show" : ""}`}>
        <button className="a press" type="button" onClick={again}>Ver otra vez</button>
        <Link className="b press" href={exitHref}>Ir al disco</Link>
      </div>
    </>
  );
}
