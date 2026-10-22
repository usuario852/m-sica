import { guard, json } from "../_guard";
import { getAlbum } from "@/lib/music/deezer";
import { crossLinks } from "@/lib/music/odesli";
import { repeatReason } from "@/lib/domain/cycles";

/** Ficha completa para la vista previa: datos de Deezer + enlaces a otras apps vía Odesli. Acepta id de Deezer o un enlace pegado. */
export async function GET(req: Request) {
  const g = await guard(req);
  if (!g) return json({ error: "No autorizado" }, 401);
  const sp = new URL(req.url).searchParams;
  let id = sp.get("id");
  const pasted = sp.get("url");
  // Bound query parameters before invoking third-party providers or building cache keys.
  if (pasted && pasted.length > 2_048) return json({ error: "El enlace es demasiado largo." }, 400);
  if (id && !/^\d{1,15}$/.test(id)) return json({ error: "El identificador del álbum no es válido." }, 400);
  try {
    let links = null;
    if (!id && pasted) {
      links = await crossLinks(pasted);
      if (!links?.deezerId) return json({ error: "No reconocí ese enlace. Prueba buscándolo por nombre." }, 404);
      id = links.deezerId;
    }
    if (!id) return json({ error: "Falta el álbum." }, 400);
    const album = await getAlbum(id);
    if (!links) links = await crossLinks(album.link);
    return json({ album, links, repeat: repeatReason(g.past, g.ordinal, album.title, album.artist) });
  } catch {
    return json({ error: "No pude cargar ese álbum ahora." }, 502);
  }
}
