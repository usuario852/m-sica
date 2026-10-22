import Link from "next/link";
import { registerAction } from "../actions";
import { Flash } from "@/components/ui";
import AuthShell from "@/components/AuthShell";
import PendingButton from "@/components/PendingButton";

export const metadata = { title: "Crear cuenta" };

export default async function Register({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  return (
    <AuthShell title="Crear cuenta" lead="Solo usuario y contraseña, sin correo.">
      <Flash e={q.e} />
      {q.code && (
        <div
          className="card"
          style={{
            background: "rgba(58, 91, 255, 0.12)",
            border: "1px solid rgba(58, 91, 255, 0.3)",
            padding: "10px 14px",
            borderRadius: 12,
            marginBottom: 12,
            fontSize: "0.9rem",
          }}
        >
          🎟️ Código de invitación detectado: <strong style={{ letterSpacing: "0.06em" }}>{q.code.toUpperCase()}</strong>. Al crear tu cuenta te unirás al grupo.
        </div>
      )}
      <form action={registerAction} className="stack">
        <input type="hidden" name="code" value={q.code ?? ""} />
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
        <PendingButton className="btn big" pendingText="Creando cuenta...">Crear cuenta</PendingButton>
      </form>
      <p className="small muted">
        ¿Ya tienes cuenta?{" "}
        <Link href={q.code ? `/login?next=${encodeURIComponent(`/onboarding?code=${q.code}`)}` : "/login"}>
          Entrar
        </Link>
      </p>
    </AuthShell>
  );
}
