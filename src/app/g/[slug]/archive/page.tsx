import Link from "next/link";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { listArchive } from "@/lib/domain/archive";

export const metadata = { title: "Archivo" };

type Q = Record<string, string | undefined>;

export default async function Archive({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Q> }) {
  const { slug } = await params;
  const q = await searchParams;
  const { user, ctx } = await requireGroup(slug);
  const db = await getDb();
  const year = q.year ? parseInt(q.year, 10) : undefined;
  const sort = q.sort === "rating" ? "rating" : "recent";
  const all = await listArchive(db, user.id, ctx.groupId, { sort });
  const pickers = [...new Map(all.map((i) => [i.pickerId, i.pickerName])).entries()].sort((a, b) => a[1].localeCompare(b[1], "es"));
  const picker = pickers.some(([id]) => id === q.picker) ? q.picker : undefined;
  const items = await listArchive(db, user.id, ctx.groupId, { genre: q.genre || undefined, artist: q.artist || undefined, year: Number.isFinite(year) ? year : undefined, picker, sort });
  const genres = [...new Set(all.flatMap((i) => i.genres))].sort();
  const years = [...new Set(all.map((i) => i.year).filter(Boolean) as number[])].sort((a, b) => b - a);
  const rated = all.filter((i) => i.mean !== null);
  const groupMean = rated.length ? rated.reduce((acc, i) => acc + (i.mean as number), 0) / rated.length : null;
  const base = `/g/${slug}/archive`;
  const keep = (extra: Q) => {
    const p = new URLSearchParams();
    for (const k of ["artist", "genre", "year", "sort"]) if (q[k]) p.set(k, q[k] as string);
    for (const [k, v] of Object.entries(extra)) { if (v) p.set(k, v); else p.delete(k); }
    const s = p.toString();
    return s ? `${base}?${s}` : base;
  };
  const sizeOf = (mean: number | null) => (mean !== null && mean >= 8 ? "s3" : mean !== null && mean >= 7 ? "s2" : "s1");
  return (
    <main className="main">
      <div className="stack">
        <div>
          <h1>Archivo</h1>
          <p className="muted num" style={{ marginTop: 6 }}>
            {items.length === all.length ? `${all.length} álbumes` : `${items.length} de ${all.length} álbumes`}
            {groupMean !== null ? ` · media del grupo ${groupMean.toFixed(1)}` : ""}
          </p>
        </div>
        {pickers.length > 1 && (
          <nav className="chips" aria-label="Quién recomendó">
            <Link href={keep({ picker: undefined })} aria-current={!picker ? "true" : undefined}>Todos</Link>
            {pickers.map(([id, name]) => <Link key={id} href={keep({ picker: id })} aria-current={picker === id ? "true" : undefined}>Recomendó {name}</Link>)}
          </nav>
        )}
        <details className="filters-box" open={Boolean(q.artist || q.genre || q.year)}>
          <summary>Más filtros y orden</summary>
          <form method="get" className="filters" aria-label="Filtros" style={{ marginTop: 8 }}>
            {picker && <input type="hidden" name="picker" value={picker} />}
            <div><label htmlFor="artist">Artista</label><input id="artist" name="artist" type="search" defaultValue={q.artist} /></div>
            <div><label htmlFor="genre">Género</label><select id="genre" name="genre" defaultValue={q.genre ?? ""}><option value="">Todos</option>{genres.map((g) => <option key={g}>{g}</option>)}</select></div>
            <div><label htmlFor="year">Año</label><select id="year" name="year" defaultValue={q.year ?? ""}><option value="">Todos</option>{years.map((y) => <option key={y}>{y}</option>)}</select></div>
            <div><label htmlFor="sort">Orden</label><select id="sort" name="sort" defaultValue={sort}><option value="recent">Más recientes</option><option value="rating">Mejor nota media</option></select></div>
            <button className="btn" type="submit">Aplicar</button>
          </form>
        </details>
        {all.length === 0 ? (
          <div className="card"><h2>Aún no hay álbumes revelados</h2><p className="muted" style={{ marginTop: 8 }}>Cuando se revele el primer álbum del grupo aparecerá aquí, con su media y sus cuatro perspectivas.</p></div>
        ) : items.length === 0 ? (
          <div className="card"><p>Ningún álbum coincide con esos filtros. <Link href={base}>Quitar filtros</Link></p></div>
        ) : (
          <>
            <p className="muted small">El tamaño de cada portada sigue a su nota media. El borde es el color de quien lo recomendó.</p>
            <div className="mosaic-wrap">
              <ul className="mosaic">
                {items.map((i) => (
                  <li key={i.cycleId}>
                    <Link className={`tile ${sizeOf(i.mean)}`} style={{ ["--pc" as string]: i.pickerColor }} href={`/g/${slug}/archive/${i.cycleId}`} aria-label={`${i.title}, ${i.artist}${i.mean !== null ? `, media ${i.mean.toFixed(1)}` : ""}, recomendó ${i.pickerName}`}>
                      {i.coverUrl /* eslint-disable-next-line @next/next/no-img-element */ ? <img src={i.coverUrl} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className="tile-ph" aria-hidden="true">♪</span>}
                      <span className="meta">
                        {i.mean !== null && <span className="score">{i.mean.toFixed(1)}</span>}
                        <span className="t">{i.title}</span>
                        <span className="by">Recomendó {i.pickerName}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
        <Link className="link-more" href={`/g/${slug}/stats`}>Ver estadísticas del grupo →</Link>
      </div>
    </main>
  );
}
