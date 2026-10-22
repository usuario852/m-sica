/** Diagnóstico reproducible de cobertura documental. No equivale a verificar la verdad de cada afirmación. */
export type SourceFamily = "artista_sello" | "catalogo" | "prensa" | "comunidad" | "otras";
export type CoverageSource = { url: string; origin: "web" | "aportada" };
export type CoverageFinding = { sourceUrl: string; kind: string };

export function sourceFamily(raw: string): SourceFamily {
  let host: string;
  try { host = new URL(raw).hostname.toLowerCase().replace(/^www\./, ""); }
  catch { return "otras"; }
  if (host === "bandcamp.com" || host.endsWith(".bandcamp.com") || host === "soundcloud.com" || host === "youtube.com" || host === "youtu.be") return "artista_sello";
  if (["musicbrainz.org", "discogs.com", "allmusic.com", "rateyourmusic.com", "open.spotify.com", "music.apple.com", "deezer.com"].some(d => host === d || host.endsWith(`.${d}`))) return "catalogo";
  if (["reddit.com", "last.fm", "albumoftheyear.org"].some(d => host === d || host.endsWith(`.${d}`))) return "comunidad";
  if (["pitchfork.com", "thequietus.com", "stereogum.com", "rollingstone.com", "nme.com", "metacritic.com", "theguardian.com", "residentadvisor.net", "popmatters.com"].some(d => host === d || host.endsWith(`.${d}`))) return "prensa";
  return "otras"; // Incluye medios pequeños y webs de sellos: no descartarlos por desconocidos.
}

export function researchCoverage(sources: CoverageSource[], findings: CoverageFinding[]) {
  const cited = new Set(findings.map(f => f.sourceUrl));
  const verified = sources.filter(s => s.origin === "web" && cited.has(s.url));
  const hosts = new Set(verified.map(s => { try { return new URL(s.url).hostname.toLowerCase(); } catch { return ""; } }).filter(Boolean));
  const families = [...new Set(verified.map(s => sourceFamily(s.url)))].sort();
  const categories = [...new Set(findings.filter(f => verified.some(s => s.url === f.sourceUrl)).map(f => f.kind))].sort();
  return {
    citedSources: verified.length,
    distinctDomains: hosts.size,
    sourceFamilies: families,
    coveredTopics: categories,
    needsMoreResearch: verified.length < 3 || hosts.size < 2 || categories.length < 2,
    // Una URL aportada por un usuario no demuestra que el contenido haya sido consultado.
    suggestedButUnverified: sources.filter(s => s.origin === "aportada").length,
  };
}

/** Plan de búsqueda: no presupone que un álbum poco conocido tenga cobertura en medios grandes. */
export function researchSearchPlan(title: string, artist: string, year?: string | null): string[] {
  const q = `"${artist.replace(/["\r\n]/g, " ").slice(0, 100)}" "${title.replace(/["\r\n]/g, " ").slice(0, 120)}"`;
  const y = /^\d{4}$/.test(year || "") ? ` ${year}` : "";
  return [
    `${q}${y} official label Bandcamp credits recording`,
    `${q} interview artist producer influences`,
    `${q} review zine independent blog local press`,
    `${q} tracklist release MusicBrainz Discogs`,
    `${q} reseña entrevista sello música`,
  ];
}
