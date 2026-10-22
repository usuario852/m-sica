import { visibleCycleSql } from "@/lib/domain/visibility";
import { currentUser } from "@/lib/session";
import { readJsonLimited, RequestBodyTooLargeError } from "@/lib/http/readJsonLimited";
import { getDb } from "@/lib/db";
import { memberContext } from "@/lib/domain/groups";

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return Response.json({ error: "Origen no autorizado" }, { status: 403 });
  const user = await currentUser();
  if (!user) return Response.json({ error: "No autorizado" }, { status: 401 });
  let data: any;
  try { data = await readJsonLimited<any>(req, 8000); }
  catch (e) { return Response.json({ error: e instanceof RequestBodyTooLargeError ? "Solicitud demasiado grande." : "Formato incorrecto" }, { status: e instanceof RequestBodyTooLargeError ? 413 : 400 }); }
  const cycleId = String(data?.cycleId ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(cycleId)) return Response.json({ error: "Ciclo incorrecto" }, { status: 400 });
  const db = await getDb();
  const ctx = await memberContext(db, user.id, String(data?.slug ?? ""));
  if (!ctx) return Response.json({ error: "Sin acceso" }, { status: 403 });
  const [cycle] = await db.query(`SELECT 1 FROM cycles c JOIN reveal_events e ON e.cycle_id=c.id WHERE c.id=$1 AND c.group_id=$2 AND ${visibleCycleSql("c", "$3")}`, [cycleId, ctx.groupId, user.id]);
  if (!cycle) return Response.json({ error: "Revelación no disponible" }, { status: 404 });
  await db.query(`INSERT INTO reveal_views (cycle_id,user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [cycleId, user.id]);
  return Response.json({ ok: true });
}
