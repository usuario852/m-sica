import SoundToggle from "@/components/SoundToggle";
import PushToggle from "@/components/PushToggle";
import InstallApp from "@/components/InstallApp";
import Link from "next/link";
import ThemePicker from "@/components/rx/ThemePicker";
import ColorIntensity from "@/components/rx/ColorPicker2";
import { LOGOS, logoOfToday } from "@/lib/logos";
import { logoutAction, passwordAction, prefsAction } from "../actions";
import { homeFor, requireUser } from "@/lib/session";
import { schemeVars } from "@/lib/scheme";
import Living from "@/components/rx/Living";
import Boil from "@/components/rx/Boil";
import { RajaoDefs } from "@/components/rx/Rajao";
import { MotionPicker } from "@/components/rx/Prefs";
import { Ic } from "@/components/rx/Ic";

export const metadata = { title: "Ajustes" };

export default async function Settings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const user = await requireUser();
  const home = await homeFor(user);
  return (
    <div className="rx" style={schemeVars(null, user.avatarColor)}>
      <Living palette={null} fallback={user.avatarColor} />
      <div className="rx-grain" aria-hidden="true" />
      <RajaoDefs /><Boil />
      <main className="rx-main push rx-form">
        <div className="topbar"><Link className="back press" href={home}><Ic.back />Volver</Link><Link className="rpill press" href="/profile">Tu perfil</Link></div>
        {(q.e || q.m) && <div className={`rflash ${q.e ? "err" : ""}`} role={q.e ? "alert" : "status"}>{q.e ?? q.m}</div>}
        <h1 className="ttlA disp">Ajustes</h1>
        <p className="sub">Cómo funciona la app</p>
        <form action={prefsAction} className="set glass">
          <div className="setrow col">
            <label htmlFor="theme">Tema</label>
            <ThemePicker current={user.theme} />
          </div>
          <div className="setrow">
            <label htmlFor="autoplay" style={{ margin: 0, color: "var(--ink)", fontSize: 15 }}>Que la revelación avance sola</label>
            <input id="autoplay" name="autoplay" type="checkbox" defaultChecked={user.autoplayReveal} style={{ width: 24, height: 24, minHeight: 24 }} />
          </div>
          <div className="setrow"><span /><button className="btn2 press" type="submit" style={{ background: "var(--ink)", color: "var(--base)" }}>Guardar</button></div>
        </form>

        <div className="set glass" style={{ marginTop: 12 }}>
          <div className="setrow col"><span>Color del disco</span><ColorIntensity /><small className="sub" style={{ margin: 0 }}>Cuánto pinta la portada el fondo y las tarjetas, solo en este teléfono.</small></div>
          <div className="setrow col"><span>El logo de hoy</span><LogoToday /></div>
          <div className="setrow col"><span>Movimiento del fondo</span><MotionPicker /></div>
          <div className="setrow col"><SoundToggle /></div>
          <div className="setrow col"><PushToggle /></div>
          <div className="setrow col"><InstallApp /></div>
          <Link className="setrow" href={`/onboarding?m=${encodeURIComponent("Elige un club, crea uno nuevo o únete con un código.")}`}><span>Mis clubes: crear otro o unirme</span><Ic.chev /></Link>
        </div>

        <h2 className="h2 disp">Contraseña</h2>
        <form action={passwordAction} className="set glass">
          <div className="setrow col"><label htmlFor="current">Contraseña actual</label><input id="current" name="current" type="password" autoComplete="current-password" required /></div>
          <div className="setrow col"><label htmlFor="next">Contraseña nueva</label><input id="next" name="next" type="password" minLength={8} autoComplete="new-password" required /></div>
          <div className="setrow"><span /><button className="btn2 press" type="submit">Cambiar</button></div>
        </form>
        <form action={logoutAction} style={{ marginTop: 24 }}><button className="lnk" type="submit" style={{ color: "#c62828" }}>Cerrar sesión</button></form>
      </main>
    </div>
  );
}

/** El ícono de inicio es siempre el mismo (la C); dentro de la app cambia cada día. */
function LogoToday() {
  const today = logoOfToday();
  return (
    <div className="logos-row">
      {LOGOS.map((k) => {
        const src = `/logos/${k}.svg`;
        // eslint-disable-next-line @next/next/no-img-element
        return <img key={k} src={src} alt="" width={40} height={40} className={src === today ? "on" : ""} />;
      })}
    </div>
  );
}
