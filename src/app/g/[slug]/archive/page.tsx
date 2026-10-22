import Link from "next/link";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { listArchive } from "@/lib/domain/archive";
import { listMembers } from "@/lib/domain/groups";
import { records } from "@/lib/domain/insights";
import TopBar from "@/components/TopBar";
import Disc from "@/components/Disc";
import ArchivePodium from "@/components/ArchivePodium";
import { personVars, inkOn } from "@/lib/people";
import { Cover } from "@/components/ui";

export const metadata = { title: "Archivo" };

type Q = Record<string, string | undefined>;

export default async function Archive({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Q> }) {
  const { slug } = await params;
  const q = await searchParams;
  const { user, ctx } = await requireGroup(slug);
  const db = await getDb();
  const year = q.year ? parseInt(q.year, 10) : undefined;
  const sort = q.sort === "rating" || q.view === "rank" ? "rating" : "recent";
  const all = await listArchive(db, user.id, ctx.groupId, { sort });
  const pickerMap = new Map(all.map((i) => [i.pickerId, { name: i.pickerName, color: i.pickerColor }]));
  const pickers = [...pickerMap.entries()].map(([id, v]) => [id, v.name, v.color] as const).sort((a, b) => a[1].localeCompare(b[1], "es"));
  const members = await listMembers(db, ctx.groupId);
  const next = (await db.query<any>(`SELECT c.target_at FROM cycles c WHERE c.group_id=$1 AND c.status<>'revealed'`, [ctx.groupId]))[0];
  const picker = pickers.some(([id]) => id === q.picker) ? q.picker : undefined;
  const items = await listArchive(db, user.id, ctx.groupId, { genre: q.genre || undefined, artist: q.artist || undefined, year: Number.isFinite(year) ? year : undefined, picker, sort });
  const genres = [...new Set(all.flatMap((i) => i.genres))].sort();
  const years = [...new Set(all.map((i) => i.year).filter(Boolean) as number[])].sort((a, b) => b - a);
  const rec = all.length >= 2 ? await records(db, user.id, ctx.groupId) : null;
  const f1 = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));
  const base = `/g/${slug}/archive`;
  const keep = (extra: Q) => {
    const p = new URLSearchParams();
    for (const k of ["artist", "genre", "year", "sort", "view", "picker"]) if (q[k]) p.set(k, q[k] as string);
    for (const [k, v] of Object.entries(extra)) { if (v) p.set(k, v); else p.delete(k); }
    const s = p.toString();
    return s ? `${base}?${s}` : base;
  };
  const sizeOf = (mean: number | null) => (mean !== null && mean >= 8 ? "s3" : mean !== null && mean >= 7 ? "s2" : "s1");
  const sel = picker ? pickerMap.get(picker) : undefined;
  const view = q.view === "rank" ? "rank" : "month";
  const monthKey = (d: Date) => new Date(d.getTime() - 5 * 3600_000).toISOString().slice(0, 7);
  const monthName = (k: string) => { const [y, m] = k.split("-").map(Number); const t = new Intl.DateTimeFormat("es-PE", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 15))); return t.charAt(0).toUpperCase() + t.slice(1); };
  const months = [...items.reduce((acc, i) => { const k = monthKey(i.revealedAt); (acc.get(k) ?? acc.set(k, []).get(k)!).push(i); return acc; }, new Map<string, typeof items>())]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([k, list]) => ({ k, list: [...list].sort((a, b) => (b.mean ?? -1) - (a.mean ?? -1)) }));
  return (
    <div className={`ground-page grain ${sel ? "ground" : ""}`} style={sel ? personVars(sel.color) : undefined}>
      <main className="main stack">
        <TopBar slug={slug} me={{ name: user.displayName, color: user.avatarColor }} />
        <div>
          <h1 className="display-m" style={{ marginTop: 10 }}>Archivo</h1>
          {all.length > 0 && (
            <div className="row" style={{ gap: 8, flexWrap: "wrap", marginTop: 8 }}>
              <span className="band-chip" style={{ background: "rgba(255, 255, 255, 0.08)", fontWeight: 700 }}>
                💿 {all.length} {all.length === 1 ? "álbum revelado" : "álbumes revelados"}
              </span>
              {(() => {
                const ratings = all.map((i) => i.mean).filter((x): x is number => typeof x === "number");
                const avg = ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : null;
                return avg !== null ? (
                  <span className="band-chip" style={{ background: "rgba(255, 255, 255, 0.08)", fontWeight: 700 }}>
                    ★ {avg.toFixed(1)} media histórica
                  </span>
                ) : null;
              })()}
              {sel && (
                <span className="band-chip" style={{ background: sel.color, color: inkOn(sel.color), fontWeight: 800 }}>
                  Elegidos por {sel.name}
                </span>
              )}
            </div>
          )}
        </div>
        <Link href={`/g/${slug}/perfiles`} className="btn ghost" style={{ alignSelf: "flex-start" }}>Explorar perfiles musicales ↗</Link>
        {all.length > 0 && (
          <>
            <nav className="seg" aria-label="Cómo ver el archivo">
              <Link className="seg-link" href={keep({ view: undefined, picker })} aria-current={view === "month" ? "page" : undefined}>📅 Por mes</Link>
              <Link className="seg-link" href={keep({ view: "rank", picker })} aria-current={view === "rank" ? "page" : undefined}>🏆 Salón de la Fama</Link>
            </nav>
            <form method="get" className="row" style={{ gap: 8, alignItems: "center", marginTop: 4 }} aria-label="Búsqueda rápida">
              {picker && <input type="hidden" name="picker" value={picker} />}
              {view === "rank" && <input type="hidden" name="view" value="rank" />}
              <input
                name="artist"
                type="search"
                placeholder="Buscar artista o disco..."
                defaultValue={q.artist ?? ""}
                style={{
                  flex: "1 1 auto",
                  padding: "9px 14px",
                  borderRadius: 12,
                  background: "rgba(255,255,255,0.06)",
                  border: "1px solid rgba(255,255,255,0.14)",
                  color: "inherit",
                  fontSize: "0.95rem",
                }}
              />
              <button type="submit" className="btn small" style={{ fontWeight: 700 }}>Buscar</button>
              {q.artist && (
                <Link href={keep({ artist: undefined })} className="btn ghost small" style={{ padding: "8px 12px" }}>
                  ✕ Limpiar
                </Link>
              )}
            </form>
          </>
        )}
        {rec && !picker && (rec.pickers.length > 1 || rec.divided || rec.soul) && (
          <section className="recs" aria-label="Récords">
            {rec.pickers.length > 1 && (
              <div className="rec-card" style={{ ["--rc" as string]: rec.pickers[0].color, ["--ron" as string]: inkOn(rec.pickers[0].color) }}>
                <p className="rec-k">Trae los mejores discos</p>
                <p className="rec-big">{rec.pickers[0].name}</p>
                <ol className="rec-list">{rec.pickers.map((p) => <li key={p.name}><i style={{ background: p.color }} />{p.name}<b>{f1(p.mean)}</b><span>{p.albums} {p.albums === 1 ? "disco" : "discos"}</span></li>)}</ol>
              </div>
            )}
            {rec.divided && (
              <Link className="rec-card dark" href={`/g/${slug}/archive/${rec.divided.cycleId}`}>
                <p className="rec-k">El que más los dividió</p>
                <p className="rec-big">{rec.divided.title}</p>
                <p className="rec-sub">Notas de {f1(rec.divided.min)} a {f1(rec.divided.max)}.</p>
                {rec.consensus && <p className="rec-sub2">El de más consenso: <b>{rec.consensus.title}</b> ({rec.consensus.min === rec.consensus.max ? `todos ${f1(rec.consensus.min)}` : `de ${f1(rec.consensus.min)} a ${f1(rec.consensus.max)}`}).</p>}
              </Link>
            )}
            {rec.soul?.best && (
              <div className="rec-card" style={{ ["--rc" as string]: rec.soul.best.color, ["--ron" as string]: inkOn(rec.soul.best.color) }}>
                <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                  <p className="rec-k" style={{ margin: 0 }}>Tu alma gemela musical</p>
                  <Link
                    href={`/g/${slug}/ai?tab=play&a=${user.id}&b=${rec.soul.best.userId}`}
                    className="small"
                    style={{
                      textDecoration: "none",
                      color: "inherit",
                      background: "rgba(0,0,0,0.18)",
                      padding: "2px 8px",
                      borderRadius: 10,
                      fontWeight: 700,
                      fontSize: "0.75rem",
                    }}
                  >
                    ⚔️ Ver Duelo
                  </Link>
                </div>
                <p className="rec-big">{rec.soul.best.name}</p>
                <p className="rec-sub">{rec.soul.best.match}% de coincidencia en {rec.soul.best.shared} discos.</p>
                {rec.soul.worst && (
                  <p className="rec-sub2">
                    Con quien menos: <b>{rec.soul.worst.name}</b> ({rec.soul.worst.match}%).{" "}
                    <Link
                      href={`/g/${slug}/ai?tab=play&a=${user.id}&b=${rec.soul.worst.userId}`}
                      style={{ textDecoration: "underline", color: "inherit", fontWeight: 700 }}
                    >
                      Duelo ⚔️
                    </Link>
                  </p>
                )}
                {rec.soul.all && rec.soul.all.length > 2 && (
                  <details style={{ marginTop: 8 }}>
                    <summary style={{ cursor: "pointer", fontSize: "0.82rem", fontWeight: 700, opacity: 0.9 }}>
                      Ver afinidad con todo el grupo ({rec.soul.all.length})
                    </summary>
                    <ol className="rec-list" style={{ marginTop: 6, listStyle: "none", padding: 0 }}>
                      {rec.soul.all.map((m) => (
                        <li key={m.userId} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "3px 0" }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                            <i style={{ background: m.color, width: 10, height: 10, borderRadius: "50%", flexShrink: 0, display: "inline-block" }} />
                            <strong style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.name}</strong>
                          </span>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                            <b style={{ fontSize: "0.95rem" }}>{m.match}%</b>
                            <Link
                              href={`/g/${slug}/ai?tab=play&a=${user.id}&b=${m.userId}`}
                              className="small"
                              style={{
                                color: "inherit",
                                background: "rgba(0,0,0,0.18)",
                                padding: "2px 6px",
                                borderRadius: 8,
                                fontSize: "0.72rem",
                                textDecoration: "none",
                                fontWeight: 700,
                              }}
                            >
                              Duelo ⚔️
                            </Link>
                          </span>
                        </li>
                      ))}
                    </ol>
                  </details>
                )}
              </div>
            )}
          </section>
        )}
        {pickers.length > 1 && (
          <nav className="chips" aria-label="Filtrar por quién lo trajo">
            <Link href={keep({ picker: undefined })} aria-current={!picker ? "true" : undefined}>Todos</Link>
            {pickers.map(([id, name, color]) => <Link key={id} href={keep({ picker: id })} aria-current={picker === id ? "true" : undefined}><i style={{ background: color }} />{name}</Link>)}
          </nav>
        )}
        {genres.length > 1 && (
          <nav className="chips" aria-label="Filtrar por estilo o género" style={{ marginTop: 2 }}>
            <Link href={keep({ genre: undefined })} aria-current={!q.genre ? "true" : undefined}>Todos los géneros</Link>
            {genres.map((g) => (
              <Link key={g} href={keep({ genre: g })} aria-current={q.genre === g ? "true" : undefined}>
                {g}
              </Link>
            ))}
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
          <div
            className="panel flat stack-s"
            style={{
              padding: "36px 20px",
              textAlign: "center",
              borderRadius: 16,
              background: "rgba(255, 255, 255, 0.03)",
              border: "1px dashed rgba(255, 255, 255, 0.14)",
              alignItems: "center",
            }}
          >
            <span style={{ fontSize: "2.4rem", lineHeight: 1 }} aria-hidden="true">🔍</span>
            <h3 style={{ fontSize: "1.2rem", fontWeight: 700, margin: "6px 0 0" }}>
              No encontramos ningún álbum con esos filtros
            </h3>
            <p className="small muted" style={{ maxWidth: 360, margin: "2px 0 12px" }}>
              {q.artist ? `No hay resultados para «${q.artist}». Prueba buscando solo por nombre de artista o disco.` : "Prueba restableciendo los filtros para ver todo el archivo."}
            </p>
            <Link href={base} className="btn small" style={{ fontWeight: 700 }}>
              Ver todos los álbumes
            </Link>
          </div>
        ) : view === "month" ? (
          <div className="stack" style={{ gap: 28 }}>
            {months.map(({ k, list }) => {
              const top = list[0];
              const rest = list.slice(1);
              return (
                <section key={k} className="stack" aria-labelledby={`m-${k}`}>
                  <h2 id={`m-${k}`} style={{ fontSize: "1.6rem", letterSpacing: "-0.035em" }}>{monthName(k)}</h2>
                  <Link href={`/g/${slug}/archive/${top.cycleId}`} className="month-top" style={{ ["--pc" as string]: top.pickerColor, ["--pon" as string]: inkOn(top.pickerColor) }}>
                    <div style={{ width: "100%", aspectRatio: "1/1", borderRadius: 20, overflow: "hidden" }}>
                      <Cover url={top.coverUrl} title={top.title} />
                    </div>
                    <span className="month-top-info">
                      <span className="pill" style={{ background: "var(--pc)", color: "var(--pon)" }}>Álbum del mes</span>
                      <strong style={{ fontSize: "1.4rem", letterSpacing: "-0.03em", lineHeight: 1.05 }}>{top.title}</strong>
                      <span className="small">{top.artist}. Lo trajo {top.pickerName}</span>
                      {top.mean !== null && <span className="big-num" style={{ fontSize: "3.2rem" }}>{top.mean.toFixed(1)}</span>}
                    </span>
                  </Link>
                  {rest.length > 0 && (
                    <ol className="month-rest">
                      {rest.map((i, n) => (
                        <li key={i.cycleId}>
                          <Link href={`/g/${slug}/archive/${i.cycleId}`} className="month-row">
                            <span className="small" style={{ width: 22, fontWeight: 700 }}>{n + 2}</span>
                            <div style={{ width: 52, height: 52, borderRadius: 12, overflow: "hidden", flexShrink: 0 }}>
                              <Cover url={i.coverUrl} title={i.title} />
                            </div>
                            <span className="grow" style={{ minWidth: 0 }}><strong style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{i.title}</strong><span className="small">Lo trajo {i.pickerName}</span></span>
                            {i.mean !== null && <span className="tab-inline" style={{ background: i.pickerColor, color: inkOn(i.pickerColor) }}>{i.mean.toFixed(1)}</span>}
                          </Link>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              );
            })}
          </div>
        ) : (
          <ArchivePodium slug={slug} items={items} />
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
              <div className="row" style={{ gap: 8, marginTop: 4, flexWrap: "wrap" }}>
                <button className="btn" type="submit">Aplicar</button>
                {(q.artist || q.genre || q.year) && (
                  <Link href={keep({ artist: undefined, genre: undefined, year: undefined })} className="btn ghost">
                    ✕ Restablecer filtros
                  </Link>
                )}
              </div>
            </form>
          </details>
        )}
      </main>
    </div>
  );
}
