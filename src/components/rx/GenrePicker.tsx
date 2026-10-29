"use client";
import { useMemo, useState } from "react";
import { Ic } from "./Ic";
import { buzz, tick } from "@/lib/sfx";

/**
 * Filtro de géneros en tres niveles, dentro de un solo campo «Género: Todos ›».
 * Al abrirlo: géneros principales → tocar uno entra a sus subgéneros → tocar uno entra a sus estilos.
 * El círculo de la derecha marca o desmarca el filtro; arriba hay un buscador para todos los niveles.
 * Claves del filtro: «m:Rock», «s:Indie rock», «t:Shoegaze».
 */
export interface GenreAlbum { gmain: string[]; gsub: string[]; gdeep: { name: string; parent: string }[] }
interface Node { key: string; name: string; n: number; kids: Node[] }

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function genreMatch(a: GenreAlbum, k: string): boolean {
  const v = k.slice(2);
  if (k.startsWith("m:")) return a.gmain.includes(v);
  if (k.startsWith("s:")) return a.gsub.includes(v) || a.gdeep.some((d) => d.parent === v);
  return a.gdeep.some((d) => d.name === v);
}

function tree(items: GenreAlbum[]): Node[] {
  const mains = new Map<string, Node>();
  for (const a of items) for (const m of a.gmain) {
    const mn = mains.get(m) ?? mains.set(m, { key: `m:${m}`, name: m, n: 0, kids: [] }).get(m)!;
    mn.n++;
    for (const s of a.gsub) {
      let sn = mn.kids.find((x) => x.name === s);
      if (!sn) { sn = { key: `s:${s}`, name: s, n: 0, kids: [] }; mn.kids.push(sn); }
      sn.n++;
      for (const d of a.gdeep.filter((x) => x.parent === s)) {
        let dn = sn.kids.find((x) => x.name === d.name);
        if (!dn) { dn = { key: `t:${d.name}`, name: d.name, n: 0, kids: [] }; sn.kids.push(dn); }
        dn.n++;
      }
    }
  }
  const sort = (xs: Node[]): Node[] => xs.sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, "es")).map((x) => ({ ...x, kids: sort(x.kids) }));
  return sort([...mains.values()]);
}

export default function GenrePicker({ items, value, onChange }: { items: GenreAlbum[]; value: string[]; onChange: (v: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [path, setPath] = useState<Node[]>([]);
  const [q, setQ] = useState("");
  const root = useMemo(() => tree(items), [items]);
  // El nivel actual se recalcula desde el árbol (los conteos cambian si cambian los discos).
  const here = path.reduce<Node[]>((lvl, p) => lvl.find((x) => x.key === p.key)?.kids ?? [], root);
  const parent = path[path.length - 1] ?? null;
  const tog = (k: string) => { onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k]); tick(1100, 0.03); buzz(5); };
  const enter = (n: Node) => { setPath([...path, n]); tick(1000, 0.03); };
  const flat = useMemo(() => {
    const out: { node: Node; trail: string }[] = [];
    const walk = (ns: Node[], trail: string[]) => ns.forEach((n) => { out.push({ node: n, trail: trail.join(" › ") }); walk(n.kids, [...trail, n.name]); });
    walk(root, []);
    return out;
  }, [root]);
  if (!root.length) return null;
  const hits = q.trim() ? flat.filter((x) => norm(x.node.name).includes(norm(q.trim()))).slice(0, 30) : [];
  const label = value.length ? value.map((k) => k.slice(2)).join(", ") : "Todos";
  const Row = ({ n, trail }: { n: Node; trail?: string }) => (
    <div className="gp-row">
      <button type="button" className="gp-name" onClick={() => (n.kids.length && !trail ? enter(n) : tog(n.key))}>
        <span><b>{n.name}</b>{trail ? <small>{trail}</small> : n.kids.length ? <small>{n.kids.length} {n.key.startsWith("m:") ? (n.kids.length === 1 ? "subgénero" : "subgéneros") : n.kids.length === 1 ? "estilo" : "estilos"}</small> : null}</span>
        <em className="num">{n.n}</em>
        {n.kids.length > 0 && !trail ? <Ic.chev /> : <i className="gp-sp" />}
      </button>
      <button type="button" className="gp-check" role="checkbox" aria-checked={value.includes(n.key)} aria-label={`Filtrar por ${n.name}`} onClick={() => tog(n.key)}>{value.includes(n.key) ? <Ic.check /> : null}</button>
    </div>
  );
  return (
    <div className="gp">
      <button type="button" className="gp-field press" aria-expanded={open} onClick={() => { setOpen(!open); setPath([]); setQ(""); tick(900, 0.03); }}>
        <b>Género</b><span>{label}</span><Ic.chev />
      </button>
      {open && (
        <div className="gp-panel">
          <label className="gsearch"><Ic.search /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar género o estilo…" aria-label="Buscar género" /></label>
          {q.trim() ? (
            hits.length ? hits.map((h) => <Row key={h.node.key + h.trail} n={h.node} trail={h.trail || "Género principal"} />) : <p className="gp-empty">Ningún género con ese nombre.</p>
          ) : (
            <>
              {parent && (
                <div className="gp-crumb">
                  <button type="button" className="press" onClick={() => setPath(path.slice(0, -1))}><Ic.back />{path.length > 1 ? path[path.length - 2].name : "Géneros"}</button>
                  <span>{path.map((p) => p.name).join(" › ")}</span>
                </div>
              )}
              {parent && <Row n={{ ...parent, name: `Todo ${parent.name}`, kids: [] }} />}
              {here.map((n) => <Row key={n.key} n={n} />)}
            </>
          )}
          {value.length > 0 && <button type="button" className="lnk gp-clear" onClick={() => onChange([])}>Quitar géneros</button>}
        </div>
      )}
    </div>
  );
}
