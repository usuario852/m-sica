"use client";
import { useState } from "react";
import { openWiki } from "./WikiLayer";

/**
 * Árbol de influencias: arriba quienes lo influyeron, al centro el artista, abajo a quienes influyó.
 * A los costados, los que suenan parecido y con quienes trabajó. Cada nombre se toca para saber más.
 */
export interface MapNode { name: string; photo: string | null; wiki: string }
export interface MapData { center: MapNode; from: MapNode[]; to: MapNode[]; like: MapNode[]; with: MapNode[] }

function Node({ n, big, i = 0 }: { n: MapNode; big?: boolean; i?: number }) {
  return (
    <button type="button" className={`im-n press${big ? " big" : ""}`} onClick={() => openWiki(n.wiki)} style={{ animationDelay: `${i * 45}ms` }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <span className="im-ph">{n.photo ? <img src={n.photo} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <i>{n.name.replace(/^the\s+/i, "").charAt(0).toUpperCase()}</i>}</span>
      <b>{n.name}</b>
    </button>
  );
}

function Row({ nodes, start }: { nodes: MapNode[]; start: number }) {
  return <div className="im-row">{nodes.map((n, k) => <Node key={n.name} n={n} i={start + k} />)}</div>;
}

/** Curvas desde cada nodo de una fila hasta el centro (coordenadas en % del ancho). */
function Links({ count, up }: { count: number; up: boolean }) {
  if (!count) return null;
  const xs = Array.from({ length: count }, (_, k) => ((k + 0.5) / count) * 100);
  return (
    <svg className="im-lk" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
      {xs.map((x) => <path key={x} d={up ? `M${x} 0 C ${x} 22, 50 18, 50 40` : `M50 0 C 50 22, ${x} 18, ${x} 40`} vectorEffect="non-scaling-stroke" />)}
    </svg>
  );
}

export default function InfluenceMap({ data }: { data: MapData }) {
  const [all, setAll] = useState(false);
  const cap = (xs: MapNode[]) => (all ? xs : xs.slice(0, 4));
  const from = cap(data.from), to = cap(data.to);
  const more = data.from.length > 4 || data.to.length > 4 || data.like.length > 6;
  return (
    <div className="im glass">
      {from.length > 0 && <><p className="im-lb">Lo influenciaron</p><Row nodes={from} start={0} /><Links count={from.length} up /></>}
      <div className="im-c"><Node n={data.center} big /></div>
      {to.length > 0 && <><Links count={to.length} up={false} /><Row nodes={to} start={from.length} /><p className="im-lb">Influyó en</p></>}
      {data.like.length > 0 && <div className="im-side"><p className="im-lb">Suenan parecido</p><div className="im-strip">{(all ? data.like : data.like.slice(0, 6)).map((n, k) => <Node key={n.name} n={n} i={k} />)}</div></div>}
      {data.with.length > 0 && <div className="im-side"><p className="im-lb">Trabajaron juntos</p><div className="im-strip">{data.with.map((n, k) => <Node key={n.name} n={n} i={k} />)}</div></div>}
      {more && <button type="button" className="fx-more press" onClick={() => setAll(!all)}>{all ? "Ver menos" : "Ver todo el árbol"}</button>}
    </div>
  );
}
