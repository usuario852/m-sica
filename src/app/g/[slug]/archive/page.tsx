import Link from "next/link";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { listArchive } from "@/lib/domain/archive";
import { listMembers } from "@/lib/domain/groups";
import TopBar from "@/components/TopBar";
import Disc from "@/components/Disc";
import { personVars, inkOn } from "@/lib/people";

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
  const pickerMap = new Map(all.map((i) => [i.pickerId, { name: i.pickerName, color: i.pickerColor }]));
  const pickers = [...pickerMap.entries()].map(([id, v]) => [id, v.name, v.color] as const).sort((a, b) => a[1].localeCompare(b[1], "es"));
  const members = await listMembers(db, ctx.groupId);
  const next = (await db.query<any>(`SELECT c.target_at FROM cycles c WHERE c.group_id=$1 AND c.status<>'revealed'`, [ctx.groupId]))[0];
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
  const sel = picker ? pickerMap.get(picker) : undefined;
  return (
    <div className={`ground-page grain ${sel ? "ground" : ""}`} style={sel ? personVars(sel.color) : undefined}>
      <main className="main stack">
        <TopBar slug={slug} group={ctx.name} me={{ name: user.displayName, color: user.avatarColor }} />
        <div>
          <h1 className="display-m" style={{ marginTop: 10 }}>Archivo</h1>
          {all.length > 0 && (
            <p className="muted" style={{ marginTop: 6, fontSize: "1.05rem", fontWeight: 600 }}>
              {items.length === all.length ? `${all.length} ${all.length === 1 ? "álbum" : "álbumes"}` : `${items.length} de ${all.length}`}
              {sel ? ` que trajo ${sel.name}` : ""}. Cuanto más alta la nota, más grande la portada.
            </p>
          )}
        </div>
        {pickers.length > 1 && (
          <nav className="chips" aria-label="Filtrar por quién lo trajo">
            <Link href={keep({ picker: undefined })} aria-current={!picker ? "true" : undefined}>Todos</Link>
            {pickers.map(([id, name, color]) => <Link key={id} href={keep({ picker: id })} aria-current={picker === id ? "true" : undefined}><i style={{ background: color }} />{name}</Link>)}
          </nav>
        )}
        {all.length === 0 ? (
          <section className="empty-hero">
            <Disc slices={members.map((m) => ({ color: m.avatar_color, filled: false }))} size={180} ink="var(--fg)" hole="var(--bg)" stroke={2.5} holeR={8} label="Disco vacío: todavía no hay álbumes revelados" />
            <h2 style={{ fontSize: "2.2rem", letterSpacing: "-0.035em", lineHeight: 1 }}>Aquí vivirán los discos que ya escucharon.</h2>
            <p className="muted" style={{ fontSize: "1.1rem" }}>
              {next ? "El primero aparece en cuanto se revele la semana actual." : "El primero aparece en cuanto se revele una semana."}
            </p>
            <Link className="btn big" href={`/g/${slug}`}>Ver el álbum de esta semana</Link>
          </section>
        ) : items.length === 0 ? (
          <div className="panel"><p>Ningún álbum coincide con esos filtros. <Link href={base}>Quitar filtros</Link></p></div>
        ) : (
          <div className="mosaic-wrap">
            <ul className="mosaic">
              {items.map((i) => (
                <li key={i.cycleId}>
                  <Link className={`tile ${sizeOf(i.mean)}`} style={{ ["--pc" as string]: i.pickerColor, ["--pon" as string]: inkOn(i.pickerColor) }} href={`/g/${slug}/archive/${i.cycleId}`} aria-label={`${i.title}, ${i.artist}${i.mean !== null ? `, media ${i.mean.toFixed(1)}` : ""}, lo trajo ${i.pickerName}`}>
                    {i.coverUrl /* eslint-disable-next-line @next/next/no-img-element */ ? <img src={i.coverUrl} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className="tile-ph" aria-hidden="true" style={{ background: i.pickerColor }} />}
                    {i.mean !== null && <span className="tab">{i.mean.toFixed(1)}</span>}
                    <span className="meta">
                      <span className="t">{i.title}</span>
                      <span className="by">Lo trajo {i.pickerName}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        {all.length > 0 && (
          <details className="filters-box" open={Boolean(q.artist || q.genre || q.year)}>
            <summary>Buscar por artista, género o año</summary>
            <form method="get" className="filters" aria-label="Filtros" style={{ marginTop: 8 }}>
              {picker && <input type="hidden" name="picker" value={picker} />}
              <div><label htmlFor="artist">Artista</label><input id="artist" name="artist" type="search" defaultValue={q.artist} /></div>
              <div><label htmlFor="genre">Género</label><select id="genre" name="genre" defaultValue={q.genre ?? ""}><option value="">Todos</option>{genres.map((g) => <option key={g}>{g}</option>)}</select></div>
              <div><label htmlFor="year">Año</label><select id="year" name="year" defaultValue={q.year ?? ""}><option value="">Todos</option>{years.map((y) => <option key={y}>{y}</option>)}</select></div>
              <div><label htmlFor="sort">Orden</label><select id="sort" name="sort" defaultValue={sort}><option value="recent">Más recientes</option><option value="rating">Mejor nota media</option></select></div>
              <button className="btn" type="submit">Aplicar</button>
            </form>
          </details>
        )}
        {all.length > 0 && <Link className="link-more" href={`/g/${slug}/stats`}>Cómo puntúa cada uno{groupMean !== null ? ` (media del grupo ${groupMean.toFixed(1)})` : ""}</Link>}
      </main>
    </div>
  );
}
