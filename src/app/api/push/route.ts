import { isCrossOrigin } from "@/lib/http/origin";
import { getDb } from "@/lib/db";
import { readJsonLimited, RequestBodyTooLargeError } from "@/lib/http/readJsonLimited";
import { currentSessionId, currentUser } from "@/lib/session";
import { publicKey, reconcileSub, removeSub, saveSub } from "@/lib/push";

/** GET: la llave pública para suscribirse. POST: guarda la suscripción del teléfono. DELETE: la borra. */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "No autorizado" }, { status: 401 });
  const db = await getDb();
  const endpoint = new URL(req.url).searchParams.get("endpoint");
  // Con endpoint: reconcilia (si el dispositivo estaba a nombre de otra cuenta, se desvincula).
  const mine = endpoint ? ((await reconcileSub(db, user.id, endpoint.slice(0, 1000))) ? [1] : [])
    : await db.query<any>(`SELECT 1 FROM push_subs WHERE user_id=$1 LIMIT 1`, [user.id]);
  return Response.json({ key: await publicKey(db), subscribed: mine.length > 0 });
}

export async function POST(req: Request) {
    if (isCrossOrigin(req)) return Response.json({ error: "Origen no autorizado" }, { status: 403 });
  const user = await currentUser();
  if (!user) return Response.json({ error: "No autorizado" }, { status: 401 });
  try { await saveSub(await getDb(), user.id, await readJsonLimited<any>(req, 16000), await currentSessionId()); }
  catch (e) { return Response.json({ error: e instanceof RequestBodyTooLargeError ? "Solicitud demasiado grande." : "Suscripción no válida" }, { status: e instanceof RequestBodyTooLargeError ? 413 : 400 }); }
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
    if (isCrossOrigin(req)) return Response.json({ error: "Origen no autorizado" }, { status: 403 });
  const user = await currentUser();
  if (!user) return Response.json({ error: "No autorizado" }, { status: 401 });
  let body: any;
  try { body = await readJsonLimited<any>(req, 16000); }
  catch (e) { return Response.json({ error: e instanceof RequestBodyTooLargeError ? "Solicitud demasiado grande." : "Formato incorrecto" }, { status: e instanceof RequestBodyTooLargeError ? 413 : 400 }); }
  await removeSub(await getDb(), user.id, String(body?.endpoint ?? "").slice(0, 1000));
  return Response.json({ ok: true });
}
