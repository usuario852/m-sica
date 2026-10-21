import Link from "next/link";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { ensureOpenCycle } from "@/lib/domain/cycles";
import { progressFor, getMyReview } from "@/lib/domain/reviews";
import { readiness } from "@/lib/domain/reveal";
import { listMembers } from "@/lib/domain/groups";
import { Cover, Flash } from "@/components/ui";
import Countdown from "@/components/Countdown";
import TopBar from "@/components/TopBar";
import Disc, { type Slice, BRAND_SLICES } from "@/components/Disc";
import CoverMorph from "@/components/CoverMorph";
import { findAlbum, getAlbum } from "@/lib/music/deezer";
import HomeVinylPlayer from "@/components/HomeVinylPlayer";
import StreamingDock from "@/components/StreamingDock";
import PendingButton from "@/components/PendingButton";
import { screenVars, screenColor } from "@/lib/albumTheme";
import ScreenTint from "@/components/ScreenTint";
import { personVars, inkOn } from "@/lib/people";
import { fmtLima } from "@/lib/time";
import { countryName } from "@/lib/countries";
import { getStory, STORY_VERSION, aiInBackground, albumStory } from "@/lib/ai/oido";
import AutoRefresh from "@/components/AutoRefresh";
import { aiEnabled } from "@/lib/ai/budget";
import { normKey } from "@/lib/domain/cycles";
import { after } from "next/server";
import { exceptionAction, revealAction, revokeExceptionAction, dismissNotificationsAction, setTargetAction, predictAction } from "@/app/actions";

export const metadata = { title: "Inicio" };
export const maxDuration = 90;

const limaParts = (d: Date | string) => new Date(new Date(d).getTime() - 5 * 3600_000).toISOString();
const limaDate = (d: Date | string) => limaParts(d).slice(0, 10);
const limaTime = (d: Date | string) => limaParts(d).slice(11, 16);

const Arrow = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>;

function albumLength(tracklist: any): string | null {
  if (!Array.isArray(tracklist) || tracklist.length === 0) return null;
  const ms = tracklist.reduce((a: number, t: any) => a + (Number(t?.length ?? t?.ms ?? 0) || 0), 0);
  const n = tracklist.length;
  return ms > 0 ? `${n} temas, ${Math.round(ms / 60000)} min` : `${n} temas`;
}

export default async function Home({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug } = await params;
  const q = await searchParams;
  const { user, ctx } = await requireGroup(slug);
  const db = await getDb();
  const cycle = await ensureOpenCycle(db, ctx.groupId);
  const album = cycle.album_id ? (await db.query<any>(`SELECT * FROM albums WHERE id=$1`, [cycle.album_id]))[0] : null;
  const picker = (await db.query<any>(`SELECT display_name, avatar_color FROM users WHERE id=$1`, [cycle.picker_id]))[0] ?? { display_name: "Alguien", avatar_color: "#3A5BFF" };
  const isOwner = ctx.role === "owner";
  const isPicker = cycle.picker_id === user.id;
  const listening = cycle.status === "listening";
  const progress = listening ? await progressFor(db, user.id, cycle.id) : null;
  const mine = listening ? await getMyReview(db, user.id, cycle.id) : null;
  const ready = listening && isOwner ? await readiness(db, cycle.id) : null;
  const exceptions = listening && isOwner ? await db.query<any>(`SELECT e.user_id, u.display_name, e.reason FROM cycle_exceptions e JOIN users u ON u.id=e.user_id WHERE e.cycle_id=$1`, [cycle.id]) : [];
  const last = (await db.query<any>(`SELECT c.id, a.title, a.artist FROM cycles c JOIN albums a ON a.id=c.album_id WHERE c.group_id=$1 AND c.status='revealed' ORDER BY c.revealed_at DESC LIMIT 1`, [ctx.groupId]))[0];
  // Avisos: el líder ve todos; los demás solo lo esencial (hay álbum, se reveló, cambió la hora, te aceptaron).
  const notes = await db.query<any>(
    `SELECT id, body, created_at FROM notifications WHERE user_id=$1 AND group_id=$2 AND read_at IS NULL AND ($3::boolean OR kind IN ('album_chosen','revealed','deadline_changed','join_approved')) ORDER BY created_at DESC LIMIT 5`,
    [user.id, ctx.groupId, ctx.role === "owner"],
  );
  const members = await listMembers(db, ctx.groupId);
  const story = album ? await getStory(db, album.id) : null;
  const ai = aiEnabled();
  // La ficha se arma sola en segundo plano en cuanto hay disco (o se actualiza si es de una versión anterior).
  if (album && ai && !album.is_fixture && (!story || story.v !== STORY_VERSION)) after(() => aiInBackground(db, ctx.groupId, `story:${album.id}`, () => albumStory(db, user.id, album.id, { force: !!story })));
  const pastTarget = new Date(cycle.target_at).getTime() < Date.now();

  let previewUrl: string | null = null;
  let previewTrackTitle: string | null = null;
  if (album && !album.is_fixture) {
    try {
      const dz = album.deezer_id ? await getAlbum(album.deezer_id) : await findAlbum(album.title, album.artist);
      const topTrack = dz?.tracks?.find((t: any) => t.preview);
      if (topTrack) {
        previewUrl = topTrack.preview;
        previewTrackTitle = topTrack.title;
      }
    } catch {
      // Deezer preview is an optional delight enhancement
    }
  }

  // Progreso como disco: todo el grupo ve quién entregó (nunca la nota ni el texto).
  const missingIds = new Set((progress?.missing ?? []).map((m) => m.userId));
  const who = progress ? members.map((m) => ({ name: m.user_id === user.id ? "Tú" : m.display_name, done: !missingIds.has(m.user_id), color: m.avatar_color })) : [];
  const slices: Slice[] = who.map((w) => ({ color: w.color, filled: w.done }));
  const missingNames = who.filter((w) => !w.done).map((w) => w.name);
  const doneNames = who.filter((w) => w.done).map((w) => w.name);
  const join = (a: string[]) => (a.length <= 1 ? a.join("") : `${a.slice(0, -1).join(", ")} y ${a[a.length - 1]}`);
  const tl: any[] = Array.isArray(album?.tracklist) ? album.tracklist : [];
  const trackCount = tl.length;
  const totalMs = tl.reduce((acc: number, t: any) => acc + (Number(t?.lengthMs ?? t?.length ?? t?.ms ?? 0) || 0), 0);
  const year = album?.release_date?.slice(0, 4) ?? null;
  const selfTitled = album ? normKey(album.title) === normKey(album.artist) : false;
  const facts = album ? ([
    year && { k: "Año", v: year },
    countryName(album.country) && { k: "País", v: countryName(album.country) as string },
    (album.genres ?? [])[0] && { k: "Género", v: String(album.genres[0]) },
    totalMs > 60000 ? { k: "Dura", v: `${Math.round(totalMs / 60000)} min` } : trackCount ? { k: "Temas", v: String(trackCount) } : null,
  ].filter(Boolean) as { k: string; v: string }[]) : [];

  // Pronósticos / Quiniela de la semana
  let myBet: number | null = null;
  let betsCount = 0;
  if (listening) {
    try {
      const { getPredictions } = await import("@/lib/domain/predictions");
      const bets = await getPredictions(db, cycle.id);
      betsCount = bets.length;
      const b = bets.find((x) => x.userId === user.id);
      if (b) myBet = b.guess;
    } catch {
      // app_kv prediction query safe fallback
    }
  }

  return (
    <div className="ground ground-page grain" style={screenVars(album?.palette, picker.avatar_color)}>
      <ScreenTint color={screenColor(album?.palette, picker.avatar_color)} />
      <main className="main stack" style={{ gap: 0 }}>
        <TopBar slug={slug} group={ctx.name} me={{ name: user.displayName, color: user.avatarColor }} />
        <p className="week-line"><i style={{ background: picker.avatar_color }} aria-hidden="true" />{isPicker ? "Tu semana" : `La semana de ${picker.display_name}`}</p>
        <div style={{ marginTop: 8 }}><Flash e={q.e} m={q.m} /></div>

        <section aria-labelledby="hero-title">
          <HomeVinylPlayer
            slug={slug}
            albumId={album?.id ?? null}
            albumTitle={album?.title ?? null}
            albumArtist={album?.artist ?? null}
            coverUrl={album?.cover_url ?? null}
            pickerAvatarColor={picker.avatar_color}
            pickerName={picker.display_name}
            isPicker={isPicker}
            slices={progress ? slices : members.map((m) => ({ color: m.avatar_color, filled: true }))}
            submittedCount={progress?.submitted ?? 0}
            totalCount={progress?.total ?? members.length}
            previewUrl={previewUrl}
            previewTrackTitle={previewTrackTitle}
          />

          {album ? (
            <>
              <h1 id="hero-title" className="display rise d1" style={{ marginTop: 16 }}>{album.title}</h1>
              <p className="artist rise d2" style={{ marginTop: 8 }}>{selfTitled ? <>Disco homónimo{year ? `, ${year}` : ""}</> : album.artist}</p>
              {facts.length > 0 && (
                <dl className="ficha-mini rise d3" aria-label="Ficha del álbum">
                  {facts.map((f) => <div key={f.k}><dt>{f.k}</dt><dd>{f.v}</dd></div>)}
                </dl>
              )}
              {album.context && (
                <div
                  className="card rise d3"
                  style={{
                    margin: "14px 0",
                    padding: "12px 16px",
                    borderRadius: 14,
                    background: "color-mix(in srgb, var(--p, #3A5BFF) 14%, transparent)",
                    border: "1px solid color-mix(in srgb, var(--p, #3A5BFF) 30%, transparent)",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 12,
                  }}
                >
                  <span style={{ fontSize: "1.3rem", lineHeight: 1 }} aria-hidden="true">💬</span>
                  <div style={{ minWidth: 0 }}>
                    <p style={{ margin: 0, fontSize: "0.8rem", fontWeight: 700, color: "var(--p, #3A5BFF)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                      Nota de {picker.display_name}
                    </p>
                    <p style={{ margin: "4px 0 0 0", fontSize: "0.95rem", fontStyle: "italic", lineHeight: 1.45 }}>
                      “{album.context}”
                    </p>
                  </div>
                </div>
              )}
              <div className="home-desc rise d3">
                {story && (story.resumen || story.entradilla) ? (
                  <>
                    <p>{story.resumen || story.entradilla}</p>
                    <span className="by"><Disc slices={BRAND_SLICES} size={14} stroke={2} holeR={0} />Escrito por Oído con {story.fuentes.map((f) => (f.title.includes("Discogs") ? "Discogs" : f.title.includes("Wikidata") ? "Wikidata" : "Wikipedia")).filter((x, i, arr) => arr.indexOf(x) === i).join(", ").replace(/, ([^,]*)$/, " y $1")}</span>
                  </>
                ) : (
                  <p className="small">{ai ? <><span className="dots3" aria-hidden="true"><i /><i /><i /></span>Oído está escribiendo la descripción del disco. Aparece aquí sola en un minuto.<AutoRefresh /></> : "Aquí va la descripción del disco cuando Oído esté conectado."}</p>
                )}
              </div>
              <nav className="home-links rise d4" aria-label="Del disco">
                <Link href={`/g/${slug}/album/${album.id}`}><span>Lista de canciones</span><span className="hl-r">{trackCount ? `${trackCount} temas` : ""}<Arrow /></span></Link>
                <Link href={`/g/${slug}/album/${album.id}?tab=historia`}><span>La ficha completa</span><span className="hl-r"><Arrow /></span></Link>
              </nav>
            </>
          ) : (
            <>
              <h1 id="hero-title" className="display rise d1" style={{ marginTop: 18 }}>{isPicker ? "Te toca elegir" : `Elige ${picker.display_name}`}</h1>
              <p className="artist rise d2" style={{ marginTop: 10, fontSize: "1.15rem", fontWeight: 600 }}>
                {isPicker ? "¿Qué les vas a hacer escuchar esta semana?" : "En cuanto lo proponga, aparece aquí y empieza la semana."}
              </p>
              {isPicker ? (
                <div className="rise d3" style={{ marginTop: 16 }}>
                  <Link
                    href={`/g/${slug}/pick`}
                    className="btn big"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 10,
                      background: "linear-gradient(135deg, var(--p, #3A5BFF) 0%, #6366f1 100%)",
                      boxShadow: "0 8px 24px -4px rgba(58, 91, 255, 0.4)",
                      padding: "14px 28px",
                      fontSize: "1.1rem",
                      fontWeight: 700,
                      borderRadius: 14,
                    }}
                  >
                    <span aria-hidden="true" style={{ fontSize: "1.25rem" }}>💿</span>
                    <span>Elegir álbum de esta semana</span>
                  </Link>
                </div>
              ) : (
                <div
                  className="card rise d3"
                  style={{
                    marginTop: 18,
                    padding: "14px 18px",
                    borderRadius: 16,
                    background: "rgba(255, 255, 255, 0.04)",
                    border: "1px solid rgba(255, 255, 255, 0.1)",
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                  }}
                >
                  <span style={{ fontSize: "1.6rem" }} aria-hidden="true">⏳</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ margin: 0, fontWeight: 700, fontSize: "0.95rem" }}>
                      Esperando la elección de {picker.display_name}
                    </p>
                    <p className="small muted" style={{ margin: "4px 0 0" }}>
                      Mientras tanto, revive los álbumes pasados en el archivo o mira las estadísticas.
                    </p>
                  </div>
                  <Link href={`/g/${slug}/archive`} className="btn ghost small" style={{ flexShrink: 0 }}>
                    Ver archivo
                  </Link>
                </div>
              )}
            </>
          )}

          <div className="home-clock rise d4">
            <div>
              <p className="small" style={{ fontWeight: 700 }}>Cierra el {fmtLima(cycle.target_at, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</p>
              <strong className="home-count"><Countdown target={new Date(cycle.target_at).toISOString()} /></strong>
            </div>
            {progress && (
              <div className="dots4" role="list" aria-label="Quién entregó">
                {who.map((w, i) => (
                  <span
                    key={i}
                    role="listitem"
                    className={w.done ? "ok" : ""}
                    style={w.done ? ({ "--wc": w.color, "--won": inkOn(w.color) } as React.CSSProperties) : undefined}
                    title={`${w.name}: ${w.done ? "✓ Ya entregó su reseña" : "⏳ Falta entregar"}`}
                  >
                    {w.name === "Tú" ? "Tú" : w.name.trim().charAt(0).toUpperCase()}
                    {w.done && <span className="dots4-check" aria-hidden="true">✓</span>}
                    <span className="sr">{w.name}{w.done ? ", entregó" : ", falta"}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
          {progress && (
            <div
              className="group-thermometer"
              style={{
                marginTop: 10,
                padding: "12px 16px",
                borderRadius: 14,
                background: "rgba(255, 255, 255, 0.04)",
                border: "1px solid rgba(255, 255, 255, 0.1)",
              }}
            >
              <div className="row" style={{ justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <span style={{ fontSize: "0.82rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--muted)" }}>
                  Participación del Club
                </span>
                <span style={{ fontSize: "0.85rem", fontWeight: 800 }}>
                  {progress.submitted} de {progress.total} ({progress.total > 0 ? Math.round((progress.submitted / progress.total) * 100) : 0}%)
                </span>
              </div>
              <div
                style={{
                  width: "100%",
                  height: 8,
                  borderRadius: 4,
                  background: "rgba(255, 255, 255, 0.1)",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${progress.total > 0 ? Math.round((progress.submitted / progress.total) * 100) : 0}%`,
                    height: "100%",
                    borderRadius: 4,
                    background: "linear-gradient(90deg, #3A5BFF 0%, #10b981 100%)",
                    transition: "width 0.6s cubic-bezier(0.2, 0.8, 0.2, 1)",
                  }}
                />
              </div>
              <p className="small" style={{ margin: "8px 0 0", fontWeight: 600 }}>
                {missingNames.length === 0
                  ? "🎉 ¡Entregaron todos! El propietario ya puede revelar el álbum."
                  : doneNames.length === 0
                  ? "⏳ Nadie entregó todavía. ¡Sé el primero en calificar!"
                  : `${join(doneNames)} ya entregó${doneNames.length > 1 ? "ron" : ""}. Falta${missingNames.length > 1 ? "n" : ""} ${join(missingNames)}.`}
              </p>
            </div>
          )}
          {pastTarget && <p className="small" style={{ marginTop: 6 }}>Ya pasó la fecha. Se revela cuando entreguen todos y el propietario lo autorice.</p>}

          {listening && (
            mine?.submitted ? (
              <div
                className="card rise d4"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "12px 16px",
                  borderRadius: 16,
                  background: "color-mix(in srgb, #10b981 12%, transparent)",
                  border: "1.5px solid color-mix(in srgb, #10b981 35%, transparent)",
                  marginTop: 12,
                }}
              >
                <span style={{ fontSize: "1.35rem" }} aria-hidden="true">🔒</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontWeight: 800, fontSize: "0.92rem", color: "#10b981", margin: 0 }}>
                    Tu reseña está entregada y bajo llave
                  </p>
                  <p className="small muted" style={{ margin: "2px 0 0" }}>
                    Nadie puede ver tu nota hasta el sábado a las 10:00 p. m. Puedes editarla en cualquier momento si cambias de opinión.
                  </p>
                </div>
                <Link href={`/g/${slug}/review`} className="btn ghost small" style={{ flexShrink: 0, padding: "5px 12px" }}>
                  Editar
                </Link>
              </div>
            ) : (
              <div
                className="card rise d4"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "12px 16px",
                  borderRadius: 16,
                  background: "color-mix(in srgb, var(--accent, #3A5BFF) 12%, transparent)",
                  border: "1.5px solid color-mix(in srgb, var(--accent, #3A5BFF) 35%, transparent)",
                  marginTop: 12,
                }}
              >
                <span style={{ fontSize: "1.35rem" }} aria-hidden="true">🎧</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontWeight: 800, fontSize: "0.92rem", margin: 0 }}>
                    Tu turno: Escucha el disco y califícalo
                  </p>
                  <p className="small muted" style={{ margin: "2px 0 0" }}>
                    Elige tu app favorita abajo. Tu nota se mantiene en secreto hasta la revelación.
                  </p>
                </div>
                <Link href={`/g/${slug}/review`} className="btn small" style={{ flexShrink: 0, padding: "5px 14px" }}>
                  Escribir
                </Link>
              </div>
            )
          )}

          {listening && (
            <div
              className="card rise d4"
              style={{
                padding: "12px 16px",
                borderRadius: 16,
                background: "rgba(255, 255, 255, 0.04)",
                border: "1px solid rgb(255 255 255 / 0.12)",
                marginTop: 10,
              }}
            >
              <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
                <strong style={{ fontSize: "0.92rem", display: "flex", alignItems: "center", gap: 6 }}>
                  🎲 La Quiniela del Club
                </strong>
                <span className="small muted">
                  {betsCount > 0 ? `${betsCount} ${betsCount === 1 ? "pronóstico" : "pronósticos"}` : "Sin apuestas aún"}
                </span>
              </div>
              {myBet !== null ? (
                <div className="stack-s" style={{ marginTop: 6 }}>
                  <p className="small" style={{ margin: 0 }}>
                    Tu pronóstico secreto: <strong style={{ color: "var(--fg)" }}>{myBet.toFixed(1)}</strong>. El sábado veremos si te llevas el <strong>Oído de Oro</strong>.
                  </p>
                  <details style={{ fontSize: "0.82rem", marginTop: 4 }}>
                    <summary style={{ cursor: "pointer", color: "var(--muted)", fontWeight: 600 }}>Cambiar mi pronóstico</summary>
                    <form action={predictAction.bind(null, slug, cycle.id)} className="row" style={{ gap: 8, marginTop: 6, alignItems: "center" }}>
                      <input
                        name="guess"
                        type="number"
                        step="0.1"
                        min="1"
                        max="10"
                        defaultValue={myBet}
                        required
                        style={{ width: 84, padding: "5px 8px", fontSize: "0.88rem" }}
                      />
                      <PendingButton className="btn ghost small" pendingText="Guardando..." style={{ padding: "4px 10px" }}>
                        Actualizar
                      </PendingButton>
                    </form>
                  </details>
                </div>
              ) : (
                <form action={predictAction.bind(null, slug, cycle.id)} className="row" style={{ gap: 8, marginTop: 8, alignItems: "center" }}>
                  <p className="small muted" style={{ margin: 0, flex: "1 1 180px" }}>
                    ¿Qué nota promedio crees que sacará este disco?
                  </p>
                  <input
                    name="guess"
                    type="number"
                    step="0.1"
                    min="1"
                    max="10"
                    placeholder="ej. 7.8"
                    required
                    style={{ width: 84, padding: "5px 8px", fontSize: "0.88rem" }}
                  />
                  <PendingButton className="btn ghost small" pendingText="Apostando..." style={{ padding: "5px 12px" }}>
                    Apostar
                  </PendingButton>
                </form>
              )}
            </div>
          )}

          <StreamingDock
            slug={slug}
            isPicker={isPicker}
            listening={listening}
            cycleStatus={cycle.status}
            hasReviewed={!!mine?.submitted}
            albumTitle={album?.title}
            albumArtist={album?.artist}
            ytmUrl={album?.ytm_url}
            altLinks={album?.alt_links}
          />

          {album?.is_fixture && <p className="notice-fixture">Datos ficticios de demostración.</p>}
        </section>

        <div className="stack" style={{ marginTop: 20 }}>
          {notes.length > 0 && (
            <details className="panel flat" aria-label="Avisos" open={notes.length <= 2}>
              <summary style={{ cursor: "pointer", fontWeight: 700 }}>Avisos ({notes.length})</summary>
              <div className="stack-s" style={{ marginTop: 12 }}>
                {notes.map((n: any) => <p key={n.id} className="small">{n.body}</p>)}
                <form action={dismissNotificationsAction.bind(null, slug)}><PendingButton className="btn ghost small" pendingText="Guardando...">Marcar como vistos</PendingButton></form>
              </div>
            </details>
          )}

          {(isOwner || isPicker) && (
            <details className="panel flat" open={q.deadline === "1"}>
              <summary style={{ fontWeight: 700, cursor: "pointer" }}>Cambiar o ampliar la hora de cierre</summary>
              <form action={setTargetAction.bind(null, slug, cycle.id)} className="stack-s" style={{ marginTop: 10 }}>
                <p className="small">Hora de Lima. Puedes cambiar la fecha en cualquier momento mientras pasan los días para aumentar el plazo o fijar el cierre.</p>
                <div className="row" style={{ alignItems: "end" }}>
                  <div style={{ flex: "1 1 150px" }}><label htmlFor="dl-date">Día</label><input id="dl-date" name="date" type="date" required defaultValue={limaDate(cycle.target_at)} /></div>
                  <div style={{ flex: "1 1 120px" }}><label htmlFor="dl-time">Hora</label><input id="dl-time" name="time" type="time" required defaultValue={limaTime(cycle.target_at)} /></div>
                  <PendingButton className="btn" pendingText="Guardando..." style={{ height: "fit-content" }}>Guardar fecha exacta</PendingButton>
                </div>
                <div className="row" style={{ gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                  <PendingButton className="btn ghost small" name="preset" value="tonight" pendingText="Guardando...">Hoy 10:00 p. m.</PendingButton>
                  <PendingButton className="btn ghost small" name="preset" value="tomorrow" pendingText="Guardando...">Mañana 10:00 p. m.</PendingButton>
                  <PendingButton className="btn ghost small" name="preset" value="plus_2d" pendingText="Guardando...">+2 días</PendingButton>
                  <PendingButton className="btn ghost small" name="preset" value="plus_7d" pendingText="Guardando...">+7 días</PendingButton>
                  <PendingButton className="btn ghost small" name="preset" value="next_saturday" pendingText="Guardando...">Próximo sábado 10:00 p. m.</PendingButton>
                </div>
              </form>
            </details>
          )}
          {listening && isOwner && ready && (
            <section className="panel stack" aria-labelledby="owner-h">
              <h2 id="owner-h">Tú decides cuándo se revela</h2>
              {ready.ready ? (
                <>
                  <p>Están todas. Al revelar, el grupo ve las notas y reseñas y no hay vuelta atrás.</p>
                  <form action={revealAction.bind(null, slug, cycle.id)}><PendingButton className="btn big" pendingText="Revelando las cuatro perspectivas..." style={{ width: "100%" }}>Revelar las cuatro perspectivas</PendingButton></form>
                </>
              ) : (
                <>
                  <p>Faltan {ready.missing.length}. Si alguien no llega, puedes revelar sin su reseña:</p>
                  {progress?.missing?.filter((m) => ready.missing.includes(m.userId)).map((m) => (
                    <form key={m.userId} action={exceptionAction.bind(null, slug, cycle.id, m.userId)} className="row">
                      <strong>{m.name}</strong>
                      <span className="small">{m.listened ? "ya escuchó" : "aún no escucha"}</span>
                      <input type="text" name="reason" placeholder="Por qué" aria-label={`Motivo para revelar sin la reseña de ${m.name}`} style={{ flex: "1 1 200px" }} required minLength={3} />
                      <PendingButton className="btn ghost small" pendingText="Registrando...">Revelar sin su reseña</PendingButton>
                    </form>
                  ))}
                  <p className="hint">Queda registrado y el grupo recibe un aviso. No revela nada por sí solo.</p>
                </>
              )}
              {exceptions.length > 0 && (
                <div className="stack-s">
                  <h3>Excepciones activas</h3>
                  {exceptions.map((e: any) => (
                    <form key={e.user_id} action={revokeExceptionAction.bind(null, slug, cycle.id, e.user_id)} className="row">
                      <span className="small"><strong>{e.display_name}</strong>: {e.reason}</span>
                      <PendingButton className="btn ghost small" pendingText="Quitando...">Quitar</PendingButton>
                    </form>
                  ))}
                </div>
              )}
            </section>
          )}
          {listening && !isOwner && progress && progress.submitted === progress.total && (
            <p className="panel">Entregaron todos. Falta que el propietario dé la orden de revelar.</p>
          )}

          {last && (
            <Link href={`/g/${slug}/reveal/${last.id}`} className="panel flat row" style={{ textDecoration: "none" }}>
              <span className="grow"><span className="small" style={{ display: "block", fontWeight: 600 }}>Última revelación</span><strong style={{ fontSize: "1.2rem" }}>{last.title}</strong> <span>de {last.artist}</span></span>
              <span className="btn ghost small">Volver a verla</span>
            </Link>
          )}
        </div>
      </main>
    </div>
  );
}
