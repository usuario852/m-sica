import { getDb } from "@/lib/db";
import { remindMissing } from "@/lib/push";

export const dynamic = "force-dynamic";

/** Lo llama un cron horario (disponibilidad segun el plan de despliegue). Si CRON_SECRET existe, solo acepta esa llamada. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      return Response.json({ error: "No autorizado" }, { status: 401 });
    }
  } else if (req.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "No autorizado" }, { status: 401 });
  }
  const r = await remindMissing(await getDb());
  return Response.json(r);
}
