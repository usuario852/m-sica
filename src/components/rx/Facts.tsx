"use client";
import { useState } from "react";
import Brand, { brandOf } from "./Brand";
import Linked, { type LinkTerm } from "./Linked";
import { buzz, tick } from "@/lib/sfx";

/**
 * Datos del disco en un solo lugar: lo curioso de todas las fuentes, sin repetidos ni obviedades.
 * Tarjetas con el logo y el nombre de la fuente (tocar la tarjeta abre la fuente), filtros por tema
 * y 6 de entrada con «Ver más».
 */
export type Topic = "grabacion" | "contexto" | "canciones" | "portada" | "critica";
export interface FactItem { text: string; topic: Topic; url: string; source: string }
const LABEL: Record<Topic, string> = { grabacion: "Grabación", contexto: "Contexto", canciones: "Canciones", portada: "Portada", critica: "Crítica" };
const ORDER: Topic[] = ["grabacion", "canciones", "contexto", "portada", "critica"];

/** Nombre corto y legible de la fuente: «Pitchfork», «Wikipedia», «subpop.com». */
function sourceName(url: string, title: string): string {
  const b = brandOf(url);
  if (b.file) return b.name;
  const t = title.replace(/\s*[|·–-]\s*.*$/, "").trim();
  return t && t.length <= 28 && !/^https?:/.test(t) ? t : b.name.replace(/^www\./, "");
}

export default function Facts({ items, terms }: { items: FactItem[]; terms: LinkTerm[] }) {
  const [topic, setTopic] = useState<Topic | "todo">("todo");
  const [all, setAll] = useState(false);
  const topics = ORDER.filter((t) => items.some((x) => x.topic === t));
  const list = items.filter((x) => topic === "todo" || x.topic === topic);
  const shown = all ? list : list.slice(0, 6);
  const pick = (t: Topic | "todo") => { setTopic(t); setAll(false); tick(1100, 0.03); buzz(5); };
  return (
    <>
      {topics.length > 1 && (
        <div className="fx-chips" role="tablist" aria-label="Temas">
          <button type="button" role="tab" aria-selected={topic === "todo"} onClick={() => pick("todo")}>Todo <small>{items.length}</small></button>
          {topics.map((t) => <button key={t} type="button" role="tab" aria-selected={topic === t} onClick={() => pick(t)}>{LABEL[t]} <small>{items.filter((x) => x.topic === t).length}</small></button>)}
        </div>
      )}
      <ul className="fx-list">
        {shown.map((x, i) => (
          <li key={x.text} className="fx glass" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
            <span className="fx-t">{LABEL[x.topic]}</span>
            <p><Linked text={x.text} terms={terms} /></p>
            <a className="fx-src press" href={x.url} target="_blank" rel="noopener noreferrer">
              <Brand url={x.url} size={18} label={sourceName(x.url, x.source)} /><span>{sourceName(x.url, x.source)}</span>
            </a>
          </li>
        ))}
      </ul>
      {list.length > 6 && (
        <button type="button" className="fx-more press" onClick={() => { setAll(!all); buzz(5); }}>{all ? "Ver menos" : `Ver ${list.length - 6} más`}</button>
      )}
    </>
  );
}
