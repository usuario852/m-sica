"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { unzipSync, strFromU8 } from "fflate";

/**
 * Subir el chat: el zip se abre AQUÍ, en tu celular o computadora. Solo se envía el texto del chat;
 * las fotos, audios y stickers del zip no salen de tu dispositivo.
 */
export default function ImportUpload({ slug }: { slug: string }) {
  const [state, setState] = useState<"idle" | "reading" | "sending" | "error">("idle");
  const [msg, setMsg] = useState("");
  const router = useRouter();
  async function onFile(f: File | null) {
    if (!f) return;
    setState("reading"); setMsg("");
    try {
      let text = "";
      if (/\.zip$/i.test(f.name)) {
        const files = unzipSync(new Uint8Array(await f.arrayBuffer()), { filter: (x) => /\.txt$/i.test(x.name) });
        const name = Object.keys(files).find((k) => /_chat\.txt$|chat.*\.txt$/i.test(k)) ?? Object.keys(files)[0];
        if (!name) throw new Error("El zip no trae el texto del chat.");
        text = strFromU8(files[name]);
      } else {
        text = await f.text();
      }
      setState("sending");
      const r = await fetch("/api/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, text }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "No pude leer el chat.");
      router.refresh();
      setState("idle");
    } catch (e: any) {
      setState("error"); setMsg(e?.message || "Algo falló.");
    }
  }
  return (
    <div className="stack-s">
      <label className="btn big" style={{ cursor: "pointer" }} aria-busy={state === "reading" || state === "sending"}>
        {state === "reading" ? "Abriendo el zip…" : state === "sending" ? "Oído está leyendo las reseñas…" : "Elegir el zip del chat"}
        <input type="file" accept=".zip,.txt,application/zip,text/plain" className="sr" onChange={(e) => onFile(e.target.files?.[0] ?? null)} disabled={state === "reading" || state === "sending"} />
      </label>
      {state === "sending" && <p className="small">Puede tardar hasta un minuto.</p>}
      {msg && <p className="flash e" role="alert">{msg}</p>}
    </div>
  );
}
