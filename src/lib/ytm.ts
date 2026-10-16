/** Validación de enlaces de YouTube Music. No consulta la red: solo clasifica la URL que pega el usuario. */
export type YtmKind = "album" | "playlist" | "song" | "video" | "other" | "invalid";

export interface YtmResult {
  kind: YtmKind;
  url: string | null;
  /** true si el enlace parece de álbum (OLAK5uy_... / MPREb_...) */
  confident: boolean;
  warning?: string;
}

export function classifyYtmUrl(input: string): YtmResult {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return { kind: "invalid", url: null, confident: false, warning: "No es una URL válida." };
  }
  if (u.protocol !== "https:") return { kind: "invalid", url: null, confident: false, warning: "Debe empezar con https://." };
  const host = u.hostname.toLowerCase();
  const isMusic = host === "music.youtube.com";
  const isYt = host === "www.youtube.com" || host === "youtube.com" || host === "m.youtube.com";
  if (!isMusic && !isYt) {
    return { kind: "invalid", url: null, confident: false, warning: "El enlace principal debe ser de music.youtube.com." };
  }
  const list = u.searchParams.get("list") ?? "";
  if (u.pathname.startsWith("/browse/MPRE")) {
    return { kind: "album", url: u.toString(), confident: true };
  }
  if (u.pathname === "/playlist" && list) {
    if (list.startsWith("OLAK5uy")) return { kind: "album", url: u.toString(), confident: true };
    return {
      kind: "playlist",
      url: u.toString(),
      confident: false,
      warning: "Parece una lista de reproducción, no un álbum. Confírmalo antes de guardar.",
    };
  }
  if (u.pathname === "/watch") {
    return {
      kind: u.searchParams.get("v") ? "song" : "other",
      url: u.toString(),
      confident: false,
      warning: "Es un enlace a una canción o video suelto, no a un álbum. Confírmalo antes de guardar.",
    };
  }
  return { kind: "other", url: u.toString(), confident: false, warning: "No se reconoce como enlace de álbum. Confírmalo manualmente." };
}

/** Enlaces alternativos permitidos (solo https). */
export function cleanAltLink(label: string, url: string): { label: string; url: string } | null {
  try {
    const u = new URL(url.trim());
    if (u.protocol !== "https:") return null;
    return { label: label.trim().slice(0, 30) || u.hostname, url: u.toString() };
  } catch {
    return null;
  }
}
