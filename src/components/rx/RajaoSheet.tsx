"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import Rajao, { type Face } from "./Rajao";
import { Ic } from "./Ic";
import { buzz, tick } from "@/lib/sfx";

/**
 * El Rajao en una hoja que sube desde su tarjeta. Primero la conversación (cada uno tiene su propia memoria),
 * luego las recomendaciones: para el club y para ti. Las canciones que nombra se pueden escuchar 30 s con ▶.
 * Se abre con el evento `rx-rajao` (detail: { tab?, q? }) o con `?rajao=chat|recs` en la dirección.
 */
type Track = { id: number; title: string; artist: string; cover: string | null };
type Msg = { role: "user" | "assistant"; text: string; sources?: { title: string; url: string }[]; tracks?: Track[]; at: string };
type Rec = { title: string; artist: string; year: string | null; why: string; cover: string | null; deezerId: number; kind: "familiar" | "explorar" };
type State = { on: boolean; out: boolean; chat: Msg[]; recs: { club: Rec[] | null; mio: Rec[] | null }; suggestions: string[] };

export function openRajao(detail: { tab?: "chat" | "recs"; q?: string } = {}) {
  window.dispatchEvent(new CustomEvent("rx-rajao", { detail }));
}

export default function RajaoSheet({ slug, label }: { slug: string; label: string }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"chat" | "recs">("chat");
  const [scope, setScope] = useState<"club" | "mio">("club");
  const [st, setSt] = useState<State | null>(null);
  const [busy, setBusy] = useState<null | "ask" | "recs">(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [playing, setPlaying] = useState<number | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y0: number; dy: number } | null>(null);
  const search = useSearchParams();
  const path = usePathname();
  const router = useRouter();

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/rajao?slug=${encodeURIComponent(slug)}`, { cache: "no-store" });
      if (r.ok) setSt(await r.json());
    } catch { /* sin red */ }
  }, [slug]);

  const post = useCallback(async (body: Record<string, unknown>) => {
    setErr(null);
    try {
      const r = await fetch("/api/rajao", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, ...body }) });
      const j = await r.json().catch(() => null);
      if (!r.ok) { setErr(j?.error ?? "El Rajao no pudo responder ahora."); return false; }
      setSt(j); return true;
    } catch { setErr("Sin conexión. Prueba otra vez."); return false; }
  }, [slug]);

  const ask = useCallback(async (text: string) => {
    const t = text.trim();
    if (t.length < 3 || busy) return;
    setQ(""); setPending(t); setBusy("ask"); buzz(6); tick(1300, 0.03);
    await post({ action: "ask", q: t });
    setPending(null); setBusy(null); tick(900, 0.04);
  }, [busy, post]);

  const genRecs = useCallback(async (s: "club" | "mio") => {
    if (busy) return;
    setBusy("recs"); await post({ action: "recs", scope: s }); setBusy(null);
  }, [busy, post]);

  // abrir/cerrar
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent).detail ?? {};
      setTab(d.tab === "recs" ? "recs" : "chat"); setOpen(true); buzz(8);
      if (d.q) setQ(String(d.q));
    };
    window.addEventListener("rx-rajao", on);
    return () => window.removeEventListener("rx-rajao", on);
  }, []);
  useEffect(() => {
    const v = search.get("rajao");
    if (v) { setTab(v === "recs" ? "recs" : "chat"); setOpen(true); router.replace(path, { scroll: false }); }
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (open && !st) load(); }, [open, st, load]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.documentElement.classList.add("rx-lock");
    window.addEventListener("keydown", k);
    return () => { window.removeEventListener("keydown", k); document.documentElement.classList.remove("rx-lock"); };
  }, [open]);
  useEffect(() => { if (!open) { audio.current?.pause(); setPlaying(null); } }, [open]);
  // Con el teclado abierto, la hoja se ajusta al alto visible: el campo para escribir nunca queda tapado.
  useEffect(() => {
    const vv = window.visualViewport; if (!open || !vv) return;
    const fit = () => { const el = panel.current; if (!el) return; el.style.height = `${vv.height}px`; el.style.top = `${vv.offsetTop}px`; };
    fit(); vv.addEventListener("resize", fit); vv.addEventListener("scroll", fit);
    return () => { vv.removeEventListener("resize", fit); vv.removeEventListener("scroll", fit); };
  }, [open]);
  // al llegar mensajes, bajar al final
  useEffect(() => { const el = list.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }); }, [st?.chat.length, pending, tab, open]);
  // recomendaciones: si no hay, se piden al abrir la pestaña
  useEffect(() => {
    if (open && tab === "recs" && st?.on && !st.out && st.recs[scope] === null && !busy && !err) genRecs(scope);
  }, [open, tab, scope, st, busy, err, genRecs]);

  const play = (t: Track) => {
    const a = audio.current ?? (audio.current = new Audio());
    if (playing === t.id) { a.pause(); setPlaying(null); return; }
    a.src = `/api/music/preview?track=${t.id}`; a.play().catch(() => setPlaying(null));
    a.onended = () => setPlaying(null);
    setPlaying(t.id); buzz(5);
  };

  // arrastrar hacia abajo para cerrar
  const onDown = (e: React.PointerEvent) => { drag.current = { y0: e.clientY, dy: 0 }; (e.target as Element).setPointerCapture?.(e.pointerId); };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    d.dy = Math.max(0, e.clientY - d.y0);
    if (panel.current) { panel.current.style.transition = "none"; panel.current.style.transform = `translateY(${d.dy}px)`; }
  };
  const onUp = () => {
    const d = drag.current; drag.current = null;
    if (panel.current) { panel.current.style.transition = ""; panel.current.style.transform = ""; }
    if (d && d.dy > 110) setOpen(false);
  };

  if (!open) return null;
  const face: Face = busy ? "pensando" : err ? "decepcionado" : st?.chat.length ? "contento" : "esceptico";
  const recs = st?.recs[scope] ?? null;

  return (
    <div className="rsheet rj-sheet" role="dialog" aria-modal="true" aria-label="El Rajao">
      <div className="scrim" onClick={() => setOpen(false)} />
      <div className="rpanel rj-full" ref={panel}>
        <div className="rj-grab" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <span className="handle" aria-hidden="true" />
          <div className="rj-head">
            <Rajao face={face} label={label} />
            <div><b className="disp">El Rajao</b><span>{busy === "ask" ? "pensando…" : busy === "recs" ? "buscando discos…" : "melómano, irónico, sin spoilers"}</span></div>
            <button className="rj-x press" onClick={() => setOpen(false)} aria-label="Cerrar"><Ic.x /></button>
          </div>
          <div className="seg2 rj-tabs" role="tablist">
            <button role="tab" aria-selected={tab === "chat"} onClick={() => setTab("chat")}>Chat</button>
            <button role="tab" aria-selected={tab === "recs"} onClick={() => setTab("recs")}>Recomendaciones</button>
          </div>
        </div>

        {!st ? <div className="rj-wait"><span className="dots3" aria-hidden="true"><i /><i /><i /></span></div>
          : !st.on ? <div className="rj-list"><p className="rj-hello">Todavía no estoy conectado: falta la clave de OpenAI en el servidor. Apenas la pongan, aquí conversamos.</p></div>
          : tab === "chat" ? (
            <>
              <div className="rj-list" ref={list} aria-live="polite">
                {st.chat.length > 0 && <button className="lnk rj-forget" onClick={() => { if (!busy) post({ action: "forget" }); }}>Borrar mi conversación</button>}
                {st.chat.length === 0 && !pending && <p className="rj-hello">Pregúntame lo que quieras del disco de la semana, del archivo del club o de música en general. De las notas de esta semana no digo nada hasta la rajada.</p>}
                {st.chat.map((m, i) => (
                  <div key={i} className={`rj-msg ${m.role}`}>
                    <p>{m.text}</p>
                    {m.tracks && m.tracks.length > 0 && (
                      <div className="rj-tracks">
                        {m.tracks.map((t) => (
                          <button key={t.id} className={`rj-tr press ${playing === t.id ? "on" : ""}`} onClick={() => play(t)} aria-label={`${playing === t.id ? "Pausar" : "Escuchar 30 segundos de"} ${t.title}`}>
                            {t.cover ? <img src={t.cover} alt="" /> : <i />}
                            <span><b>{t.title}</b><small>{t.artist}</small></span>
                            <span className="pl" aria-hidden="true">{playing === t.id ? <Ic.pause /> : <Ic.play />}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {m.sources && m.sources.length > 0 && <div className="rj-src">{m.sources.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noreferrer">{s.title}</a>)}</div>}
                  </div>
                ))}
                {pending && <><div className="rj-msg user"><p>{pending}</p></div><div className="rj-msg assistant"><span className="dots3" aria-label="El Rajao está escribiendo"><i /><i /><i /></span></div></>}
                {err && <p className="rflash err" role="alert">{err}</p>}
              </div>
              {!busy && (
                <div className="rj-sug">{st.suggestions.map((s) => <button key={s} className="press" onClick={() => ask(s)}>{s}</button>)}</div>
              )}
              <form className="rj-in" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={st.out ? "Se acabó el presupuesto del mes" : "Escríbele al Rajao…"} maxLength={300} disabled={!!busy || st.out} aria-label="Tu pregunta para El Rajao" enterKeyHint="send" />
                <button className="press" type="submit" disabled={!!busy || q.trim().length < 3 || st.out} aria-label="Enviar"><Ic.up /></button>
              </form>
            </>
          ) : (
            <div className="rj-list">
              <div className="rchips rj-scope">
                <button aria-pressed={scope === "club"} onClick={() => setScope("club")}>Para el club</button>
                <button aria-pressed={scope === "mio"} onClick={() => setScope("mio")}>Para ti</button>
              </div>
              <p className="sub" style={{ margin: "4px 0 10px" }}>{scope === "club" ? "Discos donde los gustos de todos se cruzan. Buenos candidatos para tu próximo turno." : "Solo según tus notas y lo que escribiste, aunque al resto no le encanten."}</p>
              {recs === null || (busy === "recs" && !recs?.length) ? <div className="rj-wait"><span className="dots3" aria-hidden="true"><i /><i /><i /></span><span>Buscando discos que existan de verdad…</span></div>
                : recs.length === 0 ? <p className="sub">Esta vez no encontré nada que valiera la pena. Pide otras.</p>
                : recs.map((r) => (
                  <div key={r.deezerId} className="rj-rec glass">
                    {r.cover ? <img src={r.cover} alt="" /> : <i />}
                    <div>
                      <span className="k">{r.kind === "explorar" ? "Para explorar" : "Va con lo suyo"}{r.year ? ` · ${r.year}` : ""}</span>
                      <b>{r.title}</b><small>{r.artist}</small>
                      <p>{r.why}</p>
                    </div>
                  </div>
                ))}
              {err && <p className="rflash err" role="alert">{err}</p>}
              {recs !== null && <button className="act press" style={{ marginTop: 12, width: "100%" }} disabled={!!busy || st.out} onClick={() => genRecs(scope)}>{busy === "recs" ? "Pensando…" : "Pensar otras"}</button>}
            </div>
          )}
      </div>
    </div>
  );
}

/** La tarjeta que abre la hoja (en Semana y donde aparezca El Rajao). */
export function RajaoCard({ label, kicker, text, face = "pensando", className = "raj glass press" }: { label: string; kicker: string; text: string; face?: Face; className?: string }) {
  return (
    <button type="button" className={className} onClick={() => openRajao({ tab: "chat" })} aria-haspopup="dialog">
      <Rajao face={face} label={label} />
      <div><small>{kicker}</small><p>{text}</p></div>
    </button>
  );
}
