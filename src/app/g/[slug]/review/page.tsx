import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { ensureOpenCycle } from "@/lib/domain/cycles";
import { getMyReview } from "@/lib/domain/reviews";
import { reviewAction } from "@/app/actions";
import { Cover, Flash } from "@/components/ui";
import QuotePicker from "@/components/QuotePicker";
import { aiEnabled } from "@/lib/ai/budget";
import ScorePicker from "@/components/ScorePicker";
import ReviewAutoSave from "@/components/ReviewAutoSave";
import TopPicker from "@/components/TopPicker";
import PendingButton from "@/components/PendingButton";
import { fixText } from "@/lib/text";
import { screenVars, screenColor } from "@/lib/albumTheme";
import ScreenTint from "@/components/ScreenTint";
import { personVars, inkOn } from "@/lib/people";
import { fmtLima } from "@/lib/time";
import { getPredictions } from "@/lib/domain/predictions";

export const metadata = { title: "Mi reseña" };

export default async function Review({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug } = await params;
  const q = await searchParams;
  const { user, ctx } = await requireGroup(slug);
  const db = await getDb();
  const cycle = await ensureOpenCycle(db, ctx.groupId);
  if (cycle.status !== "listening") redirect(`/g/${slug}`);
  const album = (await db.query<any>(`SELECT * FROM albums WHERE id=$1`, [cycle.album_id]))[0];
  const mine = await getMyReview(db, user.id, cycle.id);
  const tracks: string[] = Array.isArray(album.tracklist) ? album.tracklist.map((t: any) => fixText(String(t.title ?? ""))).filter(Boolean) : [];
  const bets = await getPredictions(db, cycle.id);
  const myBet = bets.find((b) => b.userId === user.id);
  return (
    <div className="ground ground-page grain" style={{ ...screenVars(album.palette, user.avatarColor), ["--me" as string]: user.avatarColor, ["--on-me" as string]: inkOn(user.avatarColor) }}>
      <ScreenTint color={screenColor(album.palette, user.avatarColor)} />
      <main className="main stack" style={{ maxWidth: 720, paddingTop: "calc(16px + env(safe-area-inset-top))", paddingBottom: "calc(100px + env(safe-area-inset-bottom))" }}>
        <Link className="link-more" href={`/g/${slug}`}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ marginRight: 8 }}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>Volver
        </Link>
        <div className="row" style={{ gap: 14, flexWrap: "nowrap" }}>
          <div style={{ width: 76, flex: "none", borderRadius: 18, overflow: "hidden", border: "2px solid var(--fg)" }}><Cover url={album.cover_url} title={album.title} /></div>
          <div style={{ minWidth: 0 }}>
            <h1 style={{ fontSize: "1.7rem", letterSpacing: "-0.035em" }}>{album.title}</h1>
            <p style={{ fontWeight: 500 }}>{album.artist}</p>
          </div>
        </div>
        <Flash e={q.e} m={q.m} />
        <form action={reviewAction.bind(null, slug, cycle.id)} className="stack" style={{ gap: 20 }}>
          <ReviewAutoSave slug={slug} cycleId={cycle.id} enabled={!mine.submitted} />
          <ScorePicker initial={mine.rating} color={user.avatarColor} />
          {tracks.length > 0 && <TopPicker tracks={tracks} initial={mine.top.length ? mine.top : mine.favTrack ? [mine.favTrack] : []} />}
          <QuotePicker defaultBody={mine.body} defaultQuote={mine.quote ?? ""} slug={aiEnabled() ? slug : undefined} />

          <section className="card stack-s" style={{ padding: "14px 18px", borderRadius: 16, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.12)" }}>
            <div className="row" style={{ alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <div className="row" style={{ alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: "1.2rem" }} aria-hidden="true">🔒</span>
                <strong style={{ fontSize: "0.95rem" }}>Secreto absoluto hasta la revelación</strong>
              </div>
              {mine.submitted && (
                <span style={{ fontSize: "0.78rem", fontWeight: 700, background: "rgba(16, 185, 129, 0.2)", color: "#10b981", padding: "3px 8px", borderRadius: 6 }}>
                  ✓ Entregada
                </span>
              )}
            </div>
            <p className="small muted" style={{ margin: "2px 0 0 0", lineHeight: 1.5 }}>
              Tu nota y tu texto son invisibles para los demás (incluido el líder del grupo) hasta que el líder inicie la revelación, prevista para el <strong>{fmtLima(cycle.target_at, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</strong>. Antes solo se ve que ya entregaste.
              {mine.submitted ? (
                <span style={{ color: "#10b981", display: "block", marginTop: 4, fontWeight: 700 }}>
                  ✓ Ya entregaste. Puedes editar tu reseña todas las veces que quieras hasta la revelación.
                </span>
              ) : null}
            </p>
          </section>

          <div className="row" style={{ alignItems: "center", justifyContent: "space-between", padding: "12px 16px", borderRadius: 14, background: "rgba(255, 190, 11, 0.08)", border: "1px solid rgba(255, 190, 11, 0.2)" }}>
            <div className="row" style={{ gap: 8, alignItems: "center" }}>
              <span style={{ fontSize: "1.2rem" }} aria-hidden="true">🎲</span>
              <div>
                <strong style={{ fontSize: "0.9rem", display: "block" }}>La Quiniela del Club</strong>
                <span className="small muted">
                  {myBet ? `Pronosticaste un ${myBet.guess} de media para este disco.` : "Aún no dejas tu pronóstico de qué nota le dará el grupo."}
                </span>
              </div>
            </div>
            <Link href={`/g/${slug}#quiniela`} className="btn ghost small" style={{ fontWeight: 700 }}>
              {myBet ? "Cambiar pronóstico" : "Apostar"}
            </Link>
          </div>

          <div className="actions-bar" style={{ background: "var(--p)", borderColor: "var(--fg)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)" }}>
            <PendingButton
              className="btn big"
              pendingText={mine.submitted ? "Guardando cambios..." : "Entregando reseña..."}
              name="intent"
              value="submit"
            >
              {mine.submitted ? "Guardar cambios" : "Entregar reseña"}
            </PendingButton>
            {!mine.submitted && (
              <PendingButton
                className="btn ghost"
                pendingText="Guardando borrador..."
                name="intent"
                value="draft"
              >
                Borrador
              </PendingButton>
            )}
          </div>
        </form>
      </main>
    </div>
  );
}
