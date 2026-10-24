"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Sheet from "./Sheet";
import Brand, { brandOf } from "./Brand";
import { Ic } from "./Ic";
import { buzz, tick } from "@/lib/sfx";

/**
 * Como la vista previa de Wikipedia: tocar una palabra subrayada (un género, una persona, una banda, un estudio)
 * abre una hoja con lo que sabemos sin salir de la ficha. «Ver más» abre su página dentro de la app;
 * los enlaces externos quedan para cuando ya no hay más que contar aquí.
 */
export interface WikiEntry {
  id: string;
  title: string;
  kind: string;
  about?: string | null;
  meta?: string | null;
  photo?: string | null;
  refs?: string[];
  src?: { url: string; title: string } | null;
  listen?: string | null;
  more: string;
}

export function openWiki(id: string) { window.dispatchEvent(new CustomEvent("rx-wiki", { detail: id })); }

export default function WikiLayer({ entries }: { entries: WikiEntry[] }) {
  const [stack, setStack] = useState<string[]>([]);
  const byId = new Map(entries.map((e) => [e.id, e]));
  const byTitle = new Map(entries.map((e) => [e.title.toLowerCase(), e]));
  const open = useCallback((id: string) => { setStack((s) => (s[s.length - 1] === id ? s : [...s, id])); tick(1300, 0.03); buzz(6); }, []);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.('a[href^="#w:"]') as HTMLAnchorElement | null;
      if (!a) return;
      e.preventDefault();
      open(a.getAttribute("href")!.slice(3));
    };
    const onEv = (e: Event) => open(String((e as CustomEvent).detail));
    document.addEventListener("click", onClick);
    window.addEventListener("rx-wiki", onEv);
    return () => { document.removeEventListener("click", onClick); window.removeEventListener("rx-wiki", onEv); };
  }, [open]);
  const cur = stack.length ? byId.get(stack[stack.length - 1]) : null;
  const close = useCallback(() => setStack([]), []);
  return (
    <Sheet open={!!cur} onClose={close} label={cur?.title ?? ""}>
      {cur && (
        <div className="wk" key={cur.id}>
          {stack.length > 1 && <button type="button" className="wk-back press" onClick={() => setStack((s) => s.slice(0, -1))}><Ic.back />{byId.get(stack[stack.length - 2])?.title}</button>}
          <div className="wk-h">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {cur.photo ? <img src={cur.photo} alt="" referrerPolicy="no-referrer" /> : <i aria-hidden="true">{cur.title.charAt(0).toUpperCase()}</i>}
            <div><span className="eyebrow">{cur.kind}</span><h3 className="disp">{cur.title}</h3>{cur.meta && <small>{cur.meta}</small>}</div>
          </div>
          {cur.about ? <p className="wk-about">{cur.about}</p> : <p className="wk-about sub">Todavía no tenemos un resumen. En «Ver más», El Rajao lo busca por ti.</p>}
          {cur.refs && cur.refs.length > 0 && (
            <>
              <p className="wk-lb">{cur.kind === "Género" ? "Referentes" : "Relacionado"}</p>
              <div className="wk-refs">{cur.refs.map((r) => {
                const e = byTitle.get(r.toLowerCase());
                return e ? <button key={r} type="button" className="press" onClick={() => open(e.id)}>{r}</button>
                  : <Link key={r} className="press" href={`${cur.more.split("?")[0]}?q=${encodeURIComponent(r)}&k=banda`}>{r}</Link>;
              })}</div>
            </>
          )}
          <div className="wk-act">
            <Link className="wk-more press" href={cur.more}>Ver más<Ic.chev /></Link>
            {cur.listen && <a className="wk-play press" href={cur.listen} target="_blank" rel="noopener noreferrer"><Brand k="ytm" size={18} />Escuchar</a>}
          </div>
          {cur.src && <a className="wk-src" href={cur.src.url} target="_blank" rel="noopener noreferrer"><Brand url={cur.src.url} size={14} label={cur.src.title} />Según {brandOf(cur.src.url).file ? brandOf(cur.src.url).name : cur.src.title}</a>}
        </div>
      )}
    </Sheet>
  );
}
