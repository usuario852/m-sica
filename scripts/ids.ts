import { getDb } from "../src/lib/db";
import fs from "node:fs";
async function main() {
  const db = await getDb();
  const r = await db.query<any>(`SELECT c.id, u.username AS picker FROM cycles c JOIN users u ON u.id=c.picker_id WHERE c.status <> 'revealed' ORDER BY c.ordinal DESC LIMIT 1`);
  const cycleId = r[0]?.id ?? null;
  fs.mkdirSync("shots", { recursive: true });
  fs.writeFileSync("shots/ids.json", JSON.stringify({ openCycle: cycleId, openPicker: r[0]?.picker ?? null }));
  console.log("openCycle", cycleId);
}
main().then(() => process.exit(0));
