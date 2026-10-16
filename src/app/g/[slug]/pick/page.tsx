import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { ensureOpenCycle } from "@/lib/domain/cycles";
import { chooseAlbumAction } from "@/app/actions";
import { Cover, Flash } from "@/components/ui";
import { getAlbumByReleaseGroup, searchReleaseGroups, type MbAlbum, type MbHit } from "@/lib/music/musicbrainz";

export const metadata = { title: "Elegir álbum" };

export default async function Pick({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug } = await params;
  const q = await searchParams;
  const { user, ctx } = await requireGroup(slug);
  const db = await getDb();
  const cycle = await ensureOpenCycle(db, ctx.groupId);
  if (cycle.status !== "awaiting_album" || cycle.picker_id !== user.id) redirect(`/g/${slug}`);

  let hits: MbHit[] = [];
  let picked: MbAlbum | null = null;
  let mbError: string | null = null;
  try {
    if (q.mbid) picked = await getAlbumByReleaseGroup(q.mbid);
    else if (q.q) hits = await searchReleaseGroups(q.q);
  } catch {
    mbError = "No pude consultar MusicBrainz ahora. Puedes completar los datos a mano.";
  }

  return (
    <main className="main">
      <div className="stack" style={{ maxWidth: 760 }}>
        <Link className="link-more" href={`/g/${slug}`}>← Volver al inicio</Link>
        <div>
          <p className="eyebrow">Tu turno</p>
          <h1>Elige el álbum de la semana</h1>
        </div>
        <Flash e={q.e ?? mbError ?? undefined} />

        <section className="stack" aria-labelledby="buscar">
          <h2 id="buscar" className="step"><span>1</span>Busca el álbum</h2>
          <form method="get" className="searchbar">
            <input type="search" name="q" defaultValue={q.q} placeholder="Artista o álbum" aria-label="Buscar álbum" />
            <button className="btn" type="submit">Buscar</button>
          </form>
          {hits.length > 0 && (
            <ul className="pick-list">
              {hits.map((h) => (
                <li key={h.mbid}>
                  <span className="pick-info"><strong>{h.title}</strong><span className="muted small">{h.artist}{h.firstRelease ? ` · ${h.firstRelease.slice(0, 4)}` : ""}</span></span>
                  <Link className="btn ghost small" href={`?mbid=${h.mbid}`}>Usar este</Link>
                </li>
              ))}
            </ul>
          )}
          {q.q && hits.length === 0 && !mbError && <p className="muted">Sin resultados. Completa los datos a mano abajo.</p>}
          <p className="hint">Los datos vienen de MusicBrainz. Revisa que la edición sea la normal (o remaster sin bonus); siempre puedes corregirlos.</p>
        </section>

        <form action={chooseAlbumAction.bind(null, slug, cycle.id)} className="stack" aria-labelledby="datos">
          <h2 id="datos" className="step"><span>2</span>Confirma y enlaza</h2>
          {picked && (
            <div className="pick-preview">
              <div style={{ width: 88, flex: "none" }}><Cover url={picked.coverUrl ?? null} title={picked.title} className="cover" /></div>
              <div style={{ minWidth: 0 }}>
                <p className="eyebrow">Cargado desde MusicBrainz</p>
                <p style={{ fontWeight: 800, fontSize: "1.2rem", lineHeight: 1.15 }}>{picked.title}</p>
                <p className="muted">{picked.artist}{picked.releaseDate ? ` · ${picked.releaseDate.slice(0, 4)}` : ""}</p>
                {picked.edition && <p className="muted small">Edición: {picked.edition}</p>}
              </div>
            </div>
          )}
          <input type="hidden" name="mbid" value={picked?.mbid ?? ""} />
          <div>
            <label htmlFor="title">Título (en su escritura original)</label>
            <input id="title" name="title" type="text" required maxLength={200} defaultValue={picked?.title} />
          </div>
          <div>
            <label htmlFor="artist">Artista</label>
            <input id="artist" name="artist" type="text" required maxLength={200} defaultValue={picked?.artist} />
          </div>
          <div>
            <label htmlFor="ytmUrl">Enlace del álbum en YouTube Music</label>
            <input id="ytmUrl" name="ytmUrl" type="url" placeholder="https://music.youtube.com/playlist?list=OLAK5uy_…" />
            <p className="hint">Debe ser un enlace de ÁLBUM (OLAK5uy… o /browse/MPRE…). Una canción suelta o una lista exige confirmación.</p>
          </div>
          <div className="listen-row">
            <input id="ytmConfirmed" name="ytmConfirmed" type="checkbox" style={{ width: 26, height: 26 }} />
            <label htmlFor="ytmConfirmed" style={{ margin: 0 }}>Confirmo que este enlace abre el álbum correcto</label>
          </div>

          <details className="filters-box" open={!picked}>
            <summary>Más datos del álbum (opcional)</summary>
            <div className="stack" style={{ marginTop: 8 }}>
              <div className="row" style={{ alignItems: "stretch" }}>
                <div style={{ flex: "1 1 140px" }}><label htmlFor="releaseDate">Fecha</label><input id="releaseDate" name="releaseDate" type="text" placeholder="1999-05-01" defaultValue={picked?.releaseDate ?? ""} /></div>
                <div style={{ flex: "1 1 100px" }}><label htmlFor="country">País</label><input id="country" name="country" type="text" defaultValue={picked?.country ?? ""} /></div>
                <div style={{ flex: "2 1 180px" }}><label htmlFor="label">Sello</label><input id="label" name="label" type="text" defaultValue={picked?.label ?? ""} /></div>
              </div>
              <div>
                <label htmlFor="genres">Géneros (separados por coma, en su forma original)</label>
                <input id="genres" name="genres" type="text" defaultValue={picked?.genres.join(", ") ?? ""} />
              </div>
              <div>
                <label htmlFor="edition">Edición elegida</label>
                <input id="edition" name="edition" type="text" placeholder="Álbum estándar / remaster sin bonus" defaultValue={picked?.edition ?? ""} />
              </div>
              <div>
                <label htmlFor="coverUrl">URL de la portada (https)</label>
                <input id="coverUrl" name="coverUrl" type="url" defaultValue={picked?.coverUrl ?? ""} />
                <p className="hint">Si queda vacía, se muestra un marcador sin portada. Los colores se derivan de la portada.</p>
              </div>
              <div>
                <label htmlFor="tracklist">Lista de canciones (una por línea)</label>
                <textarea id="tracklist" name="tracklist" style={{ minHeight: 120 }} defaultValue={picked?.tracklist.map((t) => t.title).join("\n") ?? ""} />
              </div>
              <div>
                <label htmlFor="context">Contexto o por qué lo recomiendas</label>
                <textarea id="context" name="context" style={{ minHeight: 90 }} />
              </div>
              {[1, 2].map((i) => (
                <div key={i} className="row" style={{ alignItems: "end" }}>
                  <div style={{ flex: "1 1 120px" }}><label htmlFor={`altLabel${i}`}>Enlace alternativo {i}</label><input id={`altLabel${i}`} name={`altLabel${i}`} type="text" placeholder="Spotify, Bandcamp…" /></div>
                  <div style={{ flex: "3 1 240px" }}><label htmlFor={`altUrl${i}`} className="sr">URL {i}</label><input id={`altUrl${i}`} name={`altUrl${i}`} type="url" placeholder="https://…" /></div>
                </div>
              ))}
            </div>
          </details>
          <div className="actions-bar">
            <button className="btn" type="submit">Confirmar álbum de la semana</button>
          </div>
        </form>
      </div>
    </main>
  );
}
