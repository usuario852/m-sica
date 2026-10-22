import { getDb } from "@/lib/db";
import { processOneAiJob } from "@/lib/ai/workRunner";
export const dynamic = "force-dynamic";
export const maxDuration = 120;
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`)
    return Response.json({ error: "No autorizado" },{status:401});
  const result = await processOneAiJob(await getDb());
  return Response.json(result,{headers:{"Cache-Control":"no-store"}});
}
