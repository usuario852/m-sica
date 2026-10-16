import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { memberContext } from "@/lib/domain/groups";
import { exportGroup } from "@/lib/domain/archive";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await currentUser();
  if (!user) return new NextResponse("No autenticado", { status: 401 });
  const db = await getDb();
  const ctx = await memberContext(db, user.id, slug);
  if (!ctx || ctx.role !== "owner") return new NextResponse("Solo el propietario puede descargar el respaldo", { status: 403 });
  const data = await exportGroup(db, ctx.groupId);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="musica-${slug}-${new Date().toISOString().slice(0, 10)}.json"`, "Cache-Control": "no-store" },
  });
}
