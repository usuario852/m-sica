import { getDb } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { memberContext } from "@/lib/domain/groups";
import { DomainError } from "@/lib/domain/errors";
import { generateQuote } from "@/lib/ai/oido";

export const maxDuration = 60;

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "No autorizado" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const db = await getDb();
  const ctx = await memberContext(db, user.id, String(body?.slug ?? ""));
  if (!ctx) return Response.json({ error: "No autorizado" }, { status: 403 });
  try {
    return Response.json({ quote: await generateQuote(db, user.id, ctx.groupId, String(body?.text ?? "")) });
  } catch (e) {
    return Response.json({ error: e instanceof DomainError ? e.message : "Oído no pudo generar la frase ahora." }, { status: 400 });
  }
}
