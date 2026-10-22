import { getDb } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { memberContext } from "@/lib/domain/groups";
import { buildDraft } from "@/lib/domain/importer";
import { DomainError } from "@/lib/domain/errors";
import { crossLinks } from "@/lib/music/odesli";
import { InvalidJsonBodyError, readJsonLimited, RequestBodyTooLargeError } from "@/lib/http/readJsonLimited";

export const runtime = "nodejs";
export const maxDuration = 300;
const MAX_IMPORT_REQUEST_BYTES = 9_500_000;

/** Recibe SOLO el texto del chat (el zip se abre en el navegador; fotos y audios no se suben). */
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return Response.json({ error: "Origen no autorizado" }, { status: 403 });
  const user = await currentUser();
  if (!user) return Response.json({ error: "No autorizado" }, { status: 401 });
  let body: any;
  try {
    body = await readJsonLimited<any>(req, MAX_IMPORT_REQUEST_BYTES);
  } catch (e) {
    if (e instanceof RequestBodyTooLargeError) return Response.json({ error: "El archivo de chat supera el tamaño permitido (9,5 MB). Exporta un periodo más corto e inténtalo de nuevo." }, { status: 413 });
    if (e instanceof InvalidJsonBodyError) return Response.json({ error: "Solicitud no válida" }, { status: 400 });
    return Response.json({ error: "No pude leer la solicitud." }, { status: 400 });
  }
  if (typeof body?.text !== "string") return Response.json({ error: "Falta el texto del chat." }, { status: 400 });
  if (body.text.length > 3_000_000) return Response.json({ error: "El chat es demasiado grande para importarlo de una vez." }, { status: 413 });
  if (typeof body?.slug !== "string" || body.slug.length > 100 || !/^[a-z0-9-]+$/i.test(body.slug)) return Response.json({ error: "Grupo no válido." }, { status: 400 });
  const db = await getDb();
  const ctx = await memberContext(db, user.id, String(body?.slug ?? ""));
  if (!ctx || ctx.role !== "owner") return Response.json({ error: "Solo el líder puede importar." }, { status: 403 });
  try {
    const d = await buildDraft(db, user.id, ctx.groupId, String(body?.text ?? ""), crossLinks, { preselected: true });
    return Response.json({ ok: true, cycles: d.cycles.length });
  } catch (e) {
    const msg = e instanceof DomainError ? e.message : "No pude leer el chat ahora. Prueba de nuevo en un rato.";
    return Response.json({ error: msg }, { status: 400 });
  }
}
