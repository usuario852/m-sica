"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { buzz, tick } from "@/lib/sfx";
import { RxCover, toast } from "./Bits";
import { Ic } from "./Ic";

export interface SongT { n: number; title: string; lengthMs: number | null; preview: string | null }
const mmss = (ms: number | null) => (ms ? `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}` : "");
export const topAddKey = (cycleId: string) => `musica-topadd-${cycleId}`;

/**
 * Lista de temas con 30 s de cada uno y «Escuchar deslizando»: un tema por pantalla, como en TikTok;
 * al llegar suena solo y al terminar pasa al siguiente. Los temas sin muestra se saltan.
 * Durante la semana, «+ Top» deja el tema apartado para tu reseña.
 */
export default function Songs({ tracks, title, artist, cover, cycleId, topMax }: { tracks: SongT[]; title: string; artist: string; cover: string | null; cycleId: string | null; topMax: number }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [cur, setCur] = useState<number | null>(null);
  const [pct, setPct] = useState(0);
  const [feed, setFeed] = useState<number | null>(null);
  const [added, setAdded] = useState<string[]>([]);
  const playable = tracks.filter((t) => t.preview);
  useEffect(() => () => audio.current?.pause(), []);
  useEffect(() => { if (cycleId) try { setAdded(JSON.parse(localStorage.getItem(topAddKey(cycleId)) ?? "[]")); } catch {} }, [cycleId]);

  const ensure = () => {
    if (!audio.current) {
      audio.current = new Audio();
      audio.current.ontimeupdate = () => { const a = audio.current!; setPct(a.duration ? a.currentTime / a.duration : 0); };
    }
    return audio.current;
  };
  const playing = useRef<number | null>(null);
  const play = (t: SongT, onEnd?: () => void) => {
    if (!t.preview) return;
    const a = ensure();
    if (playing.current === t.n && !a.paused) { a.onended = () => { setCur(null); setPct(0); playing.current = null; onEnd?.(); }; return; }
    playing.current = t.n;
    a.onended = () => { setCur(null); setPct(0); onEnd?.(); };
    a.src = t.preview; setPct(0); tick(800 + t.n * 30, 0.04); buzz(5);
    a.play().then(() => setCur(t.n)).catch(() => { setCur(null); playing.current = null; });
  };
  const openAt = (t: SongT) => {
    if (!playable.length) { toast("Sin muestras", "Este disco no tiene muestras de 30 s disponibles."); return; }
    let i = playable.findIndex((x) => x.n === t.n);
    if (i < 0) i = Math.max(0, playable.findIndex((x) => x.n > t.n));
    setFeed(i); play(playable[i]); // se toca dentro del gesto: así iPhone deja sonar el resto
    buzz(6);
  };
  const toggle = (t: SongT) => { if (cur === t.n) { audio.current?.pause(); setCur(null); playing.current = null; } else play(t); };
  const addTop = (t: string) => {
    if (!cycleId) return;
    let next = added.includes(t) ? added.filter((x) => x !== t) : [...added, t];
    if (next.length > topMax) { toast("Tu top está lleno", `En este disco el top es de ${topMax}.`); buzz(30); return; }
    setAdded(next); try { localStorage.setItem(topAddKey(cycleId), JSON.stringify(next)); } catch {}
    tick(1300, 0.04); buzz(8);
    if (!added.includes(t)) toast("Apartado para tu top", "Aparece en tu reseña cuando la abras.");
  };

  return (
    <>
      <ol className="trks">
        {tracks.map((t) => (
          <li key={t.n} className={cur === t.n ? "playing" : ""}>
            <button type="button" className="song-open" onClick={() => openAt(t)} aria-label={`Abrir ${t.title} para escuchar deslizando`}>
              <span className="n num">{t.n}</span>
              <span className="st-t">{t.title}<small>{mmss(t.lengthMs)}{!t.preview ? " · sin muestra" : ""}</small></span>
            </button>
            <button type="button" className={`playc press ${t.preview ? "" : "off"}`} disabled={!t.preview} onClick={() => toggle(t)} aria-label={cur === t.n ? `Pausar ${t.title}` : `Escuchar 30 s de ${t.title}`}>{cur === t.n ? <Ic.pause /> : <Ic.play />}</button>
          </li>
        ))}
      </ol>
      {feed !== null && createPortal(
        <Feed list={playable} start={feed} title={title} artist={artist} cover={cover} pct={pct} cur={cur} play={play}
          added={added} canAdd={!!cycleId} addTop={addTop} close={() => { audio.current?.pause(); setCur(null); playing.current = null; setFeed(null); }} />,
        document.querySelector(".rx") ?? document.body,
      )}
    </>
  );
}

function Feed({ list, start, title, artist, cover, pct, cur, play, added, canAdd, addTop, close }: {
  list: SongT[]; start: number; title: string; artist: string; cover: string | null; pct: number; cur: number | null;
  play: (t: SongT, onEnd?: () => void) => void; added: string[]; canAdd: boolean; addTop: (t: string) => void; close: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(start);
  useEffect(() => {
    const L = box.current!; L.scrollTop = start * L.clientHeight;
    const secs = Array.from(L.querySelectorAll<HTMLElement>(".fd-s"));
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting && e.intersectionRatio > 0.6) {
        const i = Number((e.target as HTMLElement).dataset.i); setOn(i);
        play(list[i], () => L.scrollTo({ top: Math.min(list.length - 1, i + 1) * L.clientHeight, behavior: "smooth" }));
      }
    }), { root: L, threshold: [0.6] });
    secs.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [close]);
  return (
    <div className="feed" role="dialog" aria-label={`Escuchar ${title} deslizando`}>
      <div className="fd-top"><button className="x press" type="button" onClick={close} aria-label="Cerrar"><Ic.x /></button><span>{title}</span><span className="fd-n num">{on + 1}/{list.length}</span></div>
      <div className="fd-list" ref={box}>
        {list.map((t, i) => (
          <section key={t.n} className={`fd-s ${on === i ? "on" : ""}`} data-i={i}>
            <div className="fd-cover"><RxCover url={cover} title={title} /></div>
            <div className="fd-info">
              <span className="sc-k">Tema {t.n}</span>
              <h2 className="disp">{t.title}</h2>
              <span className="fd-art">{artist}</span>
              <div className="fd-bar"><b style={{ transform: `scaleX(${cur === t.n ? pct : 0})` }} /></div>
              <div className="fd-time"><span className="eq" aria-hidden="true"><i /><i /><i /></span><span>muestra de 30 s</span></div>
            </div>
            {canAdd && (
              <div className="fd-acts">
                <button className={`press ${added.includes(t.title) ? "on" : ""}`} type="button" onClick={() => addTop(t.title)}>
                  <span className="ico">{added.includes(t.title) ? "✓" : "+"}</span><span>Top</span>
                </button>
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
