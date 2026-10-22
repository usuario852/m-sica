import Link from "next/link";
import { redirect } from "next/navigation";
import { createGroupAction, joinGroupAction, logoutAction } from "../actions";
import { Flash } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { getDb } from "@/lib/db";
import { myGroups } from "@/lib/domain/groups";

export const metadata = { title: "Tu grupo" };

export default async function Onboarding({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const user = await requireUser();
  const groups = await myGroups(await getDb(), user.id);
  const active = groups.filter((g) => g.status === "active");
  if (active.length === 1 && !q.m && !q.e) redirect(`/g/${active[0].slug}`);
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
        <form action={createGroupAction} className="card stack">
          <h2>Crear un grupo</h2>
          <div>
            <label htmlFor="name">Nombre del grupo</label>
            <input id="name" name="name" type="text" maxLength={60} required />
          </div>
          <button className="btn" type="submit">Crear grupo</button>
        </form>
        <form action={joinGroupAction} className="card stack">
          <h2>Unirme con un código</h2>
          <div>
            <label htmlFor="code">Código de invitación</label>
            <input id="code" name="code" type="text" autoCapitalize="characters" autoComplete="off" required />
            <p className="hint">El propietario aprueba cada solicitud.</p>
          </div>
          <button className="btn ghost" type="submit">Pedir ingreso</button>
        </form>
        <form action={logoutAction}><button className="btn ghost small" type="submit">Cerrar sesión</button></form>
      </div>
    </main>
  );
}
