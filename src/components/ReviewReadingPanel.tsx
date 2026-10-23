import type { ReviewReading } from "@/lib/ai/reviewReadingCore";
import { personVars } from "@/lib/people";
import { generateReviewReadingAction } from "@/app/actions";

export default function ReviewReadingPanel({ slug, cycleId, data, enabled }: { slug: string; cycleId: string; data: ReviewReading | null; enabled: boolean }) {
  return (
    <section id="entre-lineas" className="stack" aria-labelledby="entre-lineas-title" style={{ marginTop: 16 }}>
      <div className="stack-s">
        <p className="small muted" style={{ fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase" }}>El Rajao · El club después de la rajada</p>
        <h2 className="display-m" id="entre-lineas-title" style={{ fontSize: "clamp(1.8rem,6vw,2.9rem)" }}>Entre líneas</h2>
        <p className="small">Lo que realmente argumentó cada integrante. Las interpretaciones son del Rajao; las citas son fragmentos literales de las reseñas originales. Nada de esto modifica las notas ni el promedio histórico.</p>
      </div>
      {!data ? (
        <div className="panel stack-s" style={{ borderRadius: 24 }}>
          <h3 style={{ fontSize: "1.2rem" }}>El disco ya se reveló. Ahora, a leerlo juntos.</h3>
          <p className="small">El Rajao puede encontrar ideas centrales, elogios, reservas y puntos de encuentro sin juzgar cómo escribe cada persona.</p>
          {enabled ? (
            <form action={generateReviewReadingAction.bind(null, slug, cycleId)}>
              <button type="submit" className="btn big">Analizar nuestras reseñas</button>
            </form>
          ) : (
            <p className="small muted">Se activará cuando añadas la clave de OpenAI al servidor. Las reseñas originales siguen disponibles abajo.</p>
          )}
        </div>
      ) : (
        <>
          <p className="small muted">{data.participants} {data.participants === 1 ? "reseña original analizada" : "reseñas originales analizadas"}. {data.scope === "por_secciones" ? "En este club numeroso, las coincidencias se compararon por secciones; no son conclusiones universales del grupo." : "Sin incluir reseñas llegadas después de la revelación."}</p>
          {data.partialExcerpts > 0 && <p className="small muted">En {data.partialExcerpts} reseña(s) extensa(s), El Rajao trabajó con extractos del inicio y el final; puedes leer los textos completos más abajo. No se presenta como un análisis exhaustivo de cada palabra.</p>}
          <div className="review-grid">
            {data.portraits.map((p) => (
              <article className="review-block stack-s" key={p.userId} style={personVars(p.color)}>
                <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
                  <h3 style={{ fontSize: "1.25rem" }}>{p.name}</h3>
                  <span className="big-num" style={{ fontSize: "2rem" }}>{p.rating.toLocaleString("es-PE", { maximumFractionDigits: 1 })}</span>
                </div>
                <div className="stack-s">
                  <p><strong>Su idea:</strong> {p.idea}</p>
                  {p.destaco && <p><strong>Lo que destacó:</strong> {p.destaco}</p>}
                  {p.cuestiono && <p><strong>Lo que cuestionó:</strong> {p.cuestiono}</p>}
                  {p.estilo && <p><strong>Cómo lo contó:</strong> {p.estilo}</p>}
                </div>
                {p.quote && <blockquote className="fp2-quote" style={{ margin: 0, whiteSpace: "pre-wrap" }}>“{p.quote}”</blockquote>}
              </article>
            ))}
          </div>
          {data.shared.length > 0 && (
            <div className="stack-s">
              <h3 style={{ fontSize: "1.45rem" }}>En algo coincidieron</h3>
              {data.shared.map((s, i) => (
                <div key={i} className="panel flat stack-s" style={{ borderRadius: 20 }}>
                  <p style={{ fontWeight: 700 }}>{s.theme}</p>
                  {s.evidence.map((e) => <blockquote key={e.userId} style={{ margin: 0, borderLeft: "3px solid var(--fg)", paddingLeft: 12 }}><strong>{e.name}:</strong> “{e.quote}”</blockquote>)}
                </div>
              ))}
            </div>
          )}
          {data.contrasts.length > 0 && (
            <div className="stack-s">
              <h3 style={{ fontSize: "1.45rem" }}>Donde chocaron las lecturas</h3>
              {data.contrasts.map((c, i) => (
                <div key={i} className="panel flat" style={{ borderRadius: 20 }}>
                  <p style={{ fontWeight: 700 }}>{c.question}</p>
                  <div className="stack-s" style={{ marginTop: 8 }}>{c.evidence.map((e) => <blockquote key={e.userId} style={{ margin: 0, borderLeft: "3px solid var(--fg)", paddingLeft: 12 }}><strong>{e.name}:</strong> “{e.quote}”</blockquote>)}</div>
                </div>
              ))}
            </div>
          )}
          <p className="small muted">Es una lectura asistida, no una evaluación de las personas. Si una cita no coincide literalmente con una reseña, no se muestra.</p>
        </>
      )}
    </section>
  );
}
