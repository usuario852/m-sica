import { currentUser } from "@/lib/session";
import { getDb } from "@/lib/db";
import { memberContext } from "@/lib/domain/groups";
import { coverCandidates } from "@/lib/music/covers";

export const maxDuration = 60;
export async function GET(req: Request) {
  const u = new URL(req.url);
  const user = await currentUser();
  if (!user) return Response.json({ error: "No autorizado" }, { status: 401 });
  const slug = u.searchParams.get("g") ?? "";
  const id = u.searchParams.get("album") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "Disco incorrecto" }, { status: 400 });
  const db = await getDb();
  const ctx = await memberContext(db, user.id, slug);
  if (!ctx) return Response.json({ error: "Sin acceso" }, { status: 403 });
  const [album] = await db.query<{ title: string; artist: string }>(`SELECT title,artist FROM albums WHERE id=$1 AND group_id=$2`, [id, ctx.groupId]);
  if (!album) return Response.json({ error: "Disco no encontrado" }, { status: 404 });
  try {
    const candidates = await coverCandidates(album.title, album.artist);
    return Response.json({ candidates }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "No pude buscar portadas ahora. Inténtalo de nuevo." }, { status: 502, headers: { "Cache-Control": "private, no-store" } });
  }
}
