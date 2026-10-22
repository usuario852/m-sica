import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { currentUser } from "@/lib/session";
import { getDb } from "@/lib/db";
import { memberContext, audit } from "@/lib/domain/groups";
import { paletteFromBuffer } from "@/lib/palette";
import { readRequestBytesLimited, RequestBodyTooLargeError } from "@/lib/http/readJsonLimited";

export const runtime = "nodejs";
export const maxDuration = 60;
const MAX_FILE_BYTES = 5_000_000;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

/** Solo arte del álbum, nunca exportaciones de WhatsApp. Almacenamiento Supabase Storage. */
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return Response.json({ error: "Origen no autorizado" }, { status: 403 });
  const user = await currentUser();
  if (!user) return Response.json({ error: "Inicia sesión para subir una portada." }, { status: 401 });
  const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = process.env.SUPABASE_COVER_BUCKET || "album-covers";
  if (!supabaseUrl || !serviceKey || !/^https:\/\/[^/]+\.supabase\.co$/.test(supabaseUrl) || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(bucket)) {
    return Response.json({ error: "Configura SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY y el bucket album-covers en el servidor." }, { status: 503 });
  }
  const maxRequestBytes = MAX_FILE_BYTES + 70_000; // margen para boundary y campos de formulario
  let data: FormData;
  try {
    const bytes = await readRequestBytesLimited(req, maxRequestBytes);
    const headers = new Headers(req.headers);
    headers.delete("content-length");
    headers.delete("transfer-encoding");
    headers.delete("content-encoding");
    const boundedRequest = new Request(req.url, { method: "POST", headers, body: new Blob([bytes as Uint8Array<ArrayBuffer>]) });
    data = await boundedRequest.formData();
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) return Response.json({ error: "La imagen supera los 5 MB." }, { status: 413 });
    return Response.json({ error: "No pude leer la imagen." }, { status: 400 });
  }
  const slug = String(data.get("slug") ?? "");
  const albumId = String(data.get("albumId") ?? "");
  const file = data.get("image");
  if (!/^[0-9a-f-]{36}$/i.test(albumId) || !(file instanceof File) || !ALLOWED.has(file.type) || file.size > MAX_FILE_BYTES || file.size < 100) {
    return Response.json({ error: "Selecciona una imagen JPG, PNG o WebP de hasta 5 MB." }, { status: 400 });
  }
  const db = await getDb();
  const ctx = await memberContext(db, user.id, slug);
  if (!ctx) return Response.json({ error: "No perteneces a este grupo." }, { status: 403 });
  const album = (await db.query<{ id: string }>(`SELECT id FROM albums WHERE group_id=$1 AND id=$2`, [ctx.groupId, albumId]))[0];
  if (!album) return Response.json({ error: "No se encontró el álbum." }, { status: 404 });
  const canEdit = ctx.role === "owner" || !!(await db.query(`SELECT 1 FROM cycles WHERE album_id=$1 AND group_id=$2 AND picker_id=$3 LIMIT 1`, [albumId, ctx.groupId, user.id]))[0];
  if (!canEdit) return Response.json({ error: "Solo el propietario o quien recomendó el disco pueden editar la portada." }, { status: 403 });
  let uploadedObjectPath: string | null = null;
  try {
    // Se elimina el EXIF/GPS y se limitan tamaño y píxeles antes de almacenar.
    const bytes = Buffer.from(await file.arrayBuffer());
    const img = sharp(bytes, { limitInputPixels: 25_000_000, failOn: "error" });
    const info = await img.metadata();
    if (!info.width || !info.height || !["jpeg", "png", "webp"].includes(info.format || "")) throw new Error("Formato inválido");
    const converted = await img.rotate().resize(1300, 1300, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 87, mozjpeg: true }).toBuffer();
    const palette = await paletteFromBuffer(converted);
    const path = `${randomUUID()}.jpg`;
    const upload = await fetch(`${supabaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${path}`, {
      method: "POST", headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "image/jpeg", "x-upsert": "false", "cache-control": "public, max-age=31536000, immutable" },
      body: new Uint8Array(converted), signal: AbortSignal.timeout(20_000),
    });
    if (!upload.ok) {
      return Response.json({ error: upload.status === 404 ? "Crea el bucket público album-covers en Supabase Storage." : "Supabase no pudo guardar la imagen. Comprueba el bucket y los permisos." }, { status: 502 });
    }
    uploadedObjectPath = path;
    const coverUrl = `${supabaseUrl}/storage/v1/object/public/${encodeURIComponent(bucket)}/${path}`;
    // Un cambio de portada NO debe alterar el snapshot de los Wrapped ya revelados.
    await db.tx(async (t) => {
      await t.query(`UPDATE albums SET cover_url=$3, palette=$4 WHERE id=$1 AND group_id=$2`, [albumId, ctx.groupId, coverUrl, JSON.stringify(palette)]);
      await audit(t, ctx.groupId, user.id, "cover_uploaded", { albumId, source: "supabase-storage", filename: path });
    });
    return Response.json({ ok: true, coverUrl });
  } catch {
    // Si Storage aceptó el objeto, pero la transacción PostgreSQL falló, intentar compensar la subida.
    if (uploadedObjectPath) {
      await fetch(`${supabaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${uploadedObjectPath}`, {
        method: "DELETE",
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
        signal: AbortSignal.timeout(5_000),
      }).catch(() => undefined);
    }
    return Response.json({ error: "La imagen no se pudo procesar o guardar. Revisa el formato y prueba con otro archivo." }, { status: 400 });
  }
}
