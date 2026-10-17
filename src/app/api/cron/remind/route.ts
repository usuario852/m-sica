import { getDb } from "@/lib/db";
import { remindMissing } from "@/lib/push";

export const dynamic = "force-dynamic";

/** Lo llama Vercel Cron una vez al día. Si CRON_SECRET existe, solo acepta esa llamada. */
export async function GET(req: Request) {
  if (process.env.CRON_SECRET && req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) return Response.json({ error: "No autorizado" }, { status: 401 });
  const r = await remindMissing(await getDb());
  return Response.json(r);
}
