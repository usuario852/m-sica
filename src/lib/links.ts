/** Todo enlace externo para ESCUCHAR algo lleva a YouTube Music (abre la app si está instalada). */
export function ytmSearch(title: string, artist?: string | null): string {
  return `https://music.youtube.com/search?q=${encodeURIComponent([artist, title].filter(Boolean).join(" "))}`;
}
