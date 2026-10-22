import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { memberContext } from "@/lib/domain/groups";
import { exportGroup, exportGroupCsv } from "@/lib/domain/archive";

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await currentUser();
  if (!user) return new NextResponse("No autenticado", { status: 401 });
  const db = await getDb();
  const ctx = await memberContext(db, user.id, slug);
  if (!ctx || ctx.role !== "owner") return new NextResponse("Solo el propietario puede descargar el respaldo", { status: 403 });

  const url = new URL(req.url);
  const format = url.searchParams.get("format");
  const dateStr = new Date().toISOString().slice(0, 10);

  if (format === "csv") {
    const csv = await exportGroupCsv(db, ctx.groupId);
    return new NextResponse("\uFEFF" + csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="musica-${slug}-${dateStr}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const data = await exportGroup(db, ctx.groupId);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="musica-${slug}-${dateStr}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
