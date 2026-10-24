"use client";
import { useRef, useState } from "react";
import Brand, { brandOf } from "./Brand";
import Sheet from "./Sheet";
import { Ic } from "./Ic";
import { buzz, tick } from "@/lib/sfx";

function Thumb({ src }: { src: string }) {
  const [ok, setOk] = useState(true);
  // eslint-disable-next-line @next/next/no-img-element
  return ok ? <img className="fd-ph" src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setOk(false)} /> : null;
}

/**
 * «¿Sabías que…?»: un dato a la vez, en una sola tarjeta que ocupa poco. Se pasa con las flechas o deslizando.
 * Tocar el dato abre una hoja con el detalle y de dónde sale (la fuente no se muestra en la tarjeta).
 */
export type Topic = "grabacion" | "contexto" | "canciones" | "portada" | "critica";
export interface FactItem { text: string; topic: Topic; url: string; source: string; detail?: string; more?: { url: string; title: string }[]; photo?: string | null }
const LABEL: Record<Topic, string> = { grabacion: "Grabación", contexto: "Contexto", canciones: "Canciones", portada: "Portada", critica: "Crítica" };

function sourceName(url: string, title: string): string {
  const b = brandOf(url);
  if (b.file) return b.name;
  const t = title.replace(/\s*[|·–-]\s*.*$/, "").trim();
  return t && t.length <= 32 && !/^https?:/.test(t) ? t : b.name.replace(/^www\./, "");
}

export default function Facts({ items }: { items: FactItem[] }) {
  const [i, setI] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [open, setOpen] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const n = items.length;
  if (!n) return null;
  const go = (d: 1 | -1) => { setDir(d); setI((x) => (x + d + n) % n); tick(d > 0 ? 1200 : 1000, 0.025); buzz(4); };
  const x = items[i];
  const srcs = [{ url: x.url, title: x.source }, ...(x.more ?? [])];
  return (
    <>
      <div className="fd glass"
        onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
        onTouchEnd={(e) => {
          const t = touch.current; touch.current = null; if (!t) return;
          const dx = e.changedTouches[0].clientX - t.x, dy = e.changedTouches[0].clientY - t.y;
          if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.4) go(dx < 0 ? 1 : -1);
        }}>
        <span className="eyebrow">¿Sabías que…?<em>{LABEL[x.topic]}</em></span>
        <button type="button" className="fd-card" key={i} style={{ animationName: dir > 0 ? "fdIn" : "fdInL" }} onClick={() => { setOpen(true); buzz(5); }} aria-label={`${x.text}. Ver detalle`}>
          <span className="fd-row"><span className="fd-tx">{x.text}</span>{x.photo && <Thumb key={x.photo} src={x.photo} />}</span>
          <small>Tocar para ver más</small>
        </button>
        {n > 1 && (
          <div className="fd-nav">
            <button type="button" className="press" onClick={() => go(-1)} aria-label="Dato anterior"><Ic.back /></button>
            <span className="num">{i + 1} de {n}</span>
            <button type="button" className="press fd-next" onClick={() => go(1)} aria-label="Dato siguiente"><Ic.back /></button>
          </div>
        )}
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} label="Dato curioso">
        <div className="wk">
          <span className="eyebrow">{LABEL[x.topic]}</span>
          <h3 className="disp fd-h">{x.text}</h3>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {x.photo && <img className="fd-big" src={x.photo} alt="" loading="lazy" referrerPolicy="no-referrer" />}
          {x.detail && <p className="wk-about">{x.detail}</p>}
          <p className="wk-lb">De dónde sale</p>
          <div className="fd-srcs">{srcs.map((s) => (
            <a key={s.url} className="fd-src press" href={s.url} target="_blank" rel="noopener noreferrer"><Brand url={s.url} size={20} label={sourceName(s.url, s.title)} /><span>{sourceName(s.url, s.title)}</span><Ic.chev /></a>
          ))}</div>
          {n > 1 && <button type="button" className="wk-more press" style={{ marginTop: 14 }} onClick={() => go(1)}>Siguiente dato<Ic.chev /></button>}
        </div>
      </Sheet>
    </>
  );
}
