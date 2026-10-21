import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { ensureOpenCycle } from "@/lib/domain/cycles";
import { chooseAlbumAction } from "@/app/actions";
import { Cover, Flash } from "@/components/ui";
import AlbumSearch from "@/components/AlbumSearch";
import PendingButton from "@/components/PendingButton";
import ScreenTint from "@/components/ScreenTint";
import { personVars } from "@/lib/people";
import { ARTIST_COOLDOWN, pastAlbums } from "@/lib/domain/cycles";
import { nextSaturday22Lima } from "@/lib/time";
import { getAlbumByReleaseGroup, type MbAlbum } from "@/lib/music/musicbrainz";

export const metadata = { title: "Elegir álbum" };

export default async function Pick({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug } = await params;
  const q = await searchParams;
  const { user, ctx } = await requireGroup(slug);
  const db = await getDb();
  const cycle = await ensureOpenCycle(db, ctx.groupId);
  if (cycle.status !== "awaiting_album" || cycle.picker_id !== user.id) redirect(`/g/${slug}`);

  const past = await pastAlbums(db, ctx.groupId);
  const recentArtists = [...new Map(past.slice(-ARTIST_COOLDOWN).map((p) => [p.artistKey, p.artist])).values()];

  let picked: MbAlbum | null = null;
  let mbError: string | null = null;
  try {
    if (q.mbid) picked = await getAlbumByReleaseGroup(q.mbid);
  } catch {
    mbError = "No pude consultar MusicBrainz ahora. Puedes completar los datos a mano.";
  }

  const choose = chooseAlbumAction.bind(null, slug, cycle.id);
  const now = new Date();
  const defaultSat = nextSaturday22Lima(new Date(now.getTime() + 3 * 86_400_000));
  const limaSat = new Date(defaultSat.getTime() - 5 * 3600_000);
  const defDate = limaSat.toISOString().slice(0, 10);
  return (
    <div className="ground ground-page grain" style={personVars(user.avatarColor)}>
      <ScreenTint color={user.avatarColor} />
    <main className="main">
      <div className="stack" style={{ maxWidth: 760, paddingTop: "env(safe-area-inset-top)" }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <Link className="link-more" href={`/g/${slug}`}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ marginRight: 8 }}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>Volver
          </Link>
          <span className="pill">Ciclo {cycle.ordinal}, tu turno</span>
        </div>
        <h1 className="display-m">¿Qué les haces escuchar?</h1>
        <p style={{ fontWeight: 600 }}>No se repiten álbumes, y un artista no vuelve hasta {ARTIST_COOLDOWN} semanas después.</p>
        {recentArtists.length > 0 && (
          <div
            className="panel flat"
            style={{
              padding: "10px 14px",
              borderRadius: 12,
              background: "rgba(255, 255, 255, 0.03)",
              border: "1px solid rgba(255, 255, 255, 0.08)",
              fontSize: "0.85rem",
              marginTop: 2,
            }}
          >
            <span style={{ fontWeight: 700, color: "var(--muted)" }}>Artistas recientes en descanso: </span>
            <span style={{ color: "var(--fg)" }}>{recentArtists.join(", ")}</span>
          </div>
        )}
        <Flash e={q.e ?? mbError ?? undefined} />
        <AlbumSearch slug={slug} action={choose} />

        <div
          className="panel flat"
          style={{
            padding: "14px 18px",
            borderRadius: 14,
            background: "rgba(255, 255, 255, 0.04)",
            border: "1px solid rgba(255, 255, 255, 0.08)",
            display: "flex",
            alignItems: "flex-start",
            gap: 12,
            marginTop: 4,
          }}
        >
          <span style={{ fontSize: "1.4rem", lineHeight: 1 }} aria-hidden="true">💡</span>
          <div className="stack-s" style={{ gap: 4 }}>
            <strong style={{ fontSize: "0.92rem" }}>Consejo para tu elección</strong>
            <p className="small muted" style={{ margin: 0, lineHeight: 1.45 }}>
              No necesitas traer un clásico indiscutible: lo más divertido del Club es traer discos que te apasionen, joyas ocultas que el grupo no conozca o ese álbum especial que quieres que escuchen completo de principio a fin.
            </p>
          </div>
        </div>

        <details className="filters-box" open={Boolean(picked || q.manual)} style={{ marginTop: 12 }}>
          <summary>Escribirlo a mano</summary>
        <form action={choose} className="stack" aria-label="Datos del álbum a mano" style={{ marginTop: 8 }}>
          {picked && (
            <div className="pick-preview">
              <div style={{ width: 88, flex: "none" }}><Cover url={picked.coverUrl ?? null} title={picked.title} className="cover" /></div>
              <div style={{ minWidth: 0 }}>
                <p className="small">Cargado desde MusicBrainz</p>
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
          <div className="panel flat stack-s" style={{ marginTop: 14 }}>
            <p className="small" style={{ fontWeight: 700, margin: 0 }}>¿Cuándo vencerá este álbum?</p>
            <div className="row" style={{ alignItems: "end", gap: 10 }}>
              <div style={{ flex: "1 1 150px" }}>
                <label htmlFor="targetDate" className="small">Fecha de cierre</label>
                <input id="targetDate" name="targetDate" type="date" required defaultValue={defDate} />
              </div>
              <div style={{ flex: "1 1 120px" }}>
                <label htmlFor="targetTime" className="small">Hora (Lima)</label>
                <input id="targetTime" name="targetTime" type="time" required defaultValue="22:00" />
              </div>
            </div>
            <p className="small muted" style={{ margin: 0 }}>
              Sale automáticamente el sábado a las 10:00 p. m. (hora de Lima). Puedes elegir otra fecha ahora o cambiarla más adelante mientras el álbum esté en curso.
            </p>
          </div>
          <div className="actions-bar">
            <PendingButton className="btn big" pendingText="Proponiendo álbum...">Proponer este álbum</PendingButton>
          </div>
        </form>
        </details>
      </div>
    </main>
    </div>
  );
}
