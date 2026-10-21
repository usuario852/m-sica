import Link from "next/link";
import { loginAction } from "../actions";
import { Flash } from "@/components/ui";
import AuthShell from "@/components/AuthShell";

export const metadata = { title: "Entrar" };

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  return (
    <AuthShell lead="Un disco por semana. Cuatro oídos. Nadie ve la nota del otro hasta la revelación.">
        <Flash e={q.e} m={q.m} />
        <form action={loginAction} className="stack">
          {q.next && <input type="hidden" name="next" value={q.next} />}
          <div>
            <label htmlFor="username">Usuario</label>
            <input id="username" name="username" type="text" autoComplete="username" autoCapitalize="none" required />
          </div>
          <div>
            <label htmlFor="password">Contraseña</label>
            <input id="password" name="password" type="password" autoComplete="current-password" required />
          </div>
          <button className="btn big" type="submit">Entrar</button>
        </form>
        <p className="small muted">
          <Link className="link-more" href="/register">Crear cuenta</Link><br /><Link className="link-more" href="/reset">Olvidé mi contraseña</Link>
        </p>
    </AuthShell>
  );
}
