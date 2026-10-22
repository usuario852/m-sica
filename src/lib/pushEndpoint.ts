/** Browser push endpoints must belong to known Web Push services; arbitrary HTTPS URLs can become SSRF targets. */
const ALLOWED_EXACT = new Set([
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "push.services.mozilla.com",
  "web.push.apple.com",
  "wns.windows.com",
]);
const APPLE_SUFFIX = ".push.apple.com";
const WINDOWS_SUFFIX = ".notify.windows.com";

export function isValidPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length < 20 || value.length > 1000) return false;
  let url: URL;
  try { url = new URL(value); } catch { return false; }
  if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) return false;
  if (url.hash) return false; // un fragmento no forma parte del endpoint del servicio
  const host = url.hostname.toLowerCase();
  if (host === "fcm.googleapis.com") return !url.search && /^\/fcm\/send\/[A-Za-z0-9_:\-]{10,}$/.test(url.pathname);
  if (host === "updates.push.services.mozilla.com" || host === "push.services.mozilla.com") {
    return !url.search && /^\/wpush\/v2\/[A-Za-z0-9_\-]{10,}$/.test(url.pathname);
  }
  if (host === "web.push.apple.com" || (host.endsWith(APPLE_SUFFIX) && host.length > APPLE_SUFFIX.length)) {
    return !url.search && url.pathname.length >= 10;
  }
  if (host === "wns.windows.com" || (host.endsWith(WINDOWS_SUFFIX) && host.length > WINDOWS_SUFFIX.length)) {
    return url.pathname.length >= 1 && (url.search.length > 0 || url.pathname.length > 8);
  }
  return false;
}
