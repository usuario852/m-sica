import "server-only";
import webpush from "web-push";
import type { Db } from "./db";

/**
 * Avisos al teléfono (Web Push). Las llaves VAPID se generan una sola vez y se guardan en la base (no son de
 * ningún proveedor ni dan acceso a nada fuera de estos avisos). Si existen VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY
 * en el servidor, se usan esas.
 */
async function vapid(db: Db): Promise<{ publicKey: string; privateKey: string }> {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) return { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  const r = await db.query<any>(`SELECT value FROM app_kv WHERE key='vapid'`);
  if (r[0]) return r[0].value;
  const k = webpush.generateVAPIDKeys();
  await db.query(`INSERT INTO app_kv (key, value) VALUES ('vapid', $1) ON CONFLICT (key) DO NOTHING`, [JSON.stringify(k)]);
  return (await db.query<any>(`SELECT value FROM app_kv WHERE key='vapid'`))[0].value;
}

export async function publicKey(db: Db) { return (await vapid(db)).publicKey; }

export async function saveSub(db: Db, userId: string, sub: any) {
  const endpoint = String(sub?.endpoint ?? "");
  const p256dh = String(sub?.keys?.p256dh ?? ""), auth = String(sub?.keys?.auth ?? "");
  if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000 || !p256dh || !auth || p256dh.length > 200 || auth.length > 100) throw new Error("bad sub");
  await db.query(`INSERT INTO push_subs (endpoint, user_id, p256dh, auth) VALUES ($1,$2,$3,$4) ON CONFLICT (endpoint) DO UPDATE SET user_id=$2, p256dh=$3, auth=$4`, [endpoint, userId, p256dh, auth]);
}

export async function removeSub(db: Db, userId: string, endpoint: string) {
  await db.query(`DELETE FROM push_subs WHERE endpoint=$1 AND user_id=$2`, [endpoint, userId]);
}

export async function sendTo(db: Db, userId: string, msg: { title: string; body: string; url: string; tag?: string }): Promise<number> {
  const subs = await db.query<any>(`SELECT endpoint, p256dh, auth FROM push_subs WHERE user_id=$1`, [userId]);
  if (!subs.length) return 0;
  const k = await vapid(db);
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "https://musica-club.vercel.app", k.publicKey, k.privateKey);
  let ok = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: 6 * 3600, urgency: "normal" });
      ok++;
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) await db.query(`DELETE FROM push_subs WHERE endpoint=$1`, [s.endpoint]);
    }
  }
  return ok;
}

const fmtWhen = (d: Date, now: Date) => {
  const lima = (x: Date) => new Date(x.getTime() - 5 * 3600_000);
  const day = (x: Date) => lima(x).toISOString().slice(0, 10);
  const h = lima(d).getUTCHours(), m = lima(d).getUTCMinutes();
  const hour = `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "a. m." : "p. m."}`;
  const tomorrow = day(new Date(now.getTime() + 86_400_000));
  const dname = day(d) === day(now) ? "hoy" : day(d) === tomorrow ? "mañana" : new Intl.DateTimeFormat("es-PE", { weekday: "long", timeZone: "America/Lima" }).format(d);
  return `${dname} a las ${hour}`;
};

/** A quien todavía no entregó su reseña, un aviso cuando faltan menos de ~36 horas para revelar. Una vez por ciclo. */
export async function remindMissing(db: Db, now = new Date()): Promise<{ sent: number; checked: number }> {
  const rows = await db.query<any>(
    `SELECT c.id AS cycle_id, c.target_at, g.slug, a.title, m.user_id
       FROM cycles c JOIN groups g ON g.id=c.group_id JOIN albums a ON a.id=c.album_id
       JOIN memberships m ON m.group_id=c.group_id AND m.status='active'
      WHERE c.status='listening' AND c.target_at > $1 AND c.target_at < $1::timestamptz + interval '36 hours'
        AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.cycle_id=c.id AND r.user_id=m.user_id AND r.submitted_at IS NOT NULL)
        AND NOT EXISTS (SELECT 1 FROM push_sent s WHERE s.cycle_id=c.id AND s.user_id=m.user_id AND s.kind='missing')
        AND EXISTS (SELECT 1 FROM push_subs p WHERE p.user_id=m.user_id)`,
    [now.toISOString()],
  );
  let sent = 0;
  for (const r of rows) {
    const n = await sendTo(db, r.user_id, { title: `Te falta tu reseña de ${r.title}`, body: `Se revela ${fmtWhen(new Date(r.target_at), now)}. Escríbela antes para que cuente.`, url: `/g/${r.slug}/review`, tag: `missing-${r.cycle_id}` });
    if (n > 0) { sent++; await db.query(`INSERT INTO push_sent (cycle_id, user_id, kind) VALUES ($1,$2,'missing') ON CONFLICT DO NOTHING`, [r.cycle_id, r.user_id]); }
  }
  return { sent, checked: rows.length };
}
