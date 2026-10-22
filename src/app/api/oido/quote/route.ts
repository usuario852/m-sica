import { getDb } from "@/lib/db";
import { readJsonLimited, RequestBodyTooLargeError } from "@/lib/http/readJsonLimited";
import { currentUser } from "@/lib/session";
import { memberContext } from "@/lib/domain/groups";
import { DomainError } from "@/lib/domain/errors";
import { generateQuote } from "@/lib/ai/oido";

export const maxDuration = 60;

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return Response.json({ error: "Origen no autorizado" }, { status: 403 });
  const user = await currentUser();
  if (!user) return Response.json({ error: "No autorizado" }, { status: 401 });
  let body: any;
  try { body = await readJsonLimited<any>(req, 24000); }
  catch (e) { return Response.json({ error: e instanceof RequestBodyTooLargeError ? "Solicitud demasiado grande." : "Formato incorrecto" }, { status: e instanceof RequestBodyTooLargeError ? 413 : 400 }); }
  if (typeof body?.text !== "string" || body.text.length > 8_000) return Response.json({ error: "El texto supera el límite permitido." }, { status: 400 });
  const db = await getDb();
  const ctx = await memberContext(db, user.id, String(body?.slug ?? ""));
  if (!ctx) return Response.json({ error: "No autorizado" }, { status: 403 });
  try {
    return Response.json({ quote: await generateQuote(db, user.id, ctx.groupId, String(body?.text ?? "")) });
  } catch (e) {
    return Response.json({ error: e instanceof DomainError ? e.message : "Oído no pudo generar la frase ahora." }, { status: 400 });
  }
}
