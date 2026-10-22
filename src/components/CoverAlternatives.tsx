"use client";
import { useState } from "react";
import { updateAlbumCoverAction } from "@/app/actions";

interface Candidate { url: string; source: string; title: string; artist: string; releaseDate: string | null }
export default function CoverAlternatives({ slug, albumId }: { slug: string; albumId: string }) {
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const [error, setError] = useState("");
  const fetchCovers = async () => {
    setBusy(true); setError("");
    try {
      const r = await fetch(`/api/music/covers?g=${encodeURIComponent(slug)}&album=${encodeURIComponent(albumId)}`);
      const json = await r.json();
      if (!r.ok) throw new Error(json.error ?? "No pude buscar portadas");
      setCandidates(json.candidates); setChosen(json.candidates?.[0]?.url ?? null);
    } catch (e: any) { setError(e?.message ?? "Error buscando portadas"); }
    finally { setBusy(false); }
  };
  return <div className="stack-s" style={{ marginTop: 12 }}>
    <button type="button" className="btn ghost small" onClick={fetchCovers} disabled={busy} aria-busy={busy}>
      {busy ? "Buscando ediciones originales…" : "Buscar portadas alternativas"}
    </button>
    {error && <p className="small" role="alert">{error}</p>}
    {candidates && (candidates.length ? <form action={updateAlbumCoverAction.bind(null, slug, albumId)} className="stack-s">
      <input type="hidden" name="back" value={`/g/${slug}/album/${albumId}`} />
      <input type="hidden" name="coverUrl" value={chosen ?? ""} />
      <div className="row" style={{ flexWrap: "wrap", gap: 10 }} role="radiogroup" aria-label="Portadas disponibles">
        {candidates.map((c) => <button key={c.url} type="button" role="radio" aria-checked={chosen === c.url}
          onClick={() => setChosen(c.url)} style={{ width: 115, padding: 5, background: "var(--p)", border: chosen === c.url ? "3px solid var(--fg)" : "1px solid var(--fg)", borderRadius: 12, color: "var(--fg)", cursor: "pointer" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={c.url} alt={`Portada de ${c.title}`} width={103} height={103} style={{ width: "100%", aspectRatio: 1, borderRadius: 6, objectFit: "cover" }} />
          <span className="small" style={{ display: "block", marginTop: 5, lineHeight: 1.2 }}>{c.source}</span>
          {c.releaseDate && <span className="small muted">{c.releaseDate.slice(0, 4)}</span>}
        </button>)}
      </div>
      <button className="btn small" type="submit" disabled={!chosen}>Usar la portada seleccionada</button>
    </form> : <p className="small muted">No hay portada confirmada en estas fuentes. Puedes seguir usando tu enlace manual.</p>)}
  </div>;
}
