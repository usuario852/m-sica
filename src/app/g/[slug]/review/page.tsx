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
import TopPicker from "@/components/TopPicker";
import { fixText } from "@/lib/text";
import { screenVars, screenColor } from "@/lib/albumTheme";
import ScreenTint from "@/components/ScreenTint";
import { personVars, inkOn } from "@/lib/people";
import { fmtLima } from "@/lib/time";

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
  return (
    <div className="ground ground-page grain" style={{ ...screenVars(album.palette, user.avatarColor), ["--me" as string]: user.avatarColor, ["--on-me" as string]: inkOn(user.avatarColor) }}>
      <ScreenTint color={screenColor(album.palette, user.avatarColor)} />
      <main className="main stack" style={{ maxWidth: 720, paddingTop: "calc(16px + env(safe-area-inset-top))" }}>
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
          <ScorePicker initial={mine.rating} color={user.avatarColor} />
          {tracks.length > 0 && <TopPicker tracks={tracks} initial={mine.top.length ? mine.top : mine.favTrack ? [mine.favTrack] : []} />}
          <QuotePicker defaultBody={mine.body} defaultQuote={mine.quote ?? ""} slug={aiEnabled() ? slug : undefined} />
          <label className="toggle" style={{ alignSelf: "flex-start", margin: 0 }}>
            <input id="listened" name="listened" type="checkbox" defaultChecked={mine.listened} />
            Lo escuché completo
          </label>
          <p style={{ fontWeight: 500 }}>
            Tu nota y tu texto quedan ocultos para todos, también para el propietario, hasta la revelación ({fmtLima(cycle.target_at, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} o cuando entreguen todos). Antes de eso solo se ve que ya entregaste.
            {mine.submitted && <strong> Ya entregaste; puedes cambiarla hasta entonces.</strong>}
          </p>
          <div className="actions-bar" style={{ background: "var(--p)", borderColor: "var(--fg)" }}>
            <button className="btn big" type="submit" name="intent" value="submit">{mine.submitted ? "Guardar cambios" : "Entregar reseña"}</button>
            {!mine.submitted && <button className="btn ghost" type="submit" name="intent" value="draft">Borrador</button>}
          </div>
        </form>
      </main>
    </div>
  );
}
