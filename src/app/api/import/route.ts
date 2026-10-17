import { getDb } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { memberContext } from "@/lib/domain/groups";
import { buildDraft } from "@/lib/domain/importer";
import { DomainError } from "@/lib/domain/errors";

export const maxDuration = 300;

/** Recibe SOLO el texto del chat (el zip se abre en el navegador; fotos y audios no se suben). */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "No autorizado" }, { status: 401 });
  let body: any;
  try { body = await req.json(); } catch { return Response.json({ error: "Solicitud no válida" }, { status: 400 }); }
  const db = await getDb();
  const ctx = await memberContext(db, user.id, String(body?.slug ?? ""));
  if (!ctx || ctx.role !== "owner") return Response.json({ error: "Solo el líder puede importar." }, { status: 403 });
  try {
    const d = await buildDraft(db, user.id, ctx.groupId, String(body?.text ?? ""));
    return Response.json({ ok: true, cycles: d.cycles.length });
  } catch (e) {
    const msg = e instanceof DomainError ? e.message : "No pude leer el chat ahora. Prueba de nuevo en un rato.";
    return Response.json({ error: msg }, { status: 400 });
  }
}
