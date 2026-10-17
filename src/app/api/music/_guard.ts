import "server-only";
import { getDb } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { memberContext } from "@/lib/domain/groups";
import { ensureOpenCycle, pastAlbums } from "@/lib/domain/cycles";

/** Solo miembros del grupo pueden buscar; devuelve también el historial para marcar repetidos. */
export async function guard(req: Request) {
  const user = await currentUser();
  if (!user) return null;
  const slug = new URL(req.url).searchParams.get("g") ?? "";
  const db = await getDb();
  const ctx = await memberContext(db, user.id, slug);
  if (!ctx) return null;
  const cycle = await ensureOpenCycle(db, ctx.groupId);
  return { user, ctx, past: await pastAlbums(db, ctx.groupId), ordinal: cycle.ordinal };
}

export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
