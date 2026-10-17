import { currentUser } from "@/lib/session";

/**
 * Muestra de 30 s: Deezer firma sus enlaces con vencimiento, así que se pide uno fresco en cada toque
 * y se redirige al audio. El navegador reproduce directo desde Deezer (no pasa por este servidor).
 */
export async function GET(req: Request) {
  if (!(await currentUser())) return new Response("No autorizado", { status: 401 });
  const id = new URL(req.url).searchParams.get("track") ?? "";
  if (!/^\d{1,15}$/.test(id)) return new Response("Tema no válido", { status: 400 });
  try {
    const r = await fetch(`https://api.deezer.com/track/${id}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(6000), cache: "no-store" });
    const j = await r.json();
    const url = typeof j?.preview === "string" && j.preview.startsWith("https://") ? j.preview : null;
    if (!url) return new Response("Este tema no tiene muestra", { status: 404 });
    return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "private, max-age=600" } });
  } catch {
    return new Response("No pude pedir la muestra", { status: 502 });
  }
}
