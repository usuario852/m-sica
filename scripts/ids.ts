import { getDb } from "../src/lib/db";
import fs from "node:fs";
async function main() {
  const db = await getDb();
  const r = await db.query<any>(`SELECT id FROM cycles WHERE status <> 'revealed' ORDER BY ordinal DESC LIMIT 1`);
  const cycleId = r[0]?.id ?? null;
  fs.mkdirSync("shots", { recursive: true });
  fs.writeFileSync("shots/ids.json", JSON.stringify({ openCycle: cycleId }));
  console.log("openCycle", cycleId);
}
main().then(() => process.exit(0));
