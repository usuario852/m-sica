"use client";
import { useEffect, useMemo, useState } from "react";
import type { WhoQ } from "@/lib/domain/games";
import { inkOn } from "@/lib/people";
import { buzz, sfx } from "@/lib/sfx";

export interface GuessQ { title: string; artist: string; cover: string | null; name: string; color: string; rating: number }
export interface HiLoAlbum { title: string; artist: string; cover: string | null; mean: number }
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const COLORS = { who: "#3A5BFF", guess: "#F2542D", hilo: "#17A864", trivia: "#FFBE0B" };

function shuffle<T>(xs: T[], seed: number): T[] {
  const a = [...xs]; let s = seed % 2147483647 || 1;
  for (let i = a.length - 1; i > 0; i--) { s = (s * 48271) % 2147483647; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function useCount(to: number | null, ms = 700) {
  const [v, setV] = useState<number | null>(null);
  useEffect(() => {
    if (to === null) { setV(null); return; }
    let raf = 0; const t0 = performance.now();
    const step = (t: number) => { const p = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - p, 3); setV(p < 1 ? Math.round(e * to * 10) / 10 : to); if (p < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return v;
}
const Cov = ({ url, title, size }: { url: string | null; title: string; size: number }) => (
  // eslint-disable-next-line @next/next/no-img-element
  url ? (
    <img
      src={url}
      alt={`Portada de ${title}`}
      width={size}
      height={size}
      className="gm-cov"
      referrerPolicy="no-referrer"
      onError={(e) => {
        (e.currentTarget as HTMLImageElement).src = `/api/cover/${encodeURIComponent(title)}`;
      }}
    />
  ) : (
    <span className="gm-cov gm-cov-ph" style={{ width: size, height: size }}>{title}</span>
  )
);

/** Juegos con lo ya revelado: frases reales, notas reales. Simples, de un toque, con su color cada uno. */
export default function GamesHub({ who, guess, hilo, trivia }: { who: WhoQ[]; guess: GuessQ[]; hilo: HiLoAlbum[]; trivia: React.ReactNode }) {
  const [game, setGame] = useState<null | "who" | "guess" | "hilo" | "trivia">(null);
  const cards = [
    { k: "who" as const, t: "¿Quién escribió esto?", d: "Una frase real; adivina de quién es.", n: who.length ? `${who.length} frases` : "Falta material", ok: who.length > 0 },
    { k: "guess" as const, t: "Adivina la nota", d: "¿Cuánto le puso cada uno a ese disco? Acércate con la regla.", n: guess.length ? `${Math.min(5, guess.length)} rondas` : "Falta material", ok: guess.length > 0 },
    { k: "hilo" as const, t: "¿Más alto o más bajo?", d: "Dos discos del archivo: ¿cuál sacó mejor media?", n: hilo.length >= 3 ? "Hasta que falles" : "Hacen falta 3 discos", ok: hilo.length >= 3 },
    { k: "trivia" as const, t: "Trivia del disco", d: "Seis preguntas con datos reales del disco de la semana.", n: "Con Oído", ok: true },
  ];
  if (game) {
    const c = COLORS[game];
    return (
      <section className="gm-stage" style={{ ["--gc" as string]: c, ["--gon" as string]: inkOn(c) }}>
        <button type="button" className="gm-back" onClick={() => { setGame(null); sfx.click(); buzz(6); }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>Todos los juegos
        </button>
        {game === "who" && <WhoGame qs={who} />}
        {game === "guess" && <GuessGame qs={guess} />}
        {game === "hilo" && <HiLoGame albums={hilo} />}
        {game === "trivia" && <div className="gm-pad">{trivia}</div>}
      </section>
    );
  }
  return (
    <div className="gm-grid">
      {cards.map((x, i) => (
        <button key={x.k} type="button" className="gm-card" disabled={!x.ok} style={{ ["--gc" as string]: COLORS[x.k], ["--gon" as string]: inkOn(COLORS[x.k]), animationDelay: `${i * 70}ms` }} onClick={() => { setGame(x.k); sfx.click(); buzz(6); }}>
          <span className="gm-shape" aria-hidden="true" data-k={x.k} />
          <strong>{x.t}</strong>
          <span>{x.d}</span>
          <small>{x.n}</small>
        </button>
      ))}
    </div>
  );
}

function Dots({ total, at, hits }: { total: number; at: number; hits: boolean[] }) {
  return <div className="gm-dots" aria-hidden="true">{Array.from({ length: total }, (_, i) => <i key={i} className={i < hits.length ? (hits[i] ? "ok" : "bad") : i === at ? "now" : ""} />)}</div>;
}

function End({
  score,
  total,
  msg,
  gameTitle,
  again,
}: {
  score: string;
  total?: string;
  msg: string;
  gameTitle?: string;
  again: () => void;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    sfx.celebrate();
    buzz(20);
  }, []);

  const shareText = `🎮 Jugué a «${gameTitle || "Juegos del Club"}» en Club de Música y saqué ${score}${total ?? ""}. ${msg} ¿Puedes superarme?`;

  const handleWhatsApp = () => {
    sfx.click();
    buzz(10);
    window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, "_blank", "noopener,noreferrer");
  };

  const handleCopy = async () => {
    sfx.click();
    buzz(8);
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      sfx.celebrate();
      buzz(14);
      setTimeout(() => setCopied(false), 2400);
    } catch {}
  };

  return (
    <div className="gm-end">
      <p className="gm-score">{score}{total && <span>{total}</span>}</p>
      <p className="gm-msg">{msg}</p>
      <div className="row" style={{ gap: 8, justifyContent: "center", flexWrap: "wrap", margin: "14px 0" }}>
        <button
          type="button"
          onClick={handleWhatsApp}
          className="btn small"
          style={{ background: "#25D366", color: "#053d1b", fontWeight: 800 }}
        >
          💬 Compartir en WhatsApp
        </button>
        <button type="button" onClick={handleCopy} className="btn ghost small">
          {copied ? "✓ Copiado" : "📋 Copiar texto"}
        </button>
      </div>
      <button type="button" className="gm-btn" onClick={() => { sfx.click(); buzz(8); again(); }}>Jugar otra vez</button>
    </div>
  );
}

function WhoGame({ qs }: { qs: WhoQ[] }) {
  const [seed, setSeed] = useState(1);
  const list = useMemo(() => shuffle(qs, seed * 7919).slice(0, 6), [qs, seed]);
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<string | null>(null);
  const [hits, setHits] = useState<boolean[]>([]);
  if (i >= list.length) {
    const s = hits.filter(Boolean).length;
    return (
      <End
        score={String(s)}
        total={` de ${list.length}`}
        gameTitle="¿Quién escribió esto?"
        msg={s === list.length ? "Los conoces de memoria." : s >= list.length / 2 ? "Nada mal: los tienes leídos." : "Hay que leerse más."}
        again={() => { setSeed((x) => x + 1); setI(0); setPick(null); setHits([]); }}
      />
    );
  }
  const q = list[i];
  const answer = (o: string) => { if (pick) return; setPick(o); const ok = o === q.answer; setHits((h) => [...h, ok]); if (ok) { sfx.kick(); buzz(14); } else { sfx.click(); buzz(25); } };
  return (
    <div className="gm-pad" aria-live="polite">
      <Dots total={list.length} at={i} hits={hits} />
      <p className="gm-kick">De la reseña de {q.album}</p>
      <blockquote className="gm-quote" key={i}>“{q.text}”</blockquote>
      <div className="gm-opts">
        {q.options.map((o) => {
          const st = pick === null ? "" : o === q.answer ? "ok" : o === pick ? "bad" : "dim";
          return <button key={o} type="button" className={`gm-opt ${st}`} disabled={pick !== null} onClick={() => answer(o)}>{o}</button>;
        })}
      </div>
      {pick && (
        <div className="gm-next">
          <p>{pick === q.answer ? "Bien visto." : `Era de ${q.answer}.`}</p>
          <button type="button" className="gm-btn" onClick={() => { setI(i + 1); setPick(null); sfx.click(); buzz(6); }}>{i + 1 < list.length ? "Siguiente" : "Ver resultado"}</button>
        </div>
      )}
    </div>
  );
}

function GuessGame({ qs }: { qs: GuessQ[] }) {
  const [seed, setSeed] = useState(3);
  const list = useMemo(() => shuffle(qs, seed * 104729).slice(0, 5), [qs, seed]);
  const [i, setI] = useState(0);
  const [v, setV] = useState(7);
  const [shown, setShown] = useState(false);
  const [pts, setPts] = useState<number[]>([]);
  const real = useCount(shown ? list[i]?.rating ?? null : null);
  if (i >= list.length) {
    const t = pts.reduce((a, b) => a + b, 0);
    return (
      <End
        score={String(t)}
        total={` de ${list.length * 10} pts`}
        gameTitle="Adivina la nota"
        msg={t >= list.length * 8 ? "Les lees la mente." : t >= list.length * 5 ? "Los conoces bastante." : "Te sorprendieron, ¿no?"}
        again={() => { setSeed((x) => x + 1); setI(0); setShown(false); setPts([]); setV(7); }}
      />
    );
  }
  const q = list[i];
  const diff = Math.abs(v - q.rating);
  const p = Math.max(0, Math.round(10 - diff * 4));
  const ver = () => {
    sfx.click();
    buzz(6);
    setShown(true);
    setPts((x) => [...x, p]);
    setTimeout(() => { sfx.kick(); buzz(p >= 8 ? 20 : 8); }, 700);
  };
  return (
    <div className="gm-pad" aria-live="polite">
      <Dots total={list.length} at={i} hits={pts.map((x) => x >= 6)} />
      <div className="gm-album"><Cov url={q.cover} title={q.title} size={84} /><span><b>{q.title}</b><small>{q.artist}</small></span></div>
      <p className="gm-ask">¿Qué nota le puso <span style={{ background: q.color, color: inkOn(q.color) }}>{q.name}</span>?</p>
      <div className="gm-guess">
        <button type="button" className="gm-step" aria-label="Medio punto menos" disabled={shown} onClick={() => { setV((x) => Math.max(1, x - 0.5)); sfx.click(); buzz(4); }}>−</button>
        <output className="gm-big">{fmt(v)}</output>
        <button type="button" className="gm-step" aria-label="Medio punto más" disabled={shown} onClick={() => { setV((x) => Math.min(10, x + 0.5)); sfx.click(); buzz(4); }}>+</button>
      </div>
      <input type="range" min={1} max={10} step={0.5} value={v} disabled={shown} onChange={(e) => { setV(Number(e.target.value)); sfx.click(); buzz(3); }} aria-label="Tu apuesta" className="gm-range" />
      {!shown ? <button type="button" className="gm-btn" onClick={ver}>Ver su nota</button> : (
        <div className="gm-next">
          <p><span className="gm-real" style={{ background: q.color, color: inkOn(q.color) }}>{real !== null ? fmt(Math.round(real * 2) / 2) : ""}</span> {diff === 0 ? "¡Exacto! 10 puntos." : `Te fuiste por ${fmt(diff)}: ${p} puntos.`}</p>
          <button type="button" className="gm-btn" onClick={() => { setI(i + 1); setShown(false); setV(7); sfx.click(); buzz(6); }}>{i + 1 < list.length ? "Siguiente" : "Ver resultado"}</button>
        </div>
      )}
    </div>
  );
}

function HiLoGame({ albums }: { albums: HiLoAlbum[] }) {
  const [seed, setSeed] = useState(5);
  const list = useMemo(() => shuffle(albums, seed * 15485863), [albums, seed]);
  const [i, setI] = useState(0);
  const [res, setRes] = useState<null | boolean>(null);
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => { try { setBest(Number(localStorage.getItem("musica-hilo") || 0)); } catch {} }, []);
  const a = list[i % list.length], b = list[(i + 1) % list.length];
  const shownB = useCount(res !== null ? b.mean : null);
  const guess = (higher: boolean) => {
    if (res !== null) return;
    sfx.click();
    buzz(6);
    const ok = higher ? b.mean >= a.mean : b.mean <= a.mean;
    setRes(ok);
    setTimeout(() => { if (ok) { sfx.kick(); buzz(14); } else { sfx.click(); buzz(30); } }, 700);
    if (ok) setStreak((s) => s + 1);
  };
  useEffect(() => { if (streak > best) { setBest(streak); try { localStorage.setItem("musica-hilo", String(streak)); } catch {} } }, [streak, best]);

  const shareStreak = `📈 ¡Logré una racha de ${streak} aciertos en «¿Más alto o más bajo?» del Club de Música! ¿Puedes superarme?`;
  const handleWhatsApp = () => {
    sfx.click();
    buzz(10);
    window.open(`https://wa.me/?text=${encodeURIComponent(shareStreak)}`, "_blank", "noopener,noreferrer");
  };
  const handleCopy = async () => {
    sfx.click();
    buzz(8);
    try {
      await navigator.clipboard.writeText(shareStreak);
      setCopied(true);
      sfx.celebrate();
      buzz(14);
      setTimeout(() => setCopied(false), 2400);
    } catch {}
  };

  return (
    <div className="gm-pad" aria-live="polite">
      <p className="gm-kick">Racha: {streak} · Tu récord: {best}</p>
      <div className="gm-vs">
        <div className="gm-side"><Cov url={a.cover} title={a.title} size={120} /><b>{a.title}</b><small>{a.artist}</small><strong>{fmt(a.mean)}</strong></div>
        <span className="gm-or">o</span>
        <div className={`gm-side ${res === null ? "" : res ? "ok" : "bad"}`}><Cov url={b.cover} title={b.title} size={120} /><b>{b.title}</b><small>{b.artist}</small><strong>{res === null ? "?" : fmt(shownB ?? 0)}</strong></div>
      </div>
      {res === null ? (
        <div className="gm-two">
          <button type="button" className="gm-btn" onClick={() => guess(true)}>Más alta</button>
          <button type="button" className="gm-btn ghost" onClick={() => guess(false)}>Más baja</button>
        </div>
      ) : res ? (
        <div className="gm-next"><p>Bien. Sigue la racha.</p><button type="button" className="gm-btn" onClick={() => { setI(i + 1); setRes(null); sfx.click(); buzz(6); }}>Siguiente</button></div>
      ) : (
        <div className="gm-next">
          <p>Se cortó en {streak}. {streak >= best && streak > 0 ? "¡Récord!" : ""}</p>
          <div className="row" style={{ gap: 8, justifyContent: "center", flexWrap: "wrap", margin: "10px 0" }}>
            <button type="button" onClick={handleWhatsApp} className="btn small" style={{ background: "#25D366", color: "#053d1b", fontWeight: 800 }}>
              💬 Compartir en WhatsApp
            </button>
            <button type="button" onClick={handleCopy} className="btn ghost small">
              {copied ? "✓ Copiado" : "📋 Copiar racha"}
            </button>
          </div>
          <button type="button" className="gm-btn" onClick={() => { setSeed((x) => x + 1); setI(0); setRes(null); setStreak(0); sfx.click(); buzz(8); }}>Otra vez</button>
        </div>
      )}
    </div>
  );
}
