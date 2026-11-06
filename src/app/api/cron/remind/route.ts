import { getDb } from "@/lib/db";
import { remindMissing } from "@/lib/push";
import { skipAllExpiredPicks } from "@/lib/domain/cycles";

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
  const db = await getDb();
  // Turnos estrictos: primero se pasan los turnos vencidos, después se envían los recordatorios.
  const turnsSkipped = await skipAllExpiredPicks(db);
  const r = await remindMissing(db);
  return Response.json({ ...r, turnsSkipped });
}
