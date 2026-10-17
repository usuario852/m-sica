import Link from "next/link";
import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { aiConfig, aiEnabled, usageSummary } from "@/lib/ai/budget";
import { chatHistory, getRecs, getSummary } from "@/lib/ai/oido";
import { Flash } from "@/components/ui";
import TopBar from "@/components/TopBar";
import PendingButton from "@/components/PendingButton";
import { oidoAskAction, oidoRecsAction, oidoSummaryAction } from "@/app/actions";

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
  const tab = q.tab === "chat" || q.tab === "rec" ? q.tab : "sum";
  const revealed = await db.query<any>(
    `SELECT c.id, c.ordinal, a.title, a.artist, a.cover_url FROM cycles c JOIN albums a ON a.id=c.album_id WHERE c.group_id=$1 AND c.status='revealed' ORDER BY c.revealed_at DESC LIMIT 12`,
    [ctx.groupId],
  );
  const cur = revealed.find((r: any) => r.id === q.c) ?? revealed[0];
  const summary = tab === "sum" && cur ? await getSummary(db, cur.id) : null;
  const colors = cur ? new Map((await db.query<any>(`SELECT u.display_name, u.avatar_color FROM reviews r JOIN users u ON u.id=r.user_id WHERE r.cycle_id=$1`, [cur.id])).map((x: any) => [x.display_name, x.avatar_color])) : new Map();
  const chat = tab === "chat" ? await chatHistory(db, user.id, ctx.groupId) : [];
  const recs = tab === "rec" ? await getRecs(db, user.id, ctx.groupId) : null;
  const tabs: [string, string][] = [["sum", "Resumen"], ["chat", "Pregúntale"], ["rec", "Para tu turno"]];

  return (
    <div className="ground-page oido">
      <div className="oido-glow" aria-hidden="true" />
      <main className="main stack" style={{ maxWidth: 720 }}>
        <TopBar slug={slug} group={ctx.name} me={{ name: user.displayName, color: user.avatarColor }} />
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-end", marginTop: 6 }}>
          <h1 className="display-m">Oído</h1>
          <span className="small muted" style={{ paddingBottom: 6 }}>Escucha lo que escribieron</span>
        </div>
        <nav className="seg" aria-label="Qué hace Oído">
          {tabs.map(([k, l]) => <Link key={k} href={`?tab=${k}`} aria-current={tab === k ? "page" : undefined} className="seg-link">{l}</Link>)}
        </nav>
        <Flash e={q.e} m={q.m} />
        {!on && <p className="panel flat">Oído todavía no está conectado. Falta poner la clave de OpenAI en Vercel, en la variable OPENAI_API_KEY. Lo demás funciona igual.</p>}

        {tab === "sum" && (!cur ? (
          <p className="muted" style={{ fontSize: "1.1rem" }}>Cuando se revele el primer álbum, aquí Oído resume lo que dijeron.</p>
        ) : (
          <section className="stack">
            {revealed.length > 1 && (
              <div className="chips" aria-label="Elegir álbum">
                {revealed.map((r: any) => <Link key={r.id} href={`?tab=sum&c=${r.id}`} aria-current={r.id === cur.id ? "true" : undefined}>{r.title}</Link>)}
              </div>
            )}
            <div className="row" style={{ flexWrap: "nowrap" }}>
              {cur.cover_url /* eslint-disable-next-line @next/next/no-img-element */ ? <img src={cur.cover_url} alt="" width={64} height={64} style={{ borderRadius: 14, objectFit: "cover", width: 64, height: 64 }} referrerPolicy="no-referrer" /> : null}
              <div><p style={{ fontWeight: 800, fontSize: "1.3rem", letterSpacing: "-0.02em" }}>{cur.title}</p><p className="small muted">{cur.artist}, ciclo {cur.ordinal}</p></div>
            </div>
            {summary ? (
              <>
                <p className="oido-text rise">{summary.text}</p>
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
            ) : on ? (
              <form action={oidoSummaryAction.bind(null, slug, cur.id)}><PendingButton pendingText="Oído está leyendo">Resumir lo que dijeron</PendingButton></form>
            ) : null}
          </section>
        ))}

        {tab === "chat" && (
          <section className="stack">
            <div className="chat" aria-live="polite">
              {chat.length === 0 && <p className="muted">Pregunta por el archivo: quién es el más duro, qué géneros les gustan, en qué coinciden.</p>}
              {chat.map((m, i) => <div key={i} className={`bubble ${m.role}`}>{m.text}{m.albums && m.albums.length > 0 && <span className="small" style={{ display: "block", marginTop: 6, opacity: 0.8 }}>Del archivo: {m.albums.join(", ")}</span>}</div>)}
            </div>
            {on && (
              <>
                <div className="row" style={{ gap: 8 }}>
                  {["¿Quién es el más duro?", "¿En qué coincidimos?", "¿Qué género nos gusta más?"].map((s) => (
                    <form key={s} action={oidoAskAction.bind(null, slug)}><input type="hidden" name="q" value={s} /><PendingButton className="btn ghost small" pendingText="Pensando">{s}</PendingButton></form>
                  ))}
                </div>
                <form action={oidoAskAction.bind(null, slug)} className="ask">
                  <label htmlFor="ask-q" className="sr">Pregúntale a Oído</label>
                  <input id="ask-q" name="q" type="text" maxLength={300} placeholder="Pregunta sobre el archivo del grupo" required minLength={3} />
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
                {r.cover /* eslint-disable-next-line @next/next/no-img-element */ ? <img src={r.cover} alt="" referrerPolicy="no-referrer" /> : <span className="hit-ph" />}
                <div className="stack-s" style={{ minWidth: 0, gap: 4 }}>
                  <strong style={{ fontSize: "1.1rem", letterSpacing: "-0.02em" }}>{r.title}</strong>
                  <span className="small muted">{r.artist}{r.year ? `, ${r.year}` : ""}. {r.kind === "explorar" ? "Para explorar" : "Va con el grupo"}</span>
                  <span className="small">{r.why}</span>
                </div>
              </div>
            ))}
            {recs && recs.recs.length === 0 && <p>Esta vez no encontré ideas que pudiera comprobar. Prueba de nuevo.</p>}
            {on && <form action={oidoRecsAction.bind(null, slug)}><PendingButton pendingText="Oído está pensando">{recs ? "Darme otras ideas" : "Darme ideas"}</PendingButton></form>}
          </section>
        )}

        <p className="small muted num" style={{ marginTop: 10 }}>Este mes: USD {u.spent.toFixed(2)} de {u.budget.toFixed(2)}. Si se llega al tope, Oído se apaga hasta el 1.</p>
      </main>
    </div>
  );
}
