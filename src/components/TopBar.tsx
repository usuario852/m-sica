import Link from "next/link";
import type { ReactNode } from "react";
import Rajao, { defaultFace } from "./rx/Rajao";
import { Ic } from "./rx/Ic";

/** Cabecera de las pantallas secundarias del club: volver a la semana y tu Rajao (perfil y ajustes). */
export default function TopBar({ slug, group, me, extra }: { slug: string; group?: string; me: { name: string; color: string }; extra?: ReactNode }) {
  return (
    <header>
      <div className="topbar">
        <Link href={`/g/${slug}`} className="back press"><Ic.back />Semana</Link>
        <Link href="/settings" className="meb press" aria-label={`Tu perfil y ajustes: ${me.name}`}><Rajao face={defaultFace(me.name)} label={me.color} /></Link>
      </div>
      {(group || extra) && <p className="sub" style={{ marginTop: 6 }}>{group}{extra}</p>}
    </header>
  );
}
