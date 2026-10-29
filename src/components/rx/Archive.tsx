"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { RxCover } from "./Bits";
import { Ic } from "./Ic";
import Rajao from "./Rajao";
import { buzz, tick } from "@/lib/sfx";

export interface ArItem { id: string; n: number; title: string; artist: string; cover: string | null; genres: string[]; gmain: string[]; gsub: string[]; avg: number | null; scores: Record<string, number>; picker: string; month: string }
export interface ArMember { id: string; name: string; color: string }

type Sort = "reciente" | "prom";
type Group = "no" | "jornada" | "mes";
interface State { view: "muro" | "lista"; sort: Sort; group: Group; pick: string[]; gen: string[] }
const DEF: State = { view: "muro", sort: "reciente", group: "no", pick: [], gen: [] };
/** Lo guardado por versiones anteriores (orden por persona, ascendente, sin agrupar) vuelve a valores válidos. */
const clean = (v: any): State => ({ ...DEF, ...v, sort: v?.sort === "prom" ? "prom" : "reciente", group: v?.group === "mes" || v?.group === "jornada" ? v.group : "no", pick: Array.isArray(v?.pick) ? v.pick : [], gen: Array.isArray(v?.gen) ? v.gen.filter((g: unknown) => typeof g === "string" && /^[ms]:/.test(g)) : [] });
const KEY = "musica-archivo2";
const gnorm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const f2 = (x: number | null | undefined) => (x == null ? "–" : x.toFixed(2));
const f1 = (x: number | null | undefined) => (x == null ? "–" : Number.isInteger(x) ? String(x) : x.toFixed(1));
const ini = (s: string) => s.trim().charAt(0).toUpperCase();
const monthName = (k: string) => { const [y, m] = k.split("-").map(Number); const t = new Intl.DateTimeFormat("es-PE", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 15))); return `${t[0].toUpperCase()}${t.slice(1)} ${y}`; };

/**
 * El archivo: muro de portadas (o lista), un solo botón «Ordenar y filtrar» con hoja,
 * orden por fecha, por promedio o por la nota de alguien; filtros por quién eligió y por género;
 * grupos por jornada (una vuelta de turnos) o por mes, con el mejor de cada grupo (empates compartidos).
 */
export default function Archive({ slug, items, members, perJornada, clubAvg }: { slug: string; items: ArItem[]; members: ArMember[]; perJornada: number; clubAvg: number | null }) {
  const [st, setSt] = useState<State>(DEF);
  const [sheet, setSheet] = useState(false);
  useEffect(() => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (v && typeof v === "object") setSt(clean(v)); } catch {} }, []);
  const upd = (p: Partial<State>) => setSt((s) => { const n = { ...s, ...p }; try { localStorage.setItem(KEY, JSON.stringify(n)); } catch {} tick(1100, 0.03); buzz(5); return n; });
  const M = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const who = (id: string) => M.get(id) ?? { id, name: "?", color: "#888" };
  const hl: string | null = null;
  // Géneros: familias principales con su cantidad y, dentro de cada una, sus subgéneros.
  const fam = useMemo(() => {
    const m = new Map<string, { n: number; subs: Map<string, number> }>();
    for (const a of items) for (const g of a.gmain) {
      const e = m.get(g) ?? m.set(g, { n: 0, subs: new Map() }).get(g)!; e.n++;
      for (const s of a.gsub) e.subs.set(s, (e.subs.get(s) ?? 0) + 1);
    }
    return [...m.entries()].map(([name, e]) => ({ name, n: e.n, subs: [...e.subs.entries()].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], "es")) })).sort((x, y) => y.n - x.n || x.name.localeCompare(y.name, "es"));
  }, [items]);
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const allSubs = useMemo(() => { const m = new Map<string, number>(); for (const a of items) for (const s of a.gsub) m.set(s, (m.get(s) ?? 0) + 1); return [...m.entries()].sort((x, y) => y[1] - x[1]); }, [items]);
  const hasGen = (a: ArItem, k: string) => (k.startsWith("m:") ? a.gmain.includes(k.slice(2)) : a.gsub.includes(k.slice(2)));
  const togG = (k: string) => upd({ gen: st.gen.includes(k) ? st.gen.filter((x) => x !== k) : [...st.gen, k] });
  const pickers = useMemo(() => members.filter((m) => items.some((a) => a.picker === m.id)), [members, items]);

  const key = (a: ArItem) => (st.sort === "reciente" ? a.n : a.avg ?? -1);
  const list = useMemo(() => items
    .filter((a) => (!st.pick.length || st.pick.includes(a.picker)) && (!st.gen.length || st.gen.some((k) => hasGen(a, k))))
    .sort((a, b) => (key(b) - key(a)) || (b.n - a.n)), [items, st]); // eslint-disable-line react-hooks/exhaustive-deps
  const jor = (a: ArItem) => Math.ceil(a.n / perJornada);
  const best = (g: ArItem[]) => { const vals = g.map((a) => a.avg ?? -1); const m = Math.max(...vals); return m < 0 ? [] : g.filter((a) => a.avg === m).map((a) => a.id); };

  const groups = useMemo(() => {
    const map = new Map<string, ArItem[]>();
    if (st.group === "no") return [{ key: "all", head: "", full: [] as ArItem[], list }];
    for (const a of list) { const k = st.group === "jornada" ? String(jor(a)).padStart(4, "0") : a.month; (map.get(k) ?? map.set(k, []).get(k)!).push(a); }
    const keys = [...map.keys()].sort((x, y) => y.localeCompare(x));
    return keys.map((k) => {
      const full = items.filter((a) => (st.group === "jornada" ? String(jor(a)).padStart(4, "0") : a.month) === k);
      return { key: k, head: st.group === "jornada" ? `Jornada ${Number(k)}` : monthName(k), full, list: map.get(k)! };
    });
  }, [list, st.group, st.sort]); // eslint-disable-line react-hooks/exhaustive-deps

  const sortLabel = st.sort === "reciente" ? "Más recientes" : "Mayor puntuación";
  const nF = st.pick.length + st.gen.length;
  const href = (a: ArItem) => `/g/${slug}/archive/${a.id}`;

  const tile = (a: ArItem, isBest: boolean, i: number) => {
    const p = who(a.picker); const v = hl ? a.scores[hl] : a.avg;
    return (
      <Link key={a.id} className={`tile press ${isBest ? "best" : ""}`} href={href(a)} style={{ animationDelay: `${i * 35}ms` }} aria-label={`${a.title}, ${hl ? `nota de ${who(hl).name} ${f1(v)}` : `promedio ${f2(a.avg)}`}, lo eligió ${p.name}`}>
        <RxCover url={a.cover} title={a.title} />
        <span className="ttag"><b className="disp num">{hl ? f1(v) : f2(v)}</b><small>{hl ? `nota de ${who(hl).name}` : `de ${p.name}`}</small></span>
        {isBest && st.group !== "no" && <span className="bestb">{st.group === "mes" ? "mejor del mes" : "mejor de la jornada"}</span>}
      </Link>
    );
  };
  const row = (a: ArItem, isBest: boolean, i: number) => (
    <Link key={a.id} className="lrow press" href={href(a)} style={{ animationDelay: `${i * 30}ms` }}>
      <RxCover url={a.cover} title={a.title} className="lc" />
      <span className="lmid">
        <b>{a.title}</b>
        <span className="lsub">{a.artist} · eligió {who(a.picker).name}{isBest && <> · <em>mejor</em></>}</span>
        <span className="lsc">{members.filter((m) => a.scores[m.id] != null).map((m) => <i key={m.id} className={hl === m.id ? "on" : ""} style={{ ["--pc" as string]: m.color }}><u>{ini(m.name)}</u>{f1(a.scores[m.id])}</i>)}</span>
      </span>
      <span className="lavg disp num">{hl ? f1(a.scores[hl]) : f2(a.avg)}<small>{hl ? who(hl).name : "prom."}</small></span>
    </Link>
  );
  const wrap = (els: React.ReactNode[]) => (st.view === "muro" ? <div className="wall">{els}</div> : <div className="lst">{els}</div>);

  return (
    <>
      <p className="sub">{items.length} {items.length === 1 ? "disco" : "discos"}{clubAvg != null ? <> · promedio del club {f2(clubAvg)}</> : null}</p>
      <div className="abar">
        <button className="ofbtn press" type="button" onClick={() => { setSheet(true); tick(800, 0.05); buzz(6); }}><Ic.sliders /><span>Ordenar y filtrar</span>{nF > 0 && <b className="num">{nF}</b>}</button>
        <div className="vsw" role="group" aria-label="Vista">
          <button type="button" aria-pressed={st.view === "muro"} aria-label="Muro" onClick={() => upd({ view: "muro" })}><Ic.grid /></button>
          <button type="button" aria-pressed={st.view === "lista"} aria-label="Lista" onClick={() => upd({ view: "lista" })}><Ic.list /></button>
        </div>
      </div>
      <div className="actf">
        <span className="af">{sortLabel}</span>
        {st.group !== "no" && <span className="af">{st.group === "jornada" ? "Por jornada" : "Por mes"}</span>}
        {st.pick.map((k) => <button key={k} type="button" className="af x" onClick={() => upd({ pick: st.pick.filter((x) => x !== k) })}>De {who(k).name} ✕</button>)}
        {st.gen.map((g) => <button key={g} type="button" className="af x" onClick={() => upd({ gen: st.gen.filter((x) => x !== g) })}>{g.slice(2)} ✕</button>)}
        <span className="afn">{list.length} de {items.length}</span>
      </div>

      {list.length === 0 ? (
        <div className="empty glass"><Rajao face="pensando" /><p>{items.length ? "Ningún disco cumple esos filtros." : "Todavía no hay discos revelados."}</p>{items.length > 0 && <button className="lnk" type="button" onClick={() => upd({ pick: [], gen: [] })}>Quitar filtros</button>}</div>
      ) : groups.map((g) => {
        const b = best(g.full);
        const champ = g.full.filter((a) => b.includes(a.id));
        return (
          <section key={g.key} className="grp">
            {g.head && <div className="grp-h"><h2 className="disp">{g.head}</h2><span>{st.group === "jornada" ? `${g.full.length} de ${perJornada}` : `${g.full.length} ${g.full.length === 1 ? "disco" : "discos"}`}</span></div>}
            {champ.length > 0 && <p className="grp-best">Mejor: <b>{champ.map((c) => c.title).join(" y ")}</b> · {f2(champ[0].avg)}{champ.length > 1 ? " · empate" : ""}</p>}
            {wrap(g.list.map((a, i) => (st.view === "muro" ? tile(a, b.includes(a.id), i) : row(a, b.includes(a.id), i))))}
          </section>
        );
      })}

      {sheet && (
        <div className="rsheet">
          <div className="scrim" onClick={() => setSheet(false)} />
          <div className="rpanel tall" role="dialog" aria-label="Ordenar y filtrar">
            <button className="shx press" type="button" onClick={() => setSheet(false)} aria-label="Cerrar"><Ic.x /></button>
            <div className="grab" />
            <h3 className="gh disp">Ordenar y filtrar</h3>
            <p className="h3">Ordenar</p>
            <div className="seg3" role="radiogroup" aria-label="Ordenar">
              {([["reciente", "Más recientes"], ["prom", "Mayor puntuación"]] as const).map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={st.sort === k} onClick={() => upd({ sort: k })}>{l}</button>)}
            </div>
            <p className="h3">Agrupar</p>
            <div className="seg3" role="radiogroup" aria-label="Agrupar">
              {([["no", "Sin agrupar"], ["jornada", "Por jornada"], ["mes", "Por mes"]] as const).map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={st.group === k} onClick={() => upd({ group: k })}>{l}</button>)}
            </div>
            <p className="h3">Quién lo recomendó</p>
            <div className="optg">
              {pickers.map((m) => <button key={m.id} type="button" aria-pressed={st.pick.includes(m.id)} onClick={() => upd({ pick: st.pick.includes(m.id) ? st.pick.filter((x) => x !== m.id) : [...st.pick, m.id] })}><span className="av" style={{ ["--pc" as string]: m.color }}>{ini(m.name)}</span>{m.name}</button>)}
            </div>
            {fam.length > 0 && <>
              <p className="h3">Género</p>
              <label className="gsearch"><Ic.search /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar género…" aria-label="Buscar género" /></label>
              {q.trim() ? (
                <div className="optg">
                  {[...fam.map((f) => [`m:${f.name}`, f.name, f.n] as const), ...allSubs.map(([sn, c]) => [`s:${sn}`, sn, c] as const)]
                    .filter(([, name]) => gnorm(name).includes(gnorm(q.trim())))
                    .map(([k, name, c]) => <button key={k} type="button" aria-pressed={st.gen.includes(k)} onClick={() => togG(k)}>{name} <small className="num">{c}</small></button>)}
                </div>
              ) : (
                <div className="gfam">
                  {fam.map((f) => (
                    <div key={f.name} className={`gf ${open === f.name ? "open" : ""}`}>
                      <div className="gf-h">
                        <button type="button" aria-pressed={st.gen.includes(`m:${f.name}`)} onClick={() => togG(`m:${f.name}`)}>{f.name} <small className="num">{f.n}</small></button>
                        {f.subs.length > 0 && <button type="button" className="gf-x" aria-expanded={open === f.name} aria-label={`Subgéneros de ${f.name}`} onClick={() => { setOpen(open === f.name ? null : f.name); tick(1000, 0.03); }}><Ic.down /></button>}
                      </div>
                      {open === f.name && <div className="optg gf-subs">{f.subs.map(([sn, c]) => <button key={sn} type="button" aria-pressed={st.gen.includes(`s:${sn}`)} onClick={() => togG(`s:${sn}`)}>{sn} <small className="num">{c}</small></button>)}</div>}
                    </div>
                  ))}
                </div>
              )}
            </>}
            <div className="shfoot">
              <button className="lnk" type="button" onClick={() => upd({ sort: "reciente", group: "no", pick: [], gen: [] })}>Limpiar</button>
              <button className="rcta press" type="button" onClick={() => setSheet(false)}>Ver {list.length} {list.length === 1 ? "disco" : "discos"}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
