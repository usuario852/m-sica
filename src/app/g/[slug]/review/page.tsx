import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { ensureOpenCycle } from "@/lib/domain/cycles";
import { getMyReview } from "@/lib/domain/reviews";
import { reviewAction } from "@/app/actions";
import { fixText } from "@/lib/text";
import { labelColor } from "@/lib/scheme";
import { findAlbum, getAlbum } from "@/lib/music/deezer";
import { RxCover } from "@/components/rx/Bits";
import ReviewForm, { type RvTrack } from "@/components/rx/ReviewForm";
import { Ic } from "@/components/rx/Ic";

export const metadata = { title: "Mi reseña" };
export const maxDuration = 30;

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\(.*?\)|\[.*?\]/g, "").replace(/[^a-z0-9]/g, "");

export default async function Review({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug } = await params;
  const q = await searchParams;
  const { user, ctx } = await requireGroup(slug);
  const db = await getDb();
  const cycle = await ensureOpenCycle(db, ctx.groupId);
  if (cycle.status !== "listening") redirect(`/g/${slug}`);
  const album = (await db.query<any>(`SELECT * FROM albums WHERE id=$1`, [cycle.album_id]))[0];
  const mine = await getMyReview(db, user.id, cycle.id);
  const titles: string[] = Array.isArray(album.tracklist) ? album.tracklist.map((t: any) => fixText(String(t.title ?? ""))).filter(Boolean) : [];

  // Muestras de 30 s desde Deezer, emparejadas por nombre (o por orden si coinciden en número).
  let dz = null;
  try { dz = album.deezer_id ? await getAlbum(album.deezer_id) : album.is_fixture ? null : await findAlbum(album.title, album.artist); } catch { dz = null; }
  const dzt = dz?.tracks ?? [];
  const byName = new Map(dzt.map((t) => [norm(t.title), t.preview]));
  const base = titles.length ? titles : dzt.map((t) => t.title);
  const tracks: RvTrack[] = base.map((title, i) => ({ title, preview: byName.get(norm(title)) ?? (dzt.length === base.length ? dzt[i]?.preview ?? null : null) }));

  return (
    <main className="rx-main push">
      <div className="topbar"><Link className="back press" href={`/g/${slug}`}><Ic.back />Semana</Link></div>
      <div className="rv-alb">
        <RxCover url={album.cover_url} title={album.title} className="sm" />
        <div><b>{album.title}</b><span>Tu reseña. Nadie la ve hasta la revelación.</span></div>
      </div>
      {(q.e || q.m) && <div className={`rflash ${q.e ? "err" : ""}`} role={q.e ? "alert" : "status"}>{q.e ?? q.m}</div>}
      <ReviewForm
        action={reviewAction.bind(null, slug, cycle.id)}
        slug={slug} cycleId={cycle.id} tracks={tracks}
        initial={{ rating: mine.rating, top: mine.top.length ? mine.top : mine.favTrack ? [mine.favTrack] : [], body: mine.body, quote: mine.quote ?? "" }}
        submitted={mine.submitted}
        label={labelColor(album.palette, user.avatarColor)}
        hint="¿Qué tema te quedó sonando y por qué? Escríbelo como se lo dirías al grupo."
      />
    </main>
  );
}
