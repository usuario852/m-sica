"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

/** Botón que aparece al lado de la barra cuando se encoge al bajar (como el reproductor de Apple Music). */
export default function NavAccessory({ href, label, cover }: { href: string; label: string; cover: string | null }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const h = (e: Event) => setOn((e as CustomEvent<boolean>).detail);
    window.addEventListener("musica-nav-mini", h);
    return () => window.removeEventListener("musica-nav-mini", h);
  }, []);
  return (
    <Link href={href} className={`lg-acc ${on ? "on" : ""}`} aria-hidden={!on} tabIndex={on ? 0 : -1}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {cover ? <img src={cover} alt="" referrerPolicy="no-referrer" /> : <span className="lg-acc-ph" />}
      <span>{label}</span>
    </Link>
  );
}
