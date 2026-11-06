import { isCrossOrigin } from "@/lib/http/origin";
import { getDb } from "@/lib/db";
import { readJsonLimited } from "@/lib/http/readJsonLimited";
import { currentUser } from "@/lib/session";
import { memberContext } from "@/lib/domain/groups";
import { DomainError } from "@/lib/domain/errors";
import { aiConfig, aiEnabled, usageSummary } from "@/lib/ai/budget";
import { ask, chatHistory, getRecs, recommend, type RecScope } from "@/lib/ai/oido";
import { suggestions } from "@/lib/ai/rajao";

/** La hoja del Rajao: conversación (memoria por persona) y recomendaciones del club y personales. */
export const maxDuration = 60;

async function ctxFor(req: Request, slug: string) {
  const user = await currentUser();
  if (!user) return null;
  const db = await getDb();
  const ctx = await memberContext(db, user.id, slug);
  return ctx ? { db, user, ctx } : null;
}

async function state(db: any, userId: string, groupId: string) {
  const [chat, club, mio, sug] = await Promise.all([chatHistory(db, userId, groupId), getRecs(db, userId, groupId, "club"), getRecs(db, userId, groupId, "mio"), suggestions(db, groupId)]);
  const u = aiEnabled() ? await usageSummary(db, aiConfig(), new Date(), groupId).catch(() => null) : null;
  return { on: aiEnabled(), chat, recs: { club: club?.recs ?? null, mio: mio?.recs ?? null }, suggestions: sug, out: u ? u.remaining <= 0 : false };
}

export async function GET(req: Request) {
  const slug = new URL(req.url).searchParams.get("slug") ?? "";
  const c = await ctxFor(req, slug);
  if (!c) return Response.json({ error: "No autorizado" }, { status: 401 });
  return Response.json(await state(c.db, c.user.id, c.ctx.groupId), { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(req: Request) {
  if (isCrossOrigin(req)) return Response.json({ error: "Origen no autorizado" }, { status: 403 });
  let data: any;
  try { data = await readJsonLimited<any>(req, 4000); } catch { return Response.json({ error: "Formato incorrecto" }, { status: 400 }); }
  const c = await ctxFor(req, String(data?.slug ?? ""));
  if (!c) return Response.json({ error: "No autorizado" }, { status: 401 });
  try {
    if (data.action === "ask") await ask(c.db, c.user.id, c.ctx.groupId, String(data.q ?? ""));
    else if (data.action === "recs") await recommend(c.db, c.user.id, c.ctx.groupId, (data.scope === "club" ? "club" : "mio") as RecScope);
    else if (data.action === "forget") await c.db.query(`DELETE FROM ai_chat WHERE group_id=$1 AND user_id=$2`, [c.ctx.groupId, c.user.id]);
    else return Response.json({ error: "Acción desconocida" }, { status: 400 });
  } catch (e) {
    return Response.json({ error: e instanceof DomainError ? e.message : "El Rajao no pudo responder ahora. Prueba en un rato." }, { status: 400 });
  }
  return Response.json(await state(c.db, c.user.id, c.ctx.groupId));
}
