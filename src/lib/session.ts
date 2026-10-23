import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "./db";
import { createSession, destroySession, userFromToken, type SessionUser } from "./domain/auth";
import { memberContext, myGroups, type GroupCtx } from "./domain/groups";

const COOKIE = "sid";

export async function setSessionCookie(token: string, expires: Date) {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
}

/** Id (hash) de la sesión actual, para ligar recursos del dispositivo a ella. */
export async function currentSessionId(): Promise<string | null> {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  const { sha256 } = await import("./domain/auth");
  return sha256(t);
}

export async function clearSession() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await destroySession(await getDb(), t);
  jar.delete(COOKIE);
}

export async function currentUser(): Promise<SessionUser | null> {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  return userFromToken(await getDb(), t);
}

export async function requireUser(): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) redirect("/login");
  return u;
}

/** Usuario + contexto de grupo, siempre verificado en el servidor. Si no es miembro activo, redirige. */
export async function requireGroup(slug: string): Promise<{ user: SessionUser; ctx: GroupCtx }> {
  const user = await requireUser();
  const ctx = await memberContext(await getDb(), user.id, slug);
  if (!ctx) redirect("/onboarding");
  return { user, ctx };
}

export async function clientIp(): Promise<string | undefined> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || undefined;
}

export async function homeFor(user: SessionUser): Promise<string> {
  const gs = await myGroups(await getDb(), user.id);
  // Volver al grupo donde estabas (si tienes varios), no siempre al primero.
  const last = (await cookies()).get("lastg")?.value;
  const active = gs.find((g) => g.status === "active" && g.slug === last) ?? gs.find((g) => g.status === "active");
  return active ? `/g/${active.slug}` : "/onboarding";
}

export { createSession };
