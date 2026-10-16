import Link from "next/link";
import { redeemResetAction } from "../actions";
import { Flash } from "@/components/ui";

export const metadata = { title: "Recuperar acceso" };

export default async function Reset({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  return (
    <main className="auth">
      <div className="card stack">
        <h1 style={{ fontSize: "1.6rem" }}>Recuperar acceso</h1>
        <p className="muted small">El propietario del grupo te entrega un código de un solo uso (vale 30 minutos). Con él eliges tu propia contraseña nueva; el propietario nunca ve tu contraseña ni entra a tu cuenta.</p>
        <Flash e={q.e} />
        <form action={redeemResetAction} className="stack">
          <div>
            <label htmlFor="username">Usuario</label>
            <input id="username" name="username" type="text" autoCapitalize="none" required />
          </div>
          <div>
            <label htmlFor="code">Código</label>
            <input id="code" name="code" type="text" autoComplete="off" required />
          </div>
          <div>
            <label htmlFor="password">Contraseña nueva</label>
            <input id="password" name="password" type="password" minLength={8} autoComplete="new-password" required />
          </div>
          <button className="btn" type="submit">Cambiar contraseña</button>
        </form>
        <p className="small muted"><Link href="/login">Volver a entrar</Link></p>
      </div>
    </main>
  );
}
