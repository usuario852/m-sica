import { guard, json } from "../_guard";
import { searchAlbums } from "@/lib/music/deezer";
import { repeatReason } from "@/lib/domain/cycles";

export async function GET(req: Request) {
  const g = await guard(req);
  if (!g) return json({ error: "No autorizado" }, 401);
  const q = new URL(req.url).searchParams.get("q") ?? "";
  try {
    const hits = await searchAlbums(q);
    return json({ hits: hits.map((h) => ({ ...h, repeat: repeatReason(g.past, g.ordinal, h.title, h.artist) })) });
  } catch {
    return json({ error: "No pude buscar ahora. Prueba de nuevo o escríbelo a mano." }, 502);
  }
}
