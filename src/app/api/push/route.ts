import { getDb } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { publicKey, removeSub, saveSub } from "@/lib/push";

/** GET: la llave pública para suscribirse. POST: guarda la suscripción del teléfono. DELETE: la borra. */
export async function GET() {
  const user = await currentUser();
  if (!user) return Response.json({ error: "No autorizado" }, { status: 401 });
  const db = await getDb();
  const mine = await db.query<any>(`SELECT count(*)::int AS n FROM push_subs WHERE user_id=$1`, [user.id]);
  return Response.json({ key: await publicKey(db), subscribed: mine[0].n > 0 });
}

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "No autorizado" }, { status: 401 });
  try { await saveSub(await getDb(), user.id, await req.json()); } catch { return Response.json({ error: "Suscripción no válida" }, { status: 400 }); }
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "No autorizado" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  await removeSub(await getDb(), user.id, String(body?.endpoint ?? ""));
  return Response.json({ ok: true });
}
