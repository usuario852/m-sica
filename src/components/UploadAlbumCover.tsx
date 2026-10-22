"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

export default function UploadAlbumCover({ slug, albumId }: { slug: string; albumId: string }) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  async function send(file: File | null) {
    if (!file || busy) return;
    setFeedback("");
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 5_000_000) {
      setFeedback("Selecciona un JPG, PNG o WebP de hasta 5 MB."); return;
    }
    const data = new FormData();
    data.set("slug", slug); data.set("albumId", albumId); data.set("image", file);
    setBusy(true);
    try {
      const response = await fetch("/api/music/cover-upload", { method: "POST", body: data });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "No se pudo subir la portada.");
      setFeedback("Portada actualizada y guardada en Supabase. Los Wrapped históricos se conservan.");
      router.refresh();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Error al subir la portada.");
    } finally { setBusy(false); if (input.current) input.current.value = ""; }
  }
  return <div className="stack-s" style={{ marginTop: 12 }}>
    <label htmlFor={`upload-cover-${albumId}`} className="small" style={{ fontWeight: 600 }}>O sube tu propia portada desde el móvil</label>
    <input ref={input} id={`upload-cover-${albumId}`} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} aria-busy={busy} onChange={(e) => void send(e.target.files?.[0] ?? null)} />
    <p className="small muted">JPG, PNG o WebP · máximo 5 MB. Se convierte a JPG, sin datos de localización. Solo sube imágenes que puedas utilizar.</p>
    {feedback && <p role="status" className="small">{feedback}</p>}
  </div>;
}
