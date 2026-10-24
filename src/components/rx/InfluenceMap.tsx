"use client";
import { useState } from "react";
import { openWiki } from "./WikiLayer";
import { buzz, tick } from "@/lib/sfx";

/**
 * Red de conexiones con el artista al centro: alrededor, quienes lo influyeron, a quienes influyó,
 * los que suenan parecido y con quienes trabajó. Cada tipo tiene su línea; los chips filtran.
 * Cada nombre se toca para saber más (hoja tipo Wikipedia).
 */
export interface MapNode { name: string; photo: string | null; wiki: string }
export interface MapData { center: MapNode; from: MapNode[]; to: MapNode[]; like: MapNode[]; with: MapNode[] }
type Rel = "from" | "to" | "like" | "with";
const REL: Record<Rel, string> = { from: "Lo influenciaron", to: "Influyó en", like: "Suenan parecido", with: "Trabajaron juntos" };
const MAX = 12;

function Ph({ n }: { n: MapNode }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <span className="im-ph">{n.photo ? <img src={n.photo} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <i>{n.name.replace(/^the\s+/i, "").charAt(0).toUpperCase()}</i>}</span>;
}

export default function InfluenceMap({ data }: { data: MapData }) {
  const rels = (Object.keys(REL) as Rel[]).filter((r) => data[r].length);
  const [only, setOnly] = useState<Rel | null>(null);
  const all = (only ? [only] : rels).flatMap((r) => data[r].map((n) => ({ n, r })));
  const nodes = all.slice(0, MAX);
  const hidden = all.length - nodes.length;
  // Posiciones en un círculo (en % del cuadro), empezando arriba; con muchos nodos, dos anillos alternados.
  const two = nodes.length > 8;
  const pos = nodes.map((_, i) => {
    const a = -Math.PI / 2 + (i / Math.max(1, nodes.length)) * Math.PI * 2;
    const r = two ? (i % 2 ? 30 : 41) : 38;
    return { x: 50 + r * Math.cos(a), y: 50 + r * Math.sin(a) };
  });
  const pick = (r: Rel | null) => { setOnly(r); tick(1100, 0.03); buzz(5); };
  return (
    <div className="im glass">
      {rels.length > 1 && (
        <div className="im-f" role="tablist" aria-label="Tipo de conexión">
          <button type="button" role="tab" aria-selected={!only} onClick={() => pick(null)}>Todas</button>
          {rels.map((r) => <button key={r} type="button" role="tab" aria-selected={only === r} onClick={() => pick(r)}><i className={`im-k ${r}`} />{REL[r]}</button>)}
        </div>
      )}
      <div className="im-net">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          {nodes.map(({ r }, i) => <line key={i} className={`im-l ${r}`} x1="50" y1="50" x2={pos[i].x} y2={pos[i].y} vectorEffect="non-scaling-stroke" />)}
        </svg>
        <button type="button" className="im-n big press" style={{ left: "50%", top: "50%" }} onClick={() => openWiki(data.center.wiki)}><Ph n={data.center} /><b>{data.center.name}</b></button>
        {nodes.map(({ n, r }, i) => (
          <button key={`${r}:${n.name}`} type="button" className={`im-n press ${r}`} style={{ left: `${pos[i].x}%`, top: `${pos[i].y}%`, animationDelay: `${i * 40}ms` }} onClick={() => openWiki(n.wiki)} aria-label={`${n.name}: ${REL[r].toLowerCase()}`}>
            <Ph n={n} /><b>{n.name}</b>
          </button>
        ))}
      </div>
      {rels.length > 0 && (
        <div className="im-leg" aria-hidden="true">{rels.map((r) => <span key={r}><i className={`im-k ${r}`} />{REL[r]}</span>)}</div>
      )}
      {hidden > 0 && <p className="im-more">Y {hidden} más: filtra arriba para verlos.</p>}
    </div>
  );
}
