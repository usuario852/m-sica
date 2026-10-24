/**
 * Logo pequeño del sitio al que lleva un enlace (Spotify, YouTube Music, Wikipedia, Pitchfork…).
 * Los logos viven en /public/brands; si el sitio no tiene logo, se muestra su inicial.
 */
const BRANDS: [RegExp, string, string][] = [
  [/(^|\.)open\.spotify\.com$|(^|\.)spotify\.com$/, "spotify.png", "Spotify"],
  [/(^|\.)music\.youtube\.com$/, "youtubemusic.png", "YouTube Music"],
  [/(^|\.)youtube\.com$|(^|\.)youtu\.be$/, "youtube.svg", "YouTube"],
  [/(^|\.)music\.apple\.com$/, "applemusic.png", "Apple Music"],
  [/(^|\.)wikipedia\.org$/, "wikipedia.png", "Wikipedia"],
  [/(^|\.)pitchfork\.com$/, "pitchfork.png", "Pitchfork"],
  [/(^|\.)metacritic\.com$/, "metacritic.png", "Metacritic"],
  [/(^|\.)discogs\.com$/, "discogs.svg", "Discogs"],
  [/(^|\.)genius\.com$/, "genius.svg", "Genius"],
  [/(^|\.)last\.fm$/, "lastdotfm.svg", "Last.fm"],
  [/(^|\.)deezer\.com$/, "deezer.svg", "Deezer"],
  [/(^|\.)bandcamp\.com$/, "bandcamp.svg", "Bandcamp"],
  [/(^|\.)soundcloud\.com$/, "soundcloud.svg", "SoundCloud"],
  [/(^|\.)vimeo\.com$/, "vimeo.svg", "Vimeo"],
  [/(^|\.)instagram\.com$/, "instagram.svg", "Instagram"],
  [/(^|\.)tidal\.com$/, "tidal.svg", "Tidal"],
  [/(^|\.)music\.amazon\.[a-z.]+$/, "amazon-music.svg", "Amazon Music"],
  [/(^|\.)podcasts\.apple\.com$/, "applepodcasts.svg", "Apple Podcasts"],
  [/(^|\.)iheart\.com$/, "iheartradio.svg", "iHeartRadio"],
  [/(^|\.)tunein\.com$/, "tunein.svg", "TuneIn"],
  [/(^|\.)audible\.[a-z.]+$/, "audible.svg", "Audible"],
  [/(^|\.)imdb\.com$/, "imdb.svg", "IMDb"],
  [/(^|\.)dailymotion\.com$/, "dailymotion.svg", "Dailymotion"],
  [/(^|\.)twitch\.tv$/, "twitch.svg", "Twitch"],
  [/(^|\.)bsky\.app$/, "bluesky.svg", "Bluesky"],
  [/(^|\.)discord\.(com|gg)$/, "discord.svg", "Discord"],
  [/(^|\.)(facebook|fb)\.com$/, "facebook.svg", "Facebook"],
  [/(^|\.)mastodon\.[a-z.]+$/, "mastodon.svg", "Mastodon"],
  [/(^|\.)reddit\.com$/, "reddit.svg", "Reddit"],
  [/(^|\.)threads\.(net|com)$/, "threads.svg", "Threads"],
  [/(^|\.)tiktok\.com$/, "tiktok.svg", "TikTok"],
  [/(^|\.)tumblr\.com$/, "tumblr.svg", "Tumblr"],
  [/(^|\.)(x|twitter)\.com$/, "x.svg", "X"],
  [/(^|\.)whatsapp\.com$/, "whatsapp.svg", "WhatsApp"],
  [/(^|\.)pinterest\.[a-z.]+$/, "pinterest.svg", "Pinterest"],
  [/(^|\.)snapchat\.com$/, "snapchat.svg", "Snapchat"],
  [/(^|\.)(t\.me|telegram\.org)$/, "telegram.svg", "Telegram"],
  [/(^|\.)musicbrainz\.org$/, "musicbrainz.svg", "MusicBrainz"],
  [/(^|\.)rollingstone\.[a-z.]+$/, "rollingstone.svg", "Rolling Stone"],
  [/(^|\.)billboard\.[a-z.]+$/, "billboard.svg", "Billboard"],
  [/(^|\.)theguardian\.com$/, "theguardian.svg", "The Guardian"],
  [/(^|\.)elpais\.com$/, "elpais.svg", "El País"],
  [/(^|\.)mixcloud\.com$/, "mixcloud.svg", "Mixcloud"],
  [/(^|\.)beatport\.com$/, "beatport.svg", "Beatport"],
  [/(^|\.)songkick\.com$/, "songkick.svg", "Songkick"],
  [/(^|\.)bandsintown\.com$/, "bandsintown.svg", "Bandsintown"],
  [/(^|\.)shazam\.com$/, "shazam.svg", "Shazam"],
  [/(^|\.)napster\.com$/, "napster.svg", "Napster"],
  [/(^|\.)qobuz\.com$/, "qobuz.svg", "Qobuz"],
  [/(^|\.)audiomack\.com$/, "audiomack.svg", "Audiomack"],
  [/(^|\.)wikidata\.org$/, "wikidata.svg", "Wikidata"],
  [/(^|\.)medium\.com$/, "medium.svg", "Medium"],
  [/(^|\.)substack\.com$/, "substack.svg", "Substack"],
  [/(^|\.)npr\.org$/, "npr.svg", "NPR"],
  [/(^|\.)bbc\.(co\.uk|com)$/, "bbc.svg", "BBC"],
  [/(^|\.)pandora\.com$/, "pandora.svg", "Pandora"],
  [/(^|\.)siriusxm\.com$/, "siriusxm.svg", "SiriusXM"],
];
/** Logos negros: en modo oscuro van sobre una plaquita clara para que se vean. */
const MONO = new Set(["bbc.svg", "billboard.svg", "dailymotion.svg", "discogs.svg", "medium.svg", "qobuz.svg", "theguardian.svg", "threads.svg", "tidal.svg", "x.svg", "tumblr.svg", "rollingstone.svg", "elpais.svg", "genius.svg"]);
const BY_KEY: Record<string, string> = { spotify: "spotify.png", ytm: "youtubemusic.png", apple: "applemusic.png", youtube: "youtube.svg", wikipedia: "wikipedia.png", pitchfork: "pitchfork.png", metacritic: "metacritic.png", discogs: "discogs.svg", genius: "genius.svg", lastfm: "lastdotfm.svg", deezer: "deezer.svg", bandcamp: "bandcamp.svg" };

export function brandOf(url: string): { file: string | null; name: string } {
  try {
    const h = new URL(url).hostname.replace(/^www\.|^m\./, "");
    for (const [re, file, name] of BRANDS) if (re.test(h)) return { file, name };
    return { file: null, name: h };
  } catch { return { file: null, name: "" }; }
}

export default function Brand({ url, k, size = 18, label }: { url?: string; k?: string; size?: number; label?: string }) {
  const b = k ? { file: BY_KEY[k] ?? null, name: label ?? k } : brandOf(url ?? "");
  const style = { width: size, height: size, flex: "none" as const };
  if (!b.file) return <i className="brand-ini" style={{ ...style, fontSize: Math.round(size * 0.55) }} aria-hidden="true">{(label ?? b.name).replace(/^the\s+/i, "").charAt(0).toUpperCase()}</i>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={`brand${MONO.has(b.file) ? " mono" : ""}`} src={`/brands/${b.file}`} alt="" width={size} height={size} style={style} loading="lazy" />;
}
