import "server-only";
import webpush from "web-push";
import type { Db } from "./db";
import { isValidPushEndpoint } from "./pushEndpoint";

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

export async function saveSub(db: Db, userId: string, sub: any, sessionId: string | null = null) {
  const endpoint = String(sub?.endpoint ?? "");
  const p256dh = String(sub?.keys?.p256dh ?? ""), auth = String(sub?.keys?.auth ?? "");
  if (!isValidPushEndpoint(endpoint) || !p256dh || p256dh.length > 200 || !auth || auth.length > 100) throw new Error("bad sub");
  await db.query(`INSERT INTO push_subs (endpoint, user_id, p256dh, auth, session_id) VALUES ($1,$2,$3,$4,$5)
    ON CONFLICT (endpoint) DO UPDATE SET user_id=$2, p256dh=$3, auth=$4, session_id=$5`, [endpoint, userId, p256dh, auth, sessionId]);
}

/**
 * Reconciliación al abrir la app: si este dispositivo sigue suscrito a nombre de OTRA cuenta (alguien entró sin
 * cerrar la sesión anterior), se desvincula para que no reciba avisos privados ajenos. Devuelve si es de este usuario.
 */
export async function reconcileSub(db: Db, userId: string, endpoint: string): Promise<boolean> {
  const [row] = await db.query<{ user_id: string }>(`SELECT user_id FROM push_subs WHERE endpoint=$1`, [endpoint]);
  if (!row) return false;
  if (row.user_id !== userId) { await db.query(`DELETE FROM push_subs WHERE endpoint=$1 AND user_id=$2`, [endpoint, row.user_id]); return false; }
  return true;
}

export async function removeSub(db: Db, userId: string, endpoint: string) {
  await db.query(`DELETE FROM push_subs WHERE endpoint=$1 AND user_id=$2`, [endpoint, userId]);
}

export async function sendTo(db: Db, userId: string, msg: { title: string; body: string; url: string; tag?: string }): Promise<number> {
  const subs = await db.query<any>(`SELECT endpoint, p256dh, auth FROM push_subs WHERE user_id=$1`, [userId]);
  if (!subs.length) return 0;
  const k = await vapid(db);
  const rawSub = process.env.VAPID_SUBJECT;
  const subject = rawSub ? (rawSub.includes("@") && !rawSub.startsWith("mailto:") ? `mailto:${rawSub}` : rawSub) : "https://musica-club.vercel.app";
  webpush.setVapidDetails(subject, k.publicKey, k.privateKey);
  let ok = 0;
  for (const s of subs) {
    // Defence in depth: old rows created before endpoint validation must not
    // become a server-side request target when a notification is sent.
    if (!isValidPushEndpoint(String(s.endpoint ?? ""))) {
      await db.query(`DELETE FROM push_subs WHERE endpoint=$1 AND user_id=$2`, [s.endpoint, userId]);
      continue;
    }
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: 6 * 3600, urgency: "normal" });
      ok++;
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) await db.query(`DELETE FROM push_subs WHERE endpoint=$1 AND user_id=$2`, [s.endpoint, userId]);
    }
  }
  return ok;
}

const fmtWhen = (d: Date, now: Date) => {
  if (isNaN(d.getTime())) return "";
  const lima = (x: Date) => new Date(x.getTime() - 5 * 3600_000);
  const day = (x: Date) => lima(x).toISOString().slice(0, 10);
  const h = lima(d).getUTCHours(), m = lima(d).getUTCMinutes();
  const hour = `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "a. m." : "p. m."}`;
  const tomorrow = day(new Date(now.getTime() + 86_400_000));
  const dname = day(d) === day(now) ? "hoy" : day(d) === tomorrow ? "mañana" : new Intl.DateTimeFormat("es-PE", { weekday: "long", timeZone: "America/Lima" }).format(d);
  return `${dname} a las ${hour}`;
};

/**
 * A quien todavía no entregó su reseña: UN aviso ~24 h antes del cierre (preferencia del propietario).
 * El aviso de recta final (~4 h) solo se envía si REMINDER_FINAL_HOURS está configurado.
 * Idempotente bajo concurrencia: el envío se RECLAMA con INSERT ... ON CONFLICT antes de mandar;
 * si no se pudo entregar a ningún dispositivo, se libera la reclamación para reintentar después.
 */
/** Recordatorios con la voz del Rajao: irónicos pero sin presionar. Se elige uno estable por persona y ciclo. */
const QUIPS_24 = [
  "El disco no se va a reseñar solo. Bueno, yo podría, pero luego no te quejes de la nota.",
  "Todos esperando tu opinión. Bueno, esperando tu nota; la opinión la saltan.",
  "Un disco, unos audífonos y diez minutos. Hasta yo, que soy un vinilo rajado, lo logro.",
  "Si no reseñas, voy a asumir que le pusiste un 5 por cobardía.",
  "Te guardé el sitio en la rajada. No me hagas quedar mal.",
];
const QUIPS_FINAL = [
  "Último llamado. Después no digas que la rajada te agarró con el disco en la funda.",
  "Quedan horas. Escribe aunque sea «me gustó la portada», que también cuenta.",
  "Se viene la rajada y tú sin nota. Yo ya tengo la cara de decepcionado lista.",
];
const pick = (arr: string[], seed: string) => { let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) | 0; return arr[Math.abs(h) % arr.length]; };

export async function remindMissing(db: Db, now = new Date(), opts: { groupId?: string; send?: typeof sendTo } = {}): Promise<{ sent: number; checked: number }> {
  const send = opts.send ?? sendTo;
  const finalHours = Number(process.env.REMINDER_FINAL_HOURS ?? "");
  const rows = await db.query<any>(
    `SELECT c.id AS cycle_id, c.target_at, g.slug, a.title, m.user_id,
            EXTRACT(EPOCH FROM (c.target_at - $1::timestamptz)) / 3600.0 AS hours_left
       FROM cycles c JOIN groups g ON g.id=c.group_id JOIN albums a ON a.id=c.album_id
       JOIN memberships m ON m.group_id=c.group_id AND m.status='active'
      WHERE c.status='listening' AND c.target_at > $1::timestamptz AND c.target_at < $1::timestamptz + interval '28 hours'
        AND ($2::uuid IS NULL OR c.group_id=$2::uuid)
        AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.cycle_id=c.id AND r.user_id=m.user_id AND r.submitted_at IS NOT NULL)
        AND EXISTS (SELECT 1 FROM push_subs p WHERE p.user_id=m.user_id)`,
    [now.toISOString(), opts.groupId ?? null],
  );
  let sent = 0;
  for (const r of rows) {
    const hours = Number(r.hours_left);
    let kind: string | null = null;
    let body = "";
    if (Number.isFinite(finalHours) && finalHours > 0 && hours <= finalHours) {
      kind = "missing_4h";
      body = `${pick(QUIPS_FINAL, r.user_id + r.cycle_id)} La rajada está prevista para ${fmtWhen(new Date(r.target_at), now)}.`;
    } else if (hours <= 24.5) {
      kind = "missing_24h";
      body = `${pick(QUIPS_24, r.user_id + r.cycle_id)} La rajada está prevista para ${fmtWhen(new Date(r.target_at), now)}.`;
    }
    if (!kind) continue;
    // Compatibilidad con el registro antiguo 'missing' (equivale al de 24 h).
    if (kind === "missing_24h") {
      const legacy = await db.query(`SELECT 1 FROM push_sent WHERE cycle_id=$1 AND user_id=$2 AND kind='missing'`, [r.cycle_id, r.user_id]);
      if (legacy.length) continue;
    }
    const claimed = await db.query(
      `INSERT INTO push_sent (cycle_id, user_id, kind) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING 1`,
      [r.cycle_id, r.user_id, kind],
    );
    if (!claimed.length) continue; // otra invocación ya lo envió o lo está enviando
    let n = 0;
    try {
      n = await send(db, r.user_id, { title: `El Rajao: te falta tu reseña de ${r.title}`, body, url: `/g/${r.slug}/review`, tag: `${kind}-${r.cycle_id}` });
    } catch { n = 0; }
    if (n > 0) sent++;
    else await db.query(`DELETE FROM push_sent WHERE cycle_id=$1 AND user_id=$2 AND kind=$3`, [r.cycle_id, r.user_id, kind]);
  }
  return { sent, checked: rows.length };
}
