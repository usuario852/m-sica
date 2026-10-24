"use client";
import Link from "next/link";
import { Ic } from "./Ic";
import { useEffect, useState } from "react";
import Rajao, { defaultFace, isFace, type Face } from "./Rajao";

/** Portada cuadrada; si la imagen falla, queda un cuadro con el título (nunca el ícono de imagen rota). */
export function RxCover({ url, title, className = "", priority }: { url: string | null | undefined; title: string; className?: string; priority?: boolean }) {
  const [bad, setBad] = useState(false);
  return (
    <div className={className}>
      <div className="cv">
        {url && !bad
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={url} alt={`Portada de ${title}`} referrerPolicy="no-referrer" decoding="async" fetchPriority={priority ? "high" : "auto"} draggable={false} onError={() => setBad(true)} />
          : <span className="cv-ph">{title}</span>}
      </div>
    </div>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");
/** Cuenta regresiva con segundos: «2d 21:10:20». */
export function Clock({ target }: { target: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  if (now === null) return <span className="big disp num">&nbsp;</span>;
  const ms = Math.max(0, new Date(target).getTime() - now), s = Math.floor(ms / 1000);
  if (ms === 0) return <span className="big disp">Tiempo cumplido</span>;
  const d = Math.floor(s / 86400);
  return <span className="big disp num" aria-label={`Faltan ${d} días y ${Math.floor((s % 86400) / 3600)} horas`}>{d > 0 ? `${d}d ` : ""}{pad(Math.floor((s % 86400) / 3600))}:{pad(Math.floor((s % 3600) / 60))}:{pad(s % 60)}</span>;
}

const FACE_KEY = "musica-face";
export function myFace(userId: string): Face {
  try { const f = localStorage.getItem(FACE_KEY); if (isFace(f)) return f; } catch {}
  return defaultFace(userId);
}
export function setMyFace(f: Face) {
  try { localStorage.setItem(FACE_KEY, f); } catch {}
  window.dispatchEvent(new Event("rx-face"));
}

/** Tu Rajao arriba a la derecha: lleva a tu perfil y ajustes. */
export function MeButton({ userId, color }: { userId: string; color: string }) {
  const [face, setFace] = useState<Face>(defaultFace(userId));
  useEffect(() => {
    const on = () => setFace(myFace(userId));
    on(); window.addEventListener("rx-face", on);
    return () => window.removeEventListener("rx-face", on);
  }, [userId]);
  return (
    <span className="mebs">
      <Link href="/settings" className="gearb press" aria-label="Ajustes"><Ic.gear /></Link>
      <Link href="/profile" className="meb press" aria-label="Tu perfil"><Rajao face={face} label={color} /></Link>
    </span>
  );
}

/** Aviso flotante arriba. Se dispara con toast("Título", "texto"). */
export function toast(head: string, text = "") { window.dispatchEvent(new CustomEvent("rx-toast", { detail: { head, text } })); }
export function Toaster() {
  const [t, setT] = useState<{ head: string; text: string } | null>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    let id: ReturnType<typeof setTimeout>;
    const h = (e: Event) => { setT((e as CustomEvent).detail); setOn(true); clearTimeout(id); id = setTimeout(() => setOn(false), 3200); };
    window.addEventListener("rx-toast", h);
    return () => { window.removeEventListener("rx-toast", h); clearTimeout(id); };
  }, []);
  if (!t) return <div className="sr" role="status" aria-live="polite" />;
  return <div className={`toast ${on ? "on" : ""}`} role="status" aria-live="polite"><b>{t.head}</b>{t.text}</div>;
}

/** Título grande que se achica hasta que la palabra más larga quepa en el ancho. */
export function FitTitle({ text, max = 48, min = 24, className = "ttl disp", id }: { text: string; max?: number; min?: number; className?: string; id?: string }) {
  const [size, setSize] = useState(max);
  const ref = (el: HTMLHeadingElement | null) => {
    if (!el) return;
    requestAnimationFrame(() => {
      const w = el.clientWidth; if (!w) return;
      const probe = document.createElement("span");
      probe.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;font:inherit;letter-spacing:inherit";
      el.appendChild(probe);
      let fs = max;
      const widest = () => Math.max(...text.split(/\s+/).map((x) => { probe.textContent = x; return probe.getBoundingClientRect().width; }));
      el.style.fontSize = fs + "px";
      while (fs > min && widest() > w) { fs -= 2; el.style.fontSize = fs + "px"; }
      probe.remove();
      if (fs !== size) setSize(fs);
    });
  };
  return <h1 id={id} ref={ref} className={className} style={{ fontSize: size }}>{text}</h1>;
}
