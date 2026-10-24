import Link from "next/link";
import { colorAction, nameAction, nickAction } from "../actions";
import { nicks } from "@/lib/ai/moods";
import ColorPicker from "@/components/ColorPicker";
import { getDb } from "@/lib/db";
import { takenColors } from "@/lib/domain/auth";
import { homeFor, requireUser } from "@/lib/session";
import { schemeVars } from "@/lib/scheme";
import Living from "@/components/rx/Living";
import Boil from "@/components/rx/Boil";
import { RajaoDefs } from "@/components/rx/Rajao";
import { CarrierPicker, FacePicker } from "@/components/rx/Prefs";
import { Ic } from "@/components/rx/Ic";

export const metadata = { title: "Tu perfil" };

/** Tu perfil: lo que el club ve de ti (tu Rajao, nombre, apodo, color) y lo que sale de la funda en tu teléfono. */
export default async function Profile({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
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
        <div className="topbar">
          <Link className="back press" href={home}><Ic.back />Volver</Link>
          <Link className="gearb press" href="/settings" aria-label="Ajustes"><Ic.gear /></Link>
        </div>
        {(q.e || q.m) && <div className={`rflash ${q.e ? "err" : ""}`} role={q.e ? "alert" : "status"}>{q.e ?? q.m}</div>}
        <div className="pf-head">
          <FacePicker userId={user.id} color={user.avatarColor} />
          <h1 className="ttlA disp" style={{ marginTop: 8 }}>{user.displayName}</h1>
          {myNick && <p className="sub">«{myNick.text}»</p>}
        </div>

        <h2 className="h2 disp">Tu nombre</h2>
        <form action={nameAction} className="fld">
          <input name="displayName" maxLength={40} required defaultValue={user.displayName} aria-label="Tu nombre" />
          <button className="act press" type="submit">Guardar nombre</button>
        </form>

        {slug && gid && (
          <>
            <h2 className="h2 disp">Tu apodo</h2>
            <p className="sub">{myNick && !myNick.manual ? "Te lo puso El Rajao" : "Vacío: te lo pone El Rajao"}</p>
            <form action={nickAction.bind(null, slug)} className="fld">
              <input name="nick" maxLength={28} defaultValue={myNick?.manual ? myNick.text : ""} placeholder={myNick && !myNick.manual ? myNick.text : "el culto, la exigente…"} aria-label="Tu apodo" />
              <button className="act press" type="submit">Guardar apodo</button>
            </form>
          </>
        )}

        <h2 className="h2 disp">Tu color</h2>
        <form action={colorAction} className="glass" style={{ padding: 14 }}>
          <ColorPicker current={user.avatarColor} name={user.displayName} taken={taken} />
        </form>

        <h2 className="h2 disp">Qué sale de la funda</h2>
        <p className="sub">Junto a la portada</p>
        <CarrierPicker color={user.avatarColor} />
      </main>
    </div>
  );
}
