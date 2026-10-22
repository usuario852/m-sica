import { visibleCycleSql } from "@/lib/domain/visibility";
import Link from "next/link";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { aiConfig, aiEnabled, usageSummary } from "@/lib/ai/budget";
import { after } from "next/server";
import { chatHistory, getRecs, getSummary, getTrivia, aiInBackground, aiFailure, albumTrivia, summarize, recommend } from "@/lib/ai/oido";
import AutoRefresh from "@/components/AutoRefresh";
import { Cover, Flash } from "@/components/ui";
import TopBar from "@/components/TopBar";
import ScreenTint from "@/components/ScreenTint";
import SafeImg from "@/components/SafeImg";
import { plain } from "@/lib/text";
import PendingButton from "@/components/PendingButton";
import { oidoAskAction, oidoRecsAction } from "@/app/actions";
import Trivia from "@/components/Trivia";
import WhoWrote from "@/components/WhoWrote";
import { duel, monthAwards, revealedRows, whoWrote, guessQs, hiloAlbums, pairAffinities } from "@/lib/domain/games";
import GamesHub from "@/components/GamesHub";
import { clubYear } from "@/lib/domain/clubYear";
import AnnualWrapped from "@/components/AnnualWrapped";
import { listMembers } from "@/lib/domain/groups";
import DuelShareButton from "@/components/DuelShareButton";

export const metadata = { title: "Oído" };
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export default async function AiPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug } = await params;
  const q = await searchParams;
  const { user, ctx } = await requireGroup(slug);
  const db = await getDb();
  const cfg = aiConfig();
  const u = await usageSummary(db, cfg);
  const on = aiEnabled();
  const tab = q.tab === "chat" || q.tab === "rec" || q.tab === "play" ? q.tab : q.tab === "sum" ? "sum" : "play";
  const revealed = await db.query<any>(
    `SELECT c.id, c.ordinal, a.title, a.artist, a.cover_url FROM cycles c JOIN albums a ON a.id=c.album_id WHERE c.group_id=$1 AND ${visibleCycleSql("c", "$2")} ORDER BY c.revealed_at DESC LIMIT 12`,
    [ctx.groupId, user.id],
  );
  const cur = revealed.find((r: any) => r.id === q.c) ?? revealed[0];
  const summary = tab === "sum" && cur ? await getSummary(db, cur.id) : null;
  const colors = cur ? new Map((await db.query<any>(`SELECT u.display_name, u.avatar_color FROM reviews r JOIN users u ON u.id=r.user_id WHERE r.cycle_id=$1`, [cur.id])).map((x: any) => [x.display_name, x.avatar_color])) : new Map();
  const chat = tab === "chat" ? await chatHistory(db, user.id, ctx.groupId) : [];
  const recs = tab === "rec" ? await getRecs(db, user.id, ctx.groupId) : null;
  const tabs: [string, string][] = [["play", "Juegos"], ["sum", "Resumen"], ["chat", "Pregunta"], ["rec", "Ideas"]];
  const rows = tab === "play" ? await revealedRows(db, user.id, ctx.groupId) : [];
  const awards = tab === "play" ? monthAwards(rows) : null;
  const affinities = tab === "play" ? pairAffinities(rows) : [];
  const annual = tab === "play" ? clubYear(rows, Number(q.year) >= 2000 && Number(q.year) <= 2100 ? Number(q.year) : new Date().getFullYear()) : null;
  const members = tab === "play" ? await listMembers(db, ctx.groupId) : [];
  const da = members.find((m) => m.user_id === q.a)?.user_id ?? members[0]?.user_id;
  const dbb = members.find((m) => m.user_id === q.b && m.user_id !== da)?.user_id ?? members.find((m) => m.user_id !== da)?.user_id;
  const du = tab === "play" && da && dbb ? duel(rows, da, dbb) : null;
  let randA = da;
  let randB = dbb;
  if (members.length >= 2) {
    const idxA = Math.floor(Math.random() * members.length);
    let idxB = Math.floor(Math.random() * (members.length - 1));
    if (idxB >= idxA) idxB++;
    randA = members[idxA].user_id;
    randB = members[idxB].user_id;
  }
  const who = tab === "play" ? whoWrote(rows, 6) : [];
  const triviaAlbum = tab === "play" ? (await db.query<any>(`SELECT a.id, a.title FROM cycles c JOIN albums a ON a.id=c.album_id WHERE c.group_id=$1 ORDER BY c.ordinal DESC LIMIT 1`, [ctx.groupId]))[0] : null;
  const trivia = triviaAlbum ? await getTrivia(db, triviaAlbum.id) : null;
  // Oído trabaja solo: lo que falta se arma en segundo plano y la pantalla se actualiza cuando aparece.
  const bg = (key: string, fn: () => Promise<unknown>) => after(() => aiInBackground(db, ctx.groupId, key, fn));
  if (on && triviaAlbum && !trivia) bg(`trivia:${triviaAlbum.id}`, () => albumTrivia(db, user.id, triviaAlbum.id));
  if (on && tab === "sum" && cur && !summary) bg(`sum:${cur.id}`, () => summarize(db, user.id, cur.id));
  if (on && tab === "rec" && !recs) bg(`rec:${ctx.groupId}:${user.id}`, () => recommend(db, user.id, ctx.groupId));
  const fail = !on ? null : tab === "play" && triviaAlbum && !trivia ? await aiFailure(db, `trivia:${triviaAlbum.id}`) : tab === "sum" && cur && !summary ? await aiFailure(db, `sum:${cur.id}`) : tab === "rec" && !recs ? await aiFailure(db, `rec:${ctx.groupId}:${user.id}`) : null;
  const Waiting = ({ text }: { text: string }) => fail ? <p className="muted">{fail}</p> : <div className="oido-wait" aria-live="polite"><span className="dots3" aria-hidden="true"><i /><i /><i /></span><span>{text}</span><AutoRefresh /></div>;
  const f1 = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));
  const monthLabel = (k: string) => { const [y, m] = k.split("-").map(Number); return new Intl.DateTimeFormat("es-PE", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 15))); };

  return (
    <div className="ground-page oido">
      <ScreenTint color="#141219" />
      <div className="oido-glow" aria-hidden="true" />
      <main className="main stack" style={{ maxWidth: 720 }}>
        <TopBar slug={slug} me={{ name: user.displayName, color: user.avatarColor }} />
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-end", marginTop: 6 }}>
          <h1 className="display-m">Oído</h1>
          <span className="small muted" style={{ paddingBottom: 6 }}>La IA del club</span>
        </div>
        <nav className="seg" aria-label="Qué hace Oído">
          {tabs.map(([k, l]) => <Link key={k} href={`?tab=${k}`} aria-current={tab === k ? "page" : undefined} className="seg-link">{l}</Link>)}
        </nav>
        <Flash e={q.e} m={q.m} />
        {!on && <p className="panel flat">Oído todavía no está conectado. Falta poner la clave de OpenAI en Vercel, en la variable OPENAI_API_KEY. Lo demás funciona igual.</p>}

        {tab === "play" && (
          <div className="stack" style={{ gap: 30 }}>
            <GamesHub who={who} guess={guessQs(rows)} hilo={hiloAlbums(rows)} trivia={triviaAlbum ? (
              <div id="trivia" className="stack">
                <h2 className="section-h" style={{ marginTop: 0 }}>Trivia de {triviaAlbum.title}</h2>
                {trivia ? <Trivia qs={trivia} album={triviaAlbum.title} /> : on ? <Waiting text="Oído está armando seis preguntas con datos reales del disco." /> : null}
              </div>
            ) : <p>Cuando haya un disco esta semana, aquí aparece su trivia.</p>} />

            {annual && <section className="stack" aria-labelledby="g-year">
              <h2 id="g-year" className="section-h">El año del club · {annual.year}</h2>
              <AnnualWrapped data={annual} />
              <p className="small muted">Solo ciclos revelados y reseñas originales. No se utilizan notas secretas ni reevaluaciones.</p>
              <div className="panel flat stack-s">
                <strong>{annual.albums} discos · {annual.reviews} reseñas · {annual.members} voces</strong>
                {annual.top.length === 0 ? <p className="muted">Aún no hay discos revelados este año.</p> : <>
                  <h3>Los mejor valorados</h3>
                  {annual.top.map((a,i) => <div className="row" key={a.cycleId} style={{justifyContent:"space-between",gap:12}}><span>{i+1}. {a.title} — {a.artist}</span><strong>{a.mean.toFixed(1)} <small>({a.votes})</small></strong></div>)}
                  <h3>Los que más dividieron</h3>
                  {annual.divisive.map(a => <div className="row" key={a.cycleId} style={{justifyContent:"space-between",gap:12}}><span>{a.title}</span><span className="small">{a.spread.toFixed(1)} puntos de diferencia</span></div>)}
                </>}
              </div>
            </section>}
            <section className="stack" aria-labelledby="g-aff">
              <h2 id="g-aff" className="section-h">Afinidades del club</h2>
              <p className="small muted">Comparación de notas originales en al menos dos discos revelados. La afinidad no mide amistad ni gustos fuera del club.</p>
              {affinities.length === 0 ? <p className="muted">Se necesitan dos discos puntuados por las mismas dos personas.</p> : (
                <div className="stack-s">
                  {affinities.slice(0, 12).map((p) => (
                    <div className="panel flat stack-s" key={`${p.aId}:${p.bId}`}>
                      <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
                        <strong>{p.a} + {p.b}</strong><strong>{p.agreement}%</strong>
                      </div>
                      <div role="meter" aria-label={`Afinidad de ${p.a} y ${p.b}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.agreement} style={{ height: 7, borderRadius: 9, background: "var(--line, #45404a)", overflow: "hidden" }}>
                        <div style={{ width: `${p.agreement}%`, height: "100%", background: "currentColor", borderRadius: 9 }} />
                      </div>
                      <span className="small muted">{p.shared} discos compartidos · diferencia media de {p.meanGap.toFixed(1)} puntos</span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="stack" aria-labelledby="g-aw">
              <h2 id="g-aw" className="section-h">Premios de {awards ? monthLabel(awards.month) : "este mes"}</h2>
              {!awards || awards.awards.length === 0 ? <p className="muted">Aparecen cuando haya al menos un disco revelado con notas de dos personas.</p> : (
                <div className="awards">
                  {awards.awards.map((a) => (
                    <div key={a.title} className="award" style={{ ["--ac" as string]: a.color }}>
                      <span className="small" style={{ fontWeight: 700 }}>{a.title}</span>
                      <strong style={{ fontSize: "1.6rem", letterSpacing: "-0.03em" }}>{a.who}</strong>
                      <span className="small">{a.detail}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="stack" aria-labelledby="g-du">
              <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}>
                <h2 id="g-du" className="section-h" style={{ margin: 0 }}>Duelo de gustos</h2>
                {members.length >= 2 && (
                  <Link
                    href={`?tab=play&a=${randA}&b=${randB}`}
                    className="btn ghost small"
                    style={{ fontSize: "0.82rem", padding: "4px 10px", display: "inline-flex", alignItems: "center", gap: 6 }}
                  >
                    🎲 Duelo sorpresa
                  </Link>
                )}
              </div>
              {members.length >= 2 && (
                <form method="get" className="row" style={{ alignItems: "end" }}>
                  <input type="hidden" name="tab" value="play" />
                  <div style={{ flex: "1 1 120px" }}><label htmlFor="da">Uno</label><select id="da" name="a" defaultValue={da}>{members.map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select></div>
                  <div style={{ flex: "1 1 120px" }}><label htmlFor="db">Contra</label><select id="db" name="b" defaultValue={dbb}>{members.map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select></div>
                  <button className="btn" type="submit">Comparar</button>
                </form>
              )}
              {!du || du.shared === 0 ? <p className="muted">Todavía no tienen discos en común revelados.</p> : (
                <div className="stack-s duel">
                  <p style={{ fontSize: "1.2rem", fontWeight: 600 }}>{du.a} y {du.b} comparten {du.shared} {du.shared === 1 ? "disco" : "discos"}; se separan {du.avgGap !== null ? f1(du.avgGap) : "–"} puntos de media.</p>
                  {du.clash && du.clash.ra !== du.clash.rb && (
                    <div className="panel flat stack-s">
                      <p style={{ fontWeight: 700 }}>Donde más chocaron: {du.clash.title}</p>
                      <p><strong>{du.a}, {f1(du.clash.ra)}:</strong> “{du.clash.qa}”</p>
                      <p><strong>{du.b}, {f1(du.clash.rb)}:</strong> “{du.clash.qb}”</p>
                    </div>
                  )}
                  {du.closest && <p className="small">Donde más coincidieron: {du.closest.title} ({f1(du.closest.ra)} y {f1(du.closest.rb)}).</p>}
                  <DuelShareButton
                    aName={du.a}
                    bName={du.b}
                    shared={du.shared}
                    avgGap={du.avgGap}
                    clash={du.clash}
                    closest={du.closest}
                  />
                </div>
              )}
            </section>

            <p className="small muted">Todo esto se calcula con las notas y reseñas ya reveladas; las frases son textuales.</p>
          </div>
        )}

        {tab === "sum" && (!cur ? (
          <p className="muted" style={{ fontSize: "1.1rem" }}>Cuando se revele el primer álbum, aquí Oído resume lo que dijeron.</p>
        ) : (
          <section className="stack">
            {revealed.length > 1 && (
              <div className="chips" aria-label="Elegir álbum">
                {revealed.map((r: any) => <Link key={r.id} href={`?tab=sum&c=${r.id}`} aria-current={r.id === cur.id ? "true" : undefined}>{r.title}</Link>)}
              </div>
            )}
            <div className="row" style={{ flexWrap: "nowrap", gap: 12, alignItems: "center" }}>
              <div style={{ width: 64, height: 64, borderRadius: 12, overflow: "hidden", flexShrink: 0 }}>
                <Cover url={cur.cover_url} title={cur.title} />
              </div>
              <div><p style={{ fontWeight: 800, fontSize: "1.3rem", letterSpacing: "-0.02em", margin: 0 }}>{cur.title}</p><p className="small muted" style={{ margin: "2px 0 0" }}>{cur.artist}, ciclo {cur.ordinal}</p></div>
            </div>
            {summary ? (
              <>
                <p className="oido-text rise">{plain(summary.text)}</p>
                {summary.cites.length > 0 && (
                  <div className="stack-s">
                    <p className="small muted" style={{ fontWeight: 700 }}>Citas textuales</p>
                    {summary.cites.map((c, i) => (
                      <blockquote key={i} className="cite" style={{ ["--cc" as string]: colors.get(c.name) ?? "#f4f4f2" }}><b>{c.name}, {fmt(c.rating)}:</b> “{c.quote}”</blockquote>
                    ))}
                  </div>
                )}
                <p className="small muted">Resumen escrito por IA a partir de las reseñas reveladas. Las citas se comprueban palabra por palabra contra cada reseña; si no coinciden, no salen.</p>
              </>
            ) : on ? <Waiting text="Oído está leyendo las reseñas." /> : null}
          </section>
        ))}

        {tab === "chat" && (
          <section className="stack">
            <div className="chat" aria-live="polite">
              {chat.length === 0 && <p className="muted">Pregunta lo que quieras de música: del archivo del club, de un artista, de un género o de lo que salió esta semana. Si hace falta, Oído busca en internet y dice de dónde lo sacó.</p>}
              {chat.map((m, i) => (
                <div key={i} className={`bubble ${m.role}`}>
                  {m.text}
                  {m.albums && m.albums.length > 0 && <span className="small" style={{ display: "block", marginTop: 6, opacity: 0.8 }}>Del archivo: {m.albums.join(", ")}</span>}
                  {m.sources && m.sources.length > 0 && (
                    <span className="bubble-src">{m.sources.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a>)}</span>
                  )}
                </div>
              ))}
            </div>
            {on && (
              <>
                <div className="row" style={{ gap: 8 }}>
                  {["¿Quién es el más duro?", "¿Qué disco nuevo nos gustaría?", "Cuéntame algo del disco de esta semana"].map((s) => (
                    <form key={s} action={oidoAskAction.bind(null, slug)}><input type="hidden" name="q" value={s} /><PendingButton className="btn ghost small" pendingText="Pensando">{s}</PendingButton></form>
                  ))}
                </div>
                <form action={oidoAskAction.bind(null, slug)} className="ask">
                  <label htmlFor="ask-q" className="sr">Pregúntale a Oído</label>
                  <input id="ask-q" name="q" type="text" maxLength={300} placeholder="Pregunta lo que quieras de música" required minLength={3} />
                  <PendingButton className="btn round" pendingText="" ariaLabel="Enviar"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg></PendingButton>
                </form>
              </>
            )}
          </section>
        )}

        {tab === "rec" && (
          <section className="stack">
            <p style={{ fontWeight: 600 }}>Ideas para tu próximo turno, armadas con lo que el grupo ya puntuó. Cada una se comprueba en Deezer y ninguna está en el archivo.</p>
            {recs?.recs.map((r, i) => (
              <div key={i} className="rec rise" style={{ animationDelay: `${i * 80}ms` }}>
                {r.cover /* eslint-disable-next-line @next/next/no-img-element */ ? (
                  <img
                    src={r.cover}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = `/api/cover/${encodeURIComponent(r.title)}`;
                    }}
                  />
                ) : (
                  <span className="hit-ph" />
                )}
                <div className="stack-s" style={{ minWidth: 0, gap: 4 }}>
                  <strong style={{ fontSize: "1.1rem", letterSpacing: "-0.02em" }}>{r.title}</strong>
                  <span className="small muted">{r.artist}{r.year ? `, ${r.year}` : ""}. {r.kind === "explorar" ? "Para explorar" : "Va con el grupo"}</span>
                  <span className="small">{r.why}</span>
                </div>
              </div>
            ))}
            {recs && recs.recs.length === 0 && <p>Esta vez no encontré ideas que pudiera comprobar.</p>}
            {!recs && on && <Waiting text="Oído está buscando ideas y comprobándolas en Deezer." />}
            {on && recs && <form action={oidoRecsAction.bind(null, slug)}><PendingButton className="btn ghost" pendingText="Oído está pensando">Otras ideas</PendingButton></form>}
          </section>
        )}

        {tab === "chat" && <p className="small muted num" style={{ marginTop: 10 }}>Este mes: USD {u.spent.toFixed(2)} de {u.budget.toFixed(2)}. Si se llega al tope, Oído se apaga hasta el 1.</p>}
      </main>
    </div>
  );
}
