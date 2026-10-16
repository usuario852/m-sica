import Link from "next/link";
import { registerAction } from "../actions";
import { Flash } from "@/components/ui";

export const metadata = { title: "Crear cuenta" };

export default async function Register({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  return (
    <main className="auth">
      <div className="card stack">
        <div>
          <p className="brand">mus<b>i</b>ca</p>
          <h1 style={{ fontSize: "1.8rem", marginTop: 8 }}>Crear cuenta</h1>
          <p className="muted small" style={{ marginTop: 8 }}>Solo usuario y contraseña, sin correo.</p>
        </div>
        <Flash e={q.e} />
        <form action={registerAction} className="stack">
          <div>
            <label htmlFor="displayName">Nombre visible</label>
            <input id="displayName" name="displayName" type="text" maxLength={40} required autoComplete="nickname" />
          </div>
          <div>
            <label htmlFor="username">Usuario</label>
            <input id="username" name="username" type="text" minLength={3} maxLength={24} autoCapitalize="none" autoComplete="username" required />
            <p className="hint">3 a 24 caracteres: letras, números, punto, guion o guion bajo.</p>
          </div>
          <div>
            <label htmlFor="password">Contraseña</label>
            <input id="password" name="password" type="password" minLength={8} autoComplete="new-password" required />
            <p className="hint">Mínimo 8 caracteres.</p>
          </div>
          <button className="btn" type="submit">Crear cuenta</button>
        </form>
        <p className="small muted">¿Ya tienes cuenta? <Link href="/login">Entrar</Link></p>
      </div>
    </main>
  );
}
