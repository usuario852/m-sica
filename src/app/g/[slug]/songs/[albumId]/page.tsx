import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { canReadRevealedCycle } from "@/lib/domain/groups";
import { schemeVars } from "@/lib/scheme";
import Recolor from "@/components/rx/Recolor";
import { RxCover } from "@/components/rx/Bits";
import Songs from "@/components/rx/Songs";
import { Ic } from "@/components/rx/Ic";
import { loadTracks, tracksLine } from "@/lib/music/tracks";
import { normKey } from "@/lib/domain/cycles";

export const metadata = { title: "Canciones" };

/** Las canciones del disco, en su propia página: lista, muestras de 30 s y el carrusel al tocar un tema. */
export default async function SongsPage({ params, searchParams }: { params: Promise<{ slug: string; albumId: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug, albumId } = await params;
  const q = await searchParams;
  const { user, ctx } = await requireGroup(slug);
  if (!/^[0-9a-f-]{36}$/i.test(albumId)) notFound();
  const db = await getDb();
  const a = (await db.query<any>(`SELECT * FROM albums WHERE id=$1 AND group_id=$2`, [albumId, ctx.groupId]))[0];
  if (!a) notFound();
  const cyc = (await db.query<any>(`SELECT id, picker_id, status FROM cycles WHERE album_id=$1 AND group_id=$2 ORDER BY starts_at DESC LIMIT 1`, [albumId, ctx.groupId]))[0];
  if (cyc?.status === "revealed" && !(await canReadRevealedCycle(db, ctx.groupId, user.id, cyc.id))) notFound();
  const revealed = cyc?.status === "revealed";
  const fromCycle = q.from && q.from === cyc?.id ? q.from : null;
  const pk = cyc ? (await db.query<any>(`SELECT avatar_color FROM users WHERE id=$1`, [cyc.picker_id]))[0] : null;
  const { tracks, minutes } = await loadTracks(db, a);
  const fb = pk?.avatar_color ?? "#3A5BFF";
  const fq = fromCycle ? `?from=${fromCycle}` : "";
  return (
    <div className="rx-scope" style={schemeVars(a.palette, fb)}>
      <Recolor palette={a.palette} fallback={fb} />
      <main className="rx-main push">
        <div className="topbar">
          {fromCycle ? <Link className="back press" href={`/g/${slug}/archive/${fromCycle}`}><Ic.back />El club</Link> : <Link className="back press" href={`/g/${slug}`}><Ic.back />Semana</Link>}
        </div>
        <header className="sg-head">
          <div className="cvw"><RxCover url={a.cover_url} title={a.title} priority /></div>
          <div>
            <h1 className="disp">Canciones</h1>
            <p className="art">{a.title}{normKey(a.title) === normKey(a.artist) ? "" : ` · ${a.artist}`}</p>
            <p className="mt">{tracksLine(tracks.length, minutes)}</p>
          </div>
        </header>
        {revealed && cyc && (
          <nav className="seg2" aria-label="Vista del disco">
            <Link href={`/g/${slug}/archive/${cyc.id}`}>El club</Link>
            <Link href={`/g/${slug}/songs/${a.id}${fq || `?from=${cyc.id}`}`} aria-current="page">Canciones</Link>
            <Link href={`/g/${slug}/album/${a.id}${fq || `?from=${cyc.id}`}`}>Ficha técnica</Link>
          </nav>
        )}
        {tracks.length > 0
          ? <Songs tracks={tracks} title={a.title} artist={a.artist} cover={a.cover_url} cycleId={cyc?.status === "listening" ? cyc.id : null} topMax={Math.min(5, Math.max(1, Math.floor(tracks.length / 3)))} />
          : <p className="sub">No encontré la lista de temas de este disco.</p>}
      </main>
    </div>
  );
}
