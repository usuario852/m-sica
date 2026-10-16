import Link from "next/link";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { listArchive } from "@/lib/domain/archive";

export const metadata = { title: "Archivo" };

export default async function Archive({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug } = await params;
  const q = await searchParams;
  const { user, ctx } = await requireGroup(slug);
  const db = await getDb();
  const year = q.year ? parseInt(q.year, 10) : undefined;
  const sort = q.sort === "rating" ? "rating" : "recent";
  const all = await listArchive(db, user.id, ctx.groupId, { sort });
  const items = await listArchive(db, user.id, ctx.groupId, { genre: q.genre || undefined, artist: q.artist || undefined, year: Number.isFinite(year) ? year : undefined, sort });
  const genres = [...new Set(all.flatMap((i) => i.genres))].sort();
  const years = [...new Set(all.map((i) => i.year).filter(Boolean) as number[])].sort((a, b) => b - a);
  return (
    <main className="main">
      <div className="stack">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h1>Archivo</h1>
          <span className="muted num">{items.length} de {all.length} álbumes</span>
        </div>
        <form method="get" className="filters" aria-label="Filtros">
          <div><label htmlFor="artist">Artista</label><input id="artist" name="artist" type="search" defaultValue={q.artist} /></div>
          <div><label htmlFor="genre">Género</label><select id="genre" name="genre" defaultValue={q.genre ?? ""}><option value="">Todos</option>{genres.map((g) => <option key={g}>{g}</option>)}</select></div>
          <div><label htmlFor="year">Año</label><select id="year" name="year" defaultValue={q.year ?? ""}><option value="">Todos</option>{years.map((y) => <option key={y}>{y}</option>)}</select></div>
          <div><label htmlFor="sort">Orden</label><select id="sort" name="sort" defaultValue={sort}><option value="recent">Más recientes</option><option value="rating">Mejor nota media</option></select></div>
          <button className="btn" type="submit">Aplicar</button>
        </form>
        {all.length === 0 ? (
          <div className="card"><h2>Aún no hay álbumes revelados</h2><p className="muted" style={{ marginTop: 8 }}>Cuando se revele el primer álbum del grupo aparecerá aquí, con su media y sus cuatro perspectivas.</p></div>
        ) : items.length === 0 ? (
          <div className="card"><p>Ningún álbum coincide con esos filtros. <Link href={`/g/${slug}/archive`}>Quitar filtros</Link></p></div>
        ) : (
          <ul className="mosaic" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {items.map((i) => (
              <li key={i.cycleId}>
                <Link className="tile" href={`/g/${slug}/archive/${i.cycleId}`}>
                  {i.coverUrl /* eslint-disable-next-line @next/next/no-img-element */ ? <img src={i.coverUrl} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className="tile-ph" aria-hidden="true">♪</span>}
                  {i.mean !== null && <span className="score" aria-label={`Media ${i.mean}`}>{i.mean.toFixed(1)}</span>}
                  <span className="meta" style={{ display: "block" }}>
                    <span className="t" style={{ display: "block" }}>{i.title}</span>
                    <span className="muted small" style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{i.artist}{i.year ? ` · ${i.year}` : ""}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
