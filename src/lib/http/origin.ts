/**
 * Protección CSRF para rutas API con cookie de sesión: rechaza peticiones cuyo `Origin` es de OTRO sitio.
 * Compara con el host que el navegador usó (Host / X-Forwarded-Host del proxy de Vercel) y con NEXT_PUBLIC_APP_URL.
 * Antes se comparaba con `new URL(req.url).origin`, que tras un proxy o con `next start` puede ser "localhost"
 * y rechazaba TODAS las peticiones legítimas (reproducido en el E2E: 403 en /api/reveal/seen).
 * Un sitio atacante no puede fijar Host ni X-Forwarded-Host desde el navegador sin un preflight CORS que falla.
 */
export function isCrossOrigin(req: Request, env: Record<string, string | undefined> = process.env): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false; // navegación del mismo sitio o cliente no navegador; la cookie es SameSite=Lax
  let o: URL;
  try { o = new URL(origin); } catch { return true; }
  if (o.protocol !== "https:" && o.protocol !== "http:") return true;
  const allowed = new Set<string>();
  const first = (v: string | null) => (v ?? "").split(",")[0].trim().toLowerCase();
  if (first(req.headers.get("x-forwarded-host"))) allowed.add(first(req.headers.get("x-forwarded-host")));
  if (first(req.headers.get("host"))) allowed.add(first(req.headers.get("host")));
  try { allowed.add(new URL(req.url).host.toLowerCase()); } catch { /* url relativa */ }
  if (env.NEXT_PUBLIC_APP_URL) { try { allowed.add(new URL(env.NEXT_PUBLIC_APP_URL).host.toLowerCase()); } catch { /* mal configurada */ } }
  return !allowed.has(o.host.toLowerCase());
}
