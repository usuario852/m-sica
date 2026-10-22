import { getDb } from "@/lib/db";
import { readJsonLimited, RequestBodyTooLargeError } from "@/lib/http/readJsonLimited";
import { currentUser } from "@/lib/session";
import { memberContext } from "@/lib/domain/groups";
import { saveDraft } from "@/lib/domain/reviews";
import { DomainError } from "@/lib/domain/errors";

/** Autoguardado privado, solo de borradores no entregados. No reabre reseñas reveladas. */
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return Response.json({ error: "Origen no autorizado" }, { status: 403 });
  const user = await currentUser();
  if (!user) return Response.json({ error: "No autorizado" }, { status: 401 });
  let data: any;
  try { data = await readJsonLimited<any>(req, 32000); }
  catch (e) { return Response.json({ error: e instanceof RequestBodyTooLargeError ? "Solicitud demasiado grande." : "Formato incorrecto" }, { status: e instanceof RequestBodyTooLargeError ? 413 : 400 }); }
  const cycleId = String(data?.cycleId ?? "");
  const slug = String(data?.slug ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(cycleId)) return Response.json({ error: "Ciclo incorrecto" }, { status: 400 });
  const db = await getDb();
  const ctx = await memberContext(db, user.id, slug);
  if (!ctx || !(await db.query(`SELECT 1 FROM cycles WHERE id=$1 AND group_id=$2`, [cycleId, ctx.groupId]))[0]) return Response.json({ error: "No tienes acceso" }, { status: 403 });
  try {
    const r = await saveDraft(db, user.id, cycleId, {
      body: String(data.body ?? "").slice(0, 8000),
      rating: data.rating === "" ? null : data.rating,
      quote: String(data.quote ?? "").slice(0, 280),
      top: data.top,
    }, true);
    return Response.json({ ok: true, submitted: r.submitted });
  } catch (e) {
    return Response.json({ error: e instanceof DomainError ? e.message : "No se guardó el borrador" }, { status: 400 });
  }
}
