import Link from "next/link";
import type { ReactNode } from "react";
import Disc, { BRAND_SLICES } from "./Disc";
import { inkOn } from "@/lib/people";

/** Cabecera de cada pantalla del grupo: marca, nombre del grupo y tu avatar con tu color. */
export default function TopBar({ slug, group, me, extra }: { slug: string; group?: string; me: { name: string; color: string }; extra?: ReactNode }) {
  return (
    <header className="stack-s">
      <div className="top">
        <Link href={`/g/${slug}`} className="wordmark" aria-label="musica, ir al inicio">
          <Disc slices={BRAND_SLICES} size={30} />
          <span aria-hidden="true">musica</span>
        </Link>
        <Link href="/settings" className="me" aria-label={`Tu perfil y ajustes: ${me.name}`} style={{ background: me.color, color: inkOn(me.color), borderColor: "var(--fg)", boxShadow: "0 3px 0 var(--fg)" }}>
          {me.name.trim().charAt(0).toUpperCase()}
        </Link>
      </div>
      {(group || extra) && <p className="top-sub">{group}{extra}</p>}
    </header>
  );
}
