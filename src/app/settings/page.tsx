import SoundToggle from "@/components/SoundToggle";
import PushToggle from "@/components/PushToggle";
import InstallApp from "@/components/InstallApp";
import Link from "next/link";
import { colorAction, logoutAction, passwordAction, prefsAction } from "../actions";
import ColorPicker from "@/components/ColorPicker";
import { getDb } from "@/lib/db";
import { takenColors } from "@/lib/domain/auth";
import { Flash } from "@/components/ui";
import { homeFor, requireUser } from "@/lib/session";
import ConfirmButton from "@/components/ConfirmButton";
import PendingButton from "@/components/PendingButton";

export const metadata = { title: "Ajustes" };

export default async function Settings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const user = await requireUser();
  const home = await homeFor(user);
  const taken = Object.fromEntries(await takenColors(await getDb(), user.id));
  return (
    <main className="main">
      <Link href={home} className="link-more" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ marginRight: 8 }}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>Volver
      </Link>
      <div className="stack" style={{ maxWidth: 560 }}>
        <h1 className="display-m">Ajustes</h1>
        <InstallApp />
        <SoundToggle />
        <PushToggle />
        <Link className="btn ghost" href={`/onboarding?m=${encodeURIComponent("Elige un grupo, crea uno nuevo o únete con un código.")}`}>Mis grupos: crear otro o unirme</Link>
        <Flash e={q.e} m={q.m} />
        <form action={colorAction} className="stack">
          <div>
            <h2>Tu color</h2>
            <p className="muted">Te sigue por toda la app. Si alguien de tu grupo ya lo tiene, sale bloqueado.</p>
          </div>
          <ColorPicker current={user.avatarColor} name={user.displayName} taken={taken} />
        </form>
        <form action={prefsAction} className="card stack">
          <h2>Preferencias</h2>
          <div>
            <label htmlFor="displayName">Nombre visible</label>
            <input id="displayName" name="displayName" type="text" maxLength={40} defaultValue={user.displayName} />
          </div>
          <div>
            <label htmlFor="theme">Tema</label>
            <select id="theme" name="theme" defaultValue={user.theme}>
              <option value="system">Según el dispositivo</option>
              <option value="light">Claro</option>
              <option value="dark">Oscuro</option>
            </select>
          </div>
          <div className="row">
            <input id="autoplay" name="autoplay" type="checkbox" defaultChecked={user.autoplayReveal} style={{ width: 22, height: 22 }} />
            <label htmlFor="autoplay" style={{ margin: 0 }}>Que la revelación avance sola</label>
          </div>
          <PendingButton className="btn" pendingText="Guardando...">Guardar</PendingButton>
        </form>
        <form action={passwordAction} className="card stack">
          <h2>Cambiar contraseña</h2>
          <div>
            <label htmlFor="current">Contraseña actual</label>
            <input id="current" name="current" type="password" autoComplete="current-password" required />
          </div>
          <div>
            <label htmlFor="next">Contraseña nueva</label>
            <input id="next" name="next" type="password" minLength={8} autoComplete="new-password" required />
          </div>
          <PendingButton className="btn ghost" pendingText="Cambiando contraseña...">Cambiar contraseña</PendingButton>
        </form>
        <form action={logoutAction} style={{ marginTop: 8 }}>
          <ConfirmButton confirmMessage="¿Seguro que quieres cerrar sesión?" className="btn ghost">
            Cerrar sesión
          </ConfirmButton>
        </form>
        <div style={{ textAlign: "center", padding: "16px 0 32px", opacity: 0.75 }}>
          <p className="small muted" style={{ margin: 0, fontSize: "0.82rem" }}>
            🎧 <strong>Club de Música</strong> · v0.1
          </p>
          <p className="small muted" style={{ margin: "3px 0 0", fontSize: "0.78rem" }}>
            Un espacio cálido y sin algoritmos para escuchar discos completos juntos.
          </p>
        </div>
      </div>
    </main>
  );
}
