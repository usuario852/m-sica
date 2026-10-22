"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { unzipSync, strFromU8 } from "fflate";
import { parseChat, musicOnly, albumLinks, type DateOrder } from "@/lib/import/whatsapp";
import { findRating } from "@/lib/import/ratings";
import { buzz, sfx } from "@/lib/sfx";

const MAX_ZIP = 12_000_000;
const MAX_TEXT = 2_800_000;
const PREVIEW_LIMIT = 65;

type ReviewFilter = "suggestions" | "all";

/** El chat completo permanece en este navegador. Solo se transmite la selección aprobada. */
export default function ImportUpload({ slug }: { slug: string }) {
  const [source, setSource] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [order, setOrder] = useState<DateOrder>("DMY");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "reading" | "sending" | "error">("idle");
  const [msg, setMsg] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ReviewFilter>("suggestions");
  const router = useRouter();

  const summary = useMemo(() => {
    if (!source) return null;
    const all = parseChat(source, order);
    const music = musicOnly(all);
    const musicIds = new Set(music.map((m) => m.id));
    const possibleRatings = all.filter((m) => !musicIds.has(m.id) && !!findRating([m]));
    const links = albumLinks(all);
    return { all, music, musicIds, possibleRatings, links, participants: new Set(all.map((m) => m.who)).size };
  }, [source, order]);

  const visible = useMemo(() => {
    if (!summary) return [];
    const q = query.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    const pool = filter === "suggestions" && !q ? summary.possibleRatings : summary.all;
    return pool.filter((m) => !q || `${m.who} ${m.text} ${m.date}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(q)).slice(0, PREVIEW_LIMIT);
  }, [summary, query, filter]);

  async function onFile(f: File | null) {
    if (!f) return;
    sfx.whoosh(0.3);
    buzz(10);
    setState("reading"); setMsg(""); setSource(null); setConsent(false); setSelected(new Set());
    try {
      if (f.size > MAX_ZIP) throw new Error("El archivo supera 12 MB. Exporta sin vídeos ni archivos adjuntos.");
      let text: string;
      if (/\.zip$/i.test(f.name)) {
        let seen = 0;
        const files = unzipSync(new Uint8Array(await f.arrayBuffer()), {
          filter: (x) => /\.txt$/i.test(x.name) && x.originalSize <= MAX_TEXT && ++seen <= 3,
        });
        const choices = Object.entries(files);
        const pick = choices.find(([name]) => /_chat\.txt$|chat.*\.txt$/i.test(name)) ?? choices.sort((a, b) => b[1].length - a[1].length)[0];
        if (!pick) throw new Error("No encontré un chat .txt de menos de 2.8 MB dentro del ZIP.");
        text = strFromU8(pick[1]);
      } else {
        if (f.size > MAX_TEXT) throw new Error("El chat supera 2.8 MB. Exporta un tramo más corto.");
        text = await f.text();
      }
      if (text.length > MAX_TEXT) throw new Error("El texto descomprimido es demasiado grande.");
      const all = parseChat(text, order);
      if (all.length < 3) throw new Error("No reconocí los mensajes de WhatsApp. Comprueba que el archivo sea la exportación original.");
      setSelected(new Set(musicOnly(all).map((m) => m.id)));
      setFilter("suggestions"); setQuery(""); setFileName(f.name); setSource(text); setState("idle");
    } catch (e: unknown) { setState("error"); setMsg(e instanceof Error ? e.message : "No pude abrir el chat."); }
  }

  function changeOrder(next: DateOrder) {
    if (!source) return;
    const oldMusic = summary?.musicIds ?? new Set<number>();
    const extras = [...selected].filter((id) => !oldMusic.has(id));
    const all = parseChat(source, next);
    setSelected(new Set([...musicOnly(all).map((m) => m.id), ...extras]));
    setOrder(next);
  }

  function toggle(id: number) {
    setSelected((prior) => {
      const next = new Set(prior);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  async function send() {
    if (!summary || !consent || state === "sending" || !selected.size) return;
    setState("sending"); setMsg("");
    // La selección final es visible y editable; nunca se envía el ZIP ni el chat sin filtrar.
    const chosen = summary.all.filter((m) => selected.has(m.id));
    const text = chosen.map((m) => `[${m.date}, ${m.at.slice(11)}] ${m.who}: ${m.text}`).join("\n");
    if (text.length > MAX_TEXT) { setState("error"); setMsg("La selección es demasiado grande. Reduce los mensajes."); return; }
    try {
      const res = await fetch("/api/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, text }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Oído no pudo interpretar el chat.");
      setState("idle"); setSource(null);
      router.refresh();
    } catch (e: unknown) { setState("error"); setMsg(e instanceof Error ? e.message : "No se completó la importación."); }
  }

  return <div className="stack-s">
    {!source && <label className="btn big" style={{ cursor: "pointer" }} aria-busy={state === "reading"}>
      {state === "reading" ? "Leyendo exportación…" : "Elegir el chat de WhatsApp"}
      <input type="file" accept=".zip,.txt,application/zip,text/plain" className="sr" onChange={(e) => onFile(e.target.files?.[0] ?? null)} disabled={state === "reading" || state === "sending"} />
    </label>}
    {source && summary && <section className="panel stack-s" aria-label="Vista previa de importación">
      <h2 style={{ fontSize: "1.1rem" }}>Tu chat, bajo tu control</h2>
      <p className="small" style={{ overflowWrap: "anywhere" }}>{fileName}</p>
      <div><label htmlFor="wa-date-order">Formato de fecha de WhatsApp</label>
        <select id="wa-date-order" value={order} onChange={(e) => changeOrder(e.target.value as DateOrder)}>
          <option value="DMY">Día / mes / año (habitual en Perú)</option>
          <option value="MDY">Mes / día / año</option>
        </select>
      </div>
      <p><strong>{summary.all.length}</strong> mensajes leídos en este dispositivo · <strong>{selected.size}</strong> seleccionados para la IA · <strong>{summary.links.length}</strong> enlaces de álbum reconocidos.</p>
      {summary.all.length > 0 && <p className="small muted">Fechas: {summary.all[0].date} — {summary.all[summary.all.length - 1].date}. Corrige el orden si no coinciden.</p>}
      <p className="small">El detector selecciona fragmentos musicales, pero puede omitir notas cortas o partes de reseñas. Puedes buscar mensajes de cualquier fecha y decidir cuáles enviar. Ninguna conversación adicional se comparte sin tu selección.</p>
      <div className="panel flat stack-s">
        <h3 style={{ fontSize: "1rem" }}>Revisar antes de enviar</h3>
        <p className="small">Encontré <strong>{summary.possibleRatings.length}</strong> posibles mensajes con nota que no estaban en la selección automática. Revisa su contexto: no todos los números son puntuaciones musicales.</p>
        <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
          <button className="btn ghost small" type="button" aria-pressed={filter === "suggestions"} onClick={() => { setFilter("suggestions"); setQuery(""); }}>Notas por revisar</button>
          <button className="btn ghost small" type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>Buscar en todo el chat (local)</button>
        </div>
        <label htmlFor="wa-search">Buscar fecha, frase o autor (solo en este dispositivo)</label>
        <input id="wa-search" type="search" placeholder="Escribe para localizar tu reseña…" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div style={{ maxHeight: 340, overflowY: "auto" }} className="stack-s">
          {!visible.length && <p className="small muted">Sin coincidencias en esta vista.</p>}
          {visible.map((m) => <label key={m.id} className="row" style={{ gap: 10, alignItems: "flex-start", paddingBlock: 5, borderBottom: "1px solid var(--line, rgba(127,127,127,.2))" }}>
            <input type="checkbox" checked={selected.has(m.id)} onChange={() => toggle(m.id)} style={{ width: 21, height: 21, flex: "none" }} />
            <span className="small" style={{ overflowWrap: "anywhere", minWidth: 0 }}><strong>{m.who} · {m.date}</strong><span style={{ display: "block", whiteSpace: "pre-wrap" }}>{m.text.slice(0, 420)}{m.text.length > 420 ? "…" : ""}</span></span>
          </label>)}
        </div>
        <p className="small muted">Se muestran como máximo {PREVIEW_LIMIT} mensajes por búsqueda. Para incorporar el resto de una reseña, busca otra frase o fecha y márcala. Solo los marcados se enviarán.</p>
      </div>
      <details className="stack-s"><summary style={{ cursor: "pointer", fontWeight: 700 }}>Comprobar muestra de los mensajes seleccionados</summary>
        <ol className="stack-s" style={{ paddingLeft: 18, maxHeight: 240, overflow: "auto" }}>
          {summary.all.filter((m) => selected.has(m.id)).slice(0, 9).map((m) => <li key={m.id} className="small" style={{ overflowWrap: "anywhere" }}><strong>{m.who} · {m.date}:</strong> {m.text.slice(0, 270)}</li>)}
        </ol>
      </details>
      <label className="row" style={{ gap: 10, alignItems: "flex-start" }}>
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ width: 22, height: 22, flex: "none" }} />
        <span>Confirmo que los participantes están informados y aceptan que Oído procese los mensajes seleccionados para reconstruir la historia musical.</span>
      </label>
      <div className="row" style={{ gap: 9 }}>
        <button className="btn big" type="button" onClick={send} disabled={!consent || !selected.size || state === "sending"}>{state === "sending" ? "Oído está reconstruyendo el chat…" : `Analizar ${selected.size} mensajes seleccionados`}</button>
        <button className="btn ghost" type="button" onClick={() => { setSource(null); setMsg(""); setSelected(new Set()); }} disabled={state === "sending"}>Cambiar archivo</button>
      </div>
    </section>}
    {msg && <p className="flash e" role="alert">{msg}</p>}
  </div>;
}
