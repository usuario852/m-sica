import Link from "next/link";
import { loginAction } from "../actions";
import { Flash } from "@/components/ui";
import AuthShell from "@/components/AuthShell";
import PendingButton from "@/components/PendingButton";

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
            <input id="username" name="username" type="text" autoComplete="username" autoCapitalize="none" autoFocus required />
          </div>
          <div>
            <label htmlFor="password">Contraseña</label>
            <input id="password" name="password" type="password" autoComplete="current-password" required />
          </div>
          <PendingButton className="btn big" pendingText="Iniciando sesión...">Entrar</PendingButton>
        </form>
        <div className="row" style={{ justifyContent: "space-between", alignItems: "center", marginTop: 8, flexWrap: "wrap", gap: 10 }}>
          <Link className="link-more" href="/register">Crear cuenta nueva</Link>
          <Link className="small muted" href="/reset">Olvidé mi contraseña</Link>
        </div>
    </AuthShell>
  );
}
