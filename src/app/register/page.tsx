import Link from "next/link";
import { registerAction } from "../actions";
import { Flash } from "@/components/ui";
import AuthShell from "@/components/AuthShell";

export const metadata = { title: "Crear cuenta" };

export default async function Register({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  return (
    <AuthShell title="Crear cuenta" lead="Solo usuario y contraseña, sin correo.">
        <Flash e={q.e} />
        <form action={registerAction} className="stack">
          <div>
            <label htmlFor="displayName">Nombre visible</label>
            <input id="displayName" name="displayName" type="text" maxLength={40} autoFocus required autoComplete="nickname" />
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
          <button className="btn big" type="submit">Crear cuenta</button>
        </form>
        <p className="small muted">¿Ya tienes cuenta? <Link href="/login">Entrar</Link></p>
    </AuthShell>
  );
}
