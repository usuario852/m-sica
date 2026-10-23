import SoundToggle from "@/components/SoundToggle";
import PushToggle from "@/components/PushToggle";
import InstallApp from "@/components/InstallApp";
import Link from "next/link";
import { colorAction, logoutAction, nickAction, passwordAction, prefsAction } from "../actions";
import { nicks } from "@/lib/ai/moods";
import ColorPicker from "@/components/ColorPicker";
import { getDb } from "@/lib/db";
import { takenColors } from "@/lib/domain/auth";
import { homeFor, requireUser } from "@/lib/session";
import { schemeVars } from "@/lib/scheme";
import Living from "@/components/rx/Living";
import Boil from "@/components/rx/Boil";
import { RajaoDefs } from "@/components/rx/Rajao";
import { CarrierPicker, FacePicker, MotionPicker } from "@/components/rx/Prefs";
import { Ic } from "@/components/rx/Ic";

export const metadata = { title: "Perfil y ajustes" };

export default async function Settings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const user = await requireUser();
  const home = await homeFor(user);
  const db = await getDb();
  const taken = Object.fromEntries(await takenColors(db, user.id));
  const slug = home.startsWith("/g/") ? home.split("/")[2] : null;
  const gid = slug ? (await db.query<any>(`SELECT g.id FROM groups g JOIN memberships m ON m.group_id=g.id AND m.user_id=$2 AND m.status='active' WHERE g.slug=$1`, [slug, user.id]))[0]?.id : null;
  const myNick = gid ? (await nicks(db, gid))[user.id] ?? null : null;
  return (
    <div className="rx" style={schemeVars(null, user.avatarColor)}>
      <Living palette={null} fallback={user.avatarColor} />
      <div className="rx-grain" aria-hidden="true" />
      <RajaoDefs /><Boil />
      <main className="rx-main push rx-form">
        <div className="topbar"><Link className="back press" href={home}><Ic.back />Volver</Link><span className="rpill">solo tú</span></div>
        {(q.e || q.m) && <div className={`rflash ${q.e ? "err" : ""}`} role={q.e ? "alert" : "status"}>{q.e ?? q.m}</div>}
        <div className="pf-head">
          <FacePicker userId={user.id} color={user.avatarColor} />
          <h1 className="ttlA disp" style={{ marginTop: 8 }}>{user.displayName}</h1>
          <p className="sub">Tu Rajao te representa en el club. La cara se guarda en este teléfono.</p>
        </div>

        {slug && gid && (
          <>
            <h2 className="h2 disp">Tu apodo</h2>
            <p className="sub">{myNick && !myNick.manual ? <>El Rajao te dice «{myNick.text}». Si no te gusta, ponte otro.</> : "Lo ve el club en la pestaña Club. Si lo dejas vacío, El Rajao te pone uno según tu historial."}</p>
            <form action={nickAction.bind(null, slug)} className="fld">
              <input name="nick" maxLength={28} defaultValue={myNick?.manual ? myNick.text : ""} placeholder={myNick && !myNick.manual ? myNick.text : "el culto, la exigente…"} aria-label="Tu apodo" />
              <button className="act press" type="submit">Guardar apodo</button>
            </form>
          </>
        )}

        <h2 className="h2 disp">Qué sale de la funda</h2>
        <p className="sub">En Semana, al costado de la portada. Solo cambia en tu teléfono.</p>
        <CarrierPicker color={user.avatarColor} />

        <h2 className="h2 disp">Tu color</h2>
        <p className="sub">Te sigue por toda la app. Si alguien del club ya lo tiene, sale bloqueado.</p>
        <form action={colorAction} className="glass" style={{ padding: 14 }}>
          <ColorPicker current={user.avatarColor} name={user.displayName} taken={taken} />
        </form>

        <h2 className="h2 disp">Ajustes</h2>
        <form action={prefsAction} className="set glass">
          <div className="setrow col">
            <label htmlFor="displayName">Nombre visible</label>
            <input id="displayName" name="displayName" type="text" maxLength={40} defaultValue={user.displayName} />
          </div>
          <div className="setrow col">
            <label htmlFor="theme">Tema</label>
            <select id="theme" name="theme" defaultValue={user.theme}>
              <option value="system">Como el teléfono</option>
              <option value="light">Claro</option>
              <option value="dark">Oscuro</option>
            </select>
          </div>
          <div className="setrow">
            <label htmlFor="autoplay" style={{ margin: 0, color: "var(--ink)", fontSize: 15 }}>Que la revelación avance sola</label>
            <input id="autoplay" name="autoplay" type="checkbox" defaultChecked={user.autoplayReveal} style={{ width: 24, height: 24, minHeight: 24 }} />
          </div>
          <div className="setrow"><span /><button className="btn2 press" type="submit" style={{ background: "var(--ink)", color: "var(--base)" }}>Guardar</button></div>
        </form>

        <div className="set glass" style={{ marginTop: 12 }}>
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
