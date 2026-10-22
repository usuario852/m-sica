"use client";
import { useEffect, useRef, useState } from "react";
import { buzz, sfx } from "@/lib/sfx";
import PendingButton from "@/components/PendingButton";

interface Hit { id: number; title: string; artist: string; cover: string | null; tracks: number | null; type: string; repeat: string | null }
interface Track { n: number; title: string; lengthMs: number | null; preview: string | null }
interface Album { id: number; title: string; artist: string; cover: string | null; releaseDate: string | null; label: string | null; genres: string[]; tracks: Track[]; durationMin: number | null; type: string }
interface Links { ytm: string | null; spotify: string | null; apple: string | null }
interface Detail { album: Album; links: Links | null; repeat: string | null }

const mmss = (ms: number | null) => (ms ? `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}` : "");

/**
 * Buscar y elegir: escribe y aparecen resultados (Deezer), o pega un enlace de otra app (Odesli).
 * Al tocar uno sube una hoja con la portada, los temas y muestras de 30 s. «Proponer» envía el formulario del servidor,
 * que vuelve a validar todo (incluidas las reglas de no repetir).
 */
export default function AlbumSearch({ slug, action }: { slug: string; action: (f: FormData) => void | Promise<void> }) {
  const [mode, setMode] = useState<"search" | "link">("search");
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loadingId, setLoadingId] = useState<number | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [why, setWhy] = useState("");
  const [paste, setPaste] = useState("");
  const audio = useRef<HTMLAudioElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (mode !== "search") return;
    const term = q.trim();
    if (term.length < 2) { setHits([]); setErr(""); return; }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const r = await fetch(`/api/music/search?g=${encodeURIComponent(slug)}&q=${encodeURIComponent(term)}`, { signal: ctrl.signal });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        setHits(j.hits); setErr("");
      } catch (e: any) {
        if (e?.name !== "AbortError") setErr(e?.message || "No pude buscar ahora.");
      } finally { setBusy(false); }
    }, 350);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q, mode, slug]);

  useEffect(() => () => audio.current?.pause(), []);
  useEffect(() => { if (detail) sheetRef.current?.focus(); }, [detail]);
  useEffect(() => {
    if (!detail) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  async function open(params: string, id: number | null) {
    setLoadingId(id); setErr("");
    try {
      const r = await fetch(`/api/music/album?g=${encodeURIComponent(slug)}&${params}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setDetail(j); setWhy("");
      sfx.whoosh(0.3);
      buzz(8);
    } catch (e: any) { setErr(e?.message || "No pude cargar ese álbum."); }
    finally { setLoadingId(null); }
  }
  function close() {
    buzz(6);
    sfx.whoosh(0.2);
    audio.current?.pause();
    setPlaying(null);
    setDetail(null);
  }
  function play(url: string) {
    buzz(8);
    sfx.click();
    if (!audio.current) audio.current = new Audio();
    const a = audio.current;
    if (playing === url) { a.pause(); setPlaying(null); return; }
    a.src = url; a.onended = () => setPlaying(null);
    a.play().then(() => setPlaying(url)).catch(() => setPlaying(null));
  }

  const a = detail?.album;
  const firstPreview = a?.tracks.find((t) => t.preview)?.preview ?? null;
  return (
    <div className="stack">
      <div role="tablist" aria-label="Cómo buscar" className="seg">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "search"}
          onClick={() => {
            sfx.click();
            buzz(8);
            setMode("search");
          }}
        >
          Buscar
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "link"}
          onClick={() => {
            sfx.click();
            buzz(8);
            setMode("link");
          }}
        >
          Pegar enlace
        </button>
      </div>

      {mode === "search" ? (
        <>
          <div className="search-field">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            <label htmlFor="q" className="sr">Álbum o artista</label>
            <input id="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Álbum o artista" autoComplete="off" enterKeyHint="search" />
            {busy ? (
              <span className="spinner" aria-label="Buscando" />
            ) : q.trim().length > 0 ? (
              <button
                type="button"
                className="search-clear"
                aria-label="Limpiar búsqueda"
                onClick={() => {
                  sfx.click();
                  buzz(6);
                  setQ("");
                  setHits([]);
                  setErr("");
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12" /></svg>
              </button>
            ) : null}
          </div>
          {err && <p className="flash e" role="alert">{err}</p>}
          {q.trim().length >= 2 && !busy && !err && <p className="small" role="status">{hits.length ? `${hits.length} resultados` : "Nada con ese nombre. Prueba con el artista, o escríbelo a mano abajo."}</p>}
          <ul className="hits">
            {hits.map((h, i) => (
              <li key={h.id} style={{ animationDelay: `${i * 40}ms` }}>
                <button type="button" className={`hit ${h.repeat ? "rep" : ""}`} onClick={() => open(`id=${h.id}`, h.id)} aria-busy={loadingId === h.id}>
                  {h.cover ? (
                    <img
                      src={h.cover}
                      alt=""
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = `/api/cover/${encodeURIComponent(h.title)}`;
                      }}
                    />
                  ) : (
                    <span className="hit-ph" />
                  )}
                  <span className="hit-text">
                    <strong>{h.title}</strong>
                    <span>{h.artist}{h.tracks ? `, ${h.tracks} temas` : ""}</span>
                    {h.repeat && <em>💡 {h.repeat}</em>}
                  </span>
                  <span className="tag">{h.type}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="small">Datos y muestras de Deezer; enlaces a otras apps con song.link.</p>
        </>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (paste.trim()) {
              sfx.click();
              buzz(8);
              open(`url=${encodeURIComponent(paste.trim())}`, -1);
            }
          }}
        >
          <div>
            <label htmlFor="lk">Pega el enlace de YouTube Music, Spotify o Apple Music</label>
            <input id="lk" type="url" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="https://music.youtube.com/…" inputMode="url" />
          </div>
          <button className="btn big" type="submit" aria-busy={loadingId === -1} disabled={loadingId === -1 || !paste.trim()}>
            {loadingId === -1 ? (
              <>
                <span className="dots3" aria-hidden="true"><i /><i /><i /></span>
                Buscando…
              </>
            ) : "Reconocer"}
          </button>
          {err && <p className="flash e" role="alert">{err}</p>}
        </form>
      )}

      {detail && a && (
        <>
          <div className="sheet-scrim" onClick={close} aria-hidden="true" />
          <div className="sheet" role="dialog" aria-modal="true" aria-label={`Vista previa de ${a.title}`} tabIndex={-1} ref={sheetRef}>
            <span className="sheet-grip" aria-hidden="true" />
            <div className="row" style={{ gap: 14, alignItems: "flex-end", flexWrap: "nowrap" }}>
              {a.cover ? (
                <img
                  className="sheet-cover"
                  src={a.cover}
                  alt={`Portada de ${a.title}`}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = `/api/cover/${encodeURIComponent(a.title)}`;
                  }}
                />
              ) : (
                <span className="sheet-cover hit-ph" />
              )}
              <div style={{ minWidth: 0 }}>
                <p style={{ fontWeight: 800, fontSize: "1.7rem", lineHeight: 0.98, letterSpacing: "-0.035em" }}>{a.title}</p>
                <p style={{ fontWeight: 600, marginTop: 4 }}>{a.artist}</p>
                <p className="small" style={{ marginTop: 2 }}>{[a.releaseDate?.slice(0, 4), a.type, `${a.tracks.length} temas`, a.durationMin ? `${a.durationMin} min` : null].filter(Boolean).join(", ")}</p>
              </div>
            </div>
            {a.genres.length > 0 && <div className="tags">{a.genres.slice(0, 4).map((g) => <span key={g} className="tag">{g}</span>)}</div>}
            {detail.repeat && (
              <p className="small" style={{ background: "rgba(58, 91, 255, 0.12)", color: "var(--fg)", border: "1px solid var(--accent, #3A5BFF)", padding: "8px 12px", borderRadius: 8, margin: "8px 0" }}>
                💡 <strong>Dato del club:</strong> {detail.repeat}. (Puedes elegirlo de todos modos si el grupo quiere volver a escucharlo).
              </p>
            )}

            {firstPreview && (
              <button type="button" className={`btn ghost big play ${playing ? "on" : ""}`} onClick={() => play(playing ?? firstPreview)}>
                {playing ? <span className="eq" aria-hidden="true"><i /><i /><i /></span> : <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>}
                {playing ? "Sonando 30 s de muestra" : "Escuchar 30 s"}
              </button>
            )}
            <details className="sheet-tracks">
              <summary>Ver los {a.tracks.length} temas</summary>
              <ol>
                {a.tracks.map((t) => (
                  <li key={t.n}>
                    <span className="grow">{t.title}</span>
                    <span className="small num">{mmss(t.lengthMs)}</span>
                    {t.preview && <button type="button" className="mini-play" onClick={() => play(t.preview!)} aria-label={`${playing === t.preview ? "Pausar" : "Escuchar"} 30 s de ${t.title}`}>{playing === t.preview ? "Pausa" : "30 s"}</button>}
                  </li>
                ))}
              </ol>
            </details>

            <form action={action} className="stack-s">
              <input type="hidden" name="deezerId" value={a.id} />
              <input type="hidden" name="title" value={a.title} />
              <input type="hidden" name="artist" value={a.artist} />
              <input type="hidden" name="releaseDate" value={a.releaseDate ?? ""} />
              <input type="hidden" name="label" value={a.label ?? ""} />
              <input type="hidden" name="genres" value={a.genres.join(", ")} />
              <input type="hidden" name="coverUrl" value={a.cover ?? ""} />
              <input type="hidden" name="tracklistJson" value={JSON.stringify(a.tracks.map((t) => ({ title: t.title, lengthMs: t.lengthMs })))} />
              <input type="hidden" name="ytmUrl" value={detail.links?.ytm ?? ""} />
              <input type="hidden" name="ytmConfirmed" value={detail.links?.ytm ? "on" : ""} />
              {detail.links?.spotify && <><input type="hidden" name="altLabel1" value="Spotify" /><input type="hidden" name="altUrl1" value={detail.links.spotify} /></>}
              {detail.links?.apple && <><input type="hidden" name="altLabel2" value="Apple Music" /><input type="hidden" name="altUrl2" value={detail.links.apple} /></>}
              <label htmlFor="ctx" style={{ margin: 0, fontWeight: 700 }}>¿Por qué lo traes? (opcional)</label>
              <textarea id="ctx" name="context" maxLength={600} placeholder="Cuéntales qué tiene de especial este disco..." style={{ minHeight: 70 }} value={why} onChange={(e) => setWhy(e.target.value)} />
              <p className="hint" style={{ marginTop: -2, fontSize: "0.78rem" }}>Aparecerá destacada en el inicio del grupo con tu color durante toda la semana.</p>
              <details className="panel flat stack-s" style={{ margin: "4px 0", background: "rgba(255,255,255,0.04)", borderRadius: 12 }}>
                <summary style={{ fontSize: "0.88rem", fontWeight: 700, cursor: "pointer" }}>
                  📅 ¿Cuándo vencerá? (Por defecto: sábado 10:00 p. m.)
                </summary>
                <div className="row" style={{ alignItems: "end", gap: 8, marginTop: 8 }}>
                  <div style={{ flex: "1 1 140px" }}>
                    <label htmlFor="sheet-targetDate" className="small">Fecha de cierre</label>
                    <input id="sheet-targetDate" name="targetDate" type="date" defaultValue={(() => {
                      const now = new Date();
                      const lima = new Date(now.getTime() - 5 * 3600_000);
                      const day = lima.getUTCDay();
                      const diff = (6 - day + 7) % 7 || 7;
                      const target = new Date(lima.getTime() + diff * 86_400_000);
                      return target.toISOString().slice(0, 10);
                    })()} />
                  </div>
                  <div style={{ flex: "1 1 110px" }}>
                    <label htmlFor="sheet-targetTime" className="small">Hora (Lima)</label>
                    <input id="sheet-targetTime" name="targetTime" type="time" defaultValue="22:00" />
                  </div>
                </div>
                <p className="small muted" style={{ margin: "4px 0 0" }}>
                  Automáticamente el sábado a las 10:00 p. m. También puedes ajustarlo en cualquier momento mientras el disco esté en curso.
                </p>
              </details>
              <p className="small">{detail.links?.ytm ? "Encontré el enlace de YouTube Music." : "No encontré el enlace de YouTube Music; podrás pegarlo después en la ficha."}</p>
              <PendingButton className="btn big" pendingText="Proponiendo álbum...">Proponer este álbum</PendingButton>
            </form>
            <button type="button" className="btn ghost" onClick={close}>Seguir buscando</button>
          </div>
        </>
      )}
    </div>
  );
}
