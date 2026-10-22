import Link from "next/link";
import { redirect } from "next/navigation";
import { createGroupAction, joinGroupAction, logoutAction } from "../actions";
import { Flash } from "@/components/ui";
import PendingButton from "@/components/PendingButton";
import ConfirmButton from "@/components/ConfirmButton";
import { requireUser } from "@/lib/session";
import { getDb } from "@/lib/db";
import { myGroups } from "@/lib/domain/groups";

export const metadata = { title: "Tu grupo" };

export default async function Onboarding({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const user = await requireUser();
  const groups = await myGroups(await getDb(), user.id);
  const active = groups.filter((g) => g.status === "active");
  if (active.length === 1 && !q.m && !q.e && !q.code) redirect(`/g/${active[0].slug}`);
  const pending = groups.filter((g) => g.status === "pending");
  const former = groups.filter((g) => g.status === "left");
  return (
    <main className="auth">
      <div className="stack" style={{ width: "min(100%, 520px)" }}>
        <div>
          <p className="brand">mus<b>i</b>ca</p>
          <h1 style={{ fontSize: "1.8rem", marginTop: 8 }}>Hola, {user.displayName}</h1>
          <p className="muted" style={{ marginTop: 6 }}>Crea un grupo nuevo o únete con el código que te dio el propietario.</p>
        </div>
        <Flash e={q.e} m={q.m} />
        {active.length > 0 && (
          <div className="card stack-s">
            <h3>Tus grupos</h3>
            {active.map((g) => (
              <Link key={g.slug} href={`/g/${g.slug}`} className="btn ghost">{g.name}</Link>
            ))}
          </div>
        )}
        {former.length > 0 && (
          <section className="card stack-s" aria-label="Archivos de grupos anteriores">
            <h3>Grupos anteriores</h3>
            <p className="muted small">Puedes consultar el historial que se reveló antes de tu salida. Ya no puedes participar ni ver ciclos nuevos.</p>
            {former.map((g) => <Link key={g.slug} href={`/history/${g.slug}`} className="btn ghost">Archivo de {g.name}</Link>)}
          </section>
        )}
        {pending.length > 0 && (
          <div className="card">
            <h3>Solicitudes pendientes</h3>
            <p className="muted small">{pending.map((p) => p.name).join(", ")} — esperando aprobación del propietario.</p>
          </div>
        )}

        <form
          action={joinGroupAction}
          className="card stack"
          style={{
            border: q.code ? "2px solid var(--accent, #3A5BFF)" : "1px solid rgba(255,255,255,0.12)",
            background: q.code ? "rgba(58, 91, 255, 0.05)" : undefined,
            borderRadius: 16,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
            <div>
              <h2 style={{ fontSize: "1.3rem", fontWeight: 700, margin: 0 }}>🎟️ Unirme a un grupo existente</h2>
              <p className="muted small" style={{ margin: "4px 0 0" }}>
                {q.code
                  ? `Recibiste la invitación para unirte al club con el código ${q.code.toUpperCase()}.`
                  : "Si un amigo ya armó el Club, pídele el código de 8 caracteres que sale en su pantalla de Grupo."}
              </p>
            </div>
            {q.code && (
              <span
                style={{
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                  padding: "4px 8px",
                  borderRadius: 6,
                  background: "rgba(58, 91, 255, 0.2)",
                  color: "#818cf8",
                  whiteSpace: "nowrap",
                }}
              >
                Listo para unirse
              </span>
            )}
          </div>
          <div>
            <label htmlFor="code">Código de invitación</label>
            <input
              id="code"
              name="code"
              type="text"
              autoCapitalize="characters"
              autoComplete="off"
              defaultValue={q.code ? q.code.toUpperCase() : ""}
              autoFocus={!!q.code}
              placeholder="ej. AB12CD34"
              required
              style={{ textTransform: "uppercase", letterSpacing: "0.15em", fontWeight: 700, fontSize: "1.05rem" }}
            />
            <p className="hint">El propietario del grupo aprueba cada solicitud antes del ingreso.</p>
          </div>
          <PendingButton className={q.code ? "btn big" : "btn ghost"} pendingText="Enviando solicitud...">
            Pedir ingreso al grupo
          </PendingButton>
        </form>

        <form action={createGroupAction} className="card stack" style={{ border: "1px solid rgba(255,255,255,0.12)", borderRadius: 16 }}>
          <div>
            <h2 style={{ fontSize: "1.3rem", fontWeight: 700, margin: 0 }}>✨ Crear un grupo nuevo</h2>
            <p className="muted small" style={{ margin: "4px 0 0" }}>
              Inicia tu propio Club de Música semanal con amigos, compañeros o familia.
            </p>
          </div>
          <div>
            <label htmlFor="name">Nombre del grupo</label>
            <input id="name" name="name" type="text" maxLength={60} placeholder="ej. Club del Disco Nocturno" required />
          </div>
          <PendingButton className="btn" pendingText="Creando grupo...">Crear mi grupo</PendingButton>
        </form>

        <form action={logoutAction} style={{ marginTop: 8 }}>
          <ConfirmButton confirmMessage="¿Seguro que quieres cerrar sesión?" className="btn ghost small">
            Cerrar sesión
          </ConfirmButton>
        </form>
      </div>
    </main>
  );
}
