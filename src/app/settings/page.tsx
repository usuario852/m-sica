import Link from "next/link";
import { logoutAction, passwordAction, prefsAction } from "../actions";
import { Flash } from "@/components/ui";
import { homeFor, requireUser } from "@/lib/session";

export const metadata = { title: "Ajustes" };

export default async function Settings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const user = await requireUser();
  const home = await homeFor(user);
  return (
    <main className="main">
      <div className="topbar">
        <Link href={home} className="brand">← mus<b>i</b>ca</Link>
      </div>
      <div className="stack" style={{ maxWidth: 560 }}>
        <h1>Ajustes</h1>
        <Flash e={q.e} m={q.m} />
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
            <label htmlFor="autoplay" style={{ margin: 0 }}>Avance automático en Four Perspectives</label>
          </div>
          <button className="btn" type="submit">Guardar</button>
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
          <button className="btn ghost" type="submit">Cambiar</button>
        </form>
        <form action={logoutAction}><button className="btn ghost" type="submit">Cerrar sesión</button></form>
      </div>
    </main>
  );
}
