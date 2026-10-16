import { getDb } from "@/lib/db";
import { requireGroup } from "@/lib/session";
import { aiConfig, aiEnabled, usageSummary } from "@/lib/ai/budget";

export const metadata = { title: "IA" };

export default async function AiPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await requireGroup(slug);
  const cfg = aiConfig();
  const u = await usageSummary(await getDb(), cfg);
  const on = aiEnabled();
  return (
    <main className="main" data-slug={slug}>
      <div className="stack" style={{ maxWidth: 720 }}>
        <h1>Asistente de IA</h1>
        <div className="card stack">
          <p><span className="chip">{on ? "Clave configurada" : "IA desactivada"}</span></p>
          <p>
            {on
              ? "La clave del proveedor está configurada en el servidor, pero las funciones de IA (resumen, chat con memoria y recomendaciones) todavía no están construidas en esta versión."
              : "No hay clave de proveedor configurada y las funciones de IA (resumen, chat con memoria y recomendaciones) todavía no están construidas en esta versión."}
          </p>
          <p className="muted">Todo lo demás funciona sin IA: reseñas, revelación, archivo y estadísticas. El resumen de Four Perspectives es hoy un cálculo estadístico, rotulado como tal.</p>
        </div>
        <div className="card stack-s" aria-labelledby="pres">
          <h2 id="pres">Presupuesto del mes ({u.month})</h2>
          <p className="num">Gastado o reservado: <strong>USD {u.spent.toFixed(4)}</strong> de USD {u.budget.toFixed(2)} · {u.calls} llamadas · disponible hasta el corte: USD {u.remaining.toFixed(4)}</p>
          <p className="hint">El corte es interno y atómico (reserva antes de cada llamada, límite diario por persona de USD {cfg.dailyUserCapUsd.toFixed(2)}). No sustituye los topes de gasto del propio proveedor: configúralos también allí. Modelo previsto: {cfg.model}, sujeto a que tu cuenta lo tenga habilitado y a verificar sus tarifas vigentes.</p>
        </div>
      </div>
    </main>
  );
}
