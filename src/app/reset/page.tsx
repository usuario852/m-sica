import Link from "next/link";
import { redeemResetAction } from "../actions";
import { Flash } from "@/components/ui";
import AuthShell from "@/components/AuthShell";
import PendingButton from "@/components/PendingButton";

export const metadata = { title: "Recuperar acceso" };

export default async function Reset({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  return (
    <AuthShell
      title="Recuperar acceso"
      lead="El líder del grupo te entrega un código de un solo uso (vale 30 minutos). El líder nunca ve tu contraseña."
    >
      <Flash e={q.e} />
      <form action={redeemResetAction} className="stack">
        <div>
          <label htmlFor="username">Usuario</label>
          <input id="username" name="username" type="text" autoCapitalize="none" autoFocus required />
        </div>
        <div>
          <label htmlFor="code">Código de recuperación</label>
          <input id="code" name="code" type="text" autoComplete="off" placeholder="Código de 6 letras o números" required />
        </div>
        <div>
          <label htmlFor="password">Contraseña nueva</label>
          <input id="password" name="password" type="password" minLength={8} autoComplete="new-password" required />
          <p className="hint">Mínimo 8 caracteres.</p>
        </div>
        <PendingButton className="btn big" pendingText="Cambiando contraseña...">Cambiar contraseña</PendingButton>
      </form>
      <p className="small muted">¿Te acordaste? <Link href="/login">Volver a entrar</Link></p>
    </AuthShell>
  );
}
