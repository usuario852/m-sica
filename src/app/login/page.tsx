import Link from "next/link";
import { loginAction } from "../actions";
import { Flash } from "@/components/ui";

export const metadata = { title: "Entrar" };

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  return (
    <main className="auth">
      <div className="card stack">
        <div>
          <p className="brand">mus<b>i</b>ca</p>
          <h1 style={{ fontSize: "1.8rem", marginTop: 8 }}>Entrar</h1>
        </div>
        <Flash e={q.e} m={q.m} />
        <form action={loginAction} className="stack">
          <div>
            <label htmlFor="username">Usuario</label>
            <input id="username" name="username" type="text" autoComplete="username" autoCapitalize="none" required />
          </div>
          <div>
            <label htmlFor="password">Contraseña</label>
            <input id="password" name="password" type="password" autoComplete="current-password" required />
          </div>
          <button className="btn" type="submit">Entrar</button>
        </form>
        <p className="small muted">
          ¿Primera vez? <Link href="/register">Crea tu cuenta</Link> · ¿Olvidaste tu contraseña? <Link href="/reset">Usa el código del propietario</Link>
        </p>
      </div>
    </main>
  );
}
