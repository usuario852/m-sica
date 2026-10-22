import { isCrossOrigin } from "@/lib/http/origin";
import { visibleCycleSql } from "@/lib/domain/visibility";
import { currentUser } from "@/lib/session";
import { readJsonLimited, RequestBodyTooLargeError } from "@/lib/http/readJsonLimited";
import { getDb } from "@/lib/db";
import { memberContext } from "@/lib/domain/groups";

export async function POST(req: Request) {
    if (isCrossOrigin(req)) return Response.json({ error: "Origen no autorizado" }, { status: 403 });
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
  // scene: escena alcanzada (para reanudar); completed: llegó al final. Nunca retrocede ni "descompleta".
  const scene = Number.isSafeInteger(data?.scene) && data.scene >= 0 && data.scene < 500 ? data.scene : 0;
  const completed = data?.completed === true;
  await db.query(`INSERT INTO reveal_views (cycle_id,user_id,last_scene,completed_at) VALUES ($1,$2,$3,CASE WHEN $4::boolean THEN now() END)
    ON CONFLICT (cycle_id,user_id) DO UPDATE SET last_scene=GREATEST(reveal_views.last_scene, EXCLUDED.last_scene),
      completed_at=COALESCE(reveal_views.completed_at, EXCLUDED.completed_at)`, [cycleId, user.id, scene, completed]);
  return Response.json({ ok: true });
}
