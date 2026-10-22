"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { buzz, sfx } from "@/lib/sfx";

// Móvil: 4 pestañas en vidrio flotante (Estadísticas se abre desde Archivo). Escritorio: menú lateral.
const ITEMS = [
  { href: "", label: "Inicio", bottom: true },
  { href: "/archive", label: "Archivo", bottom: true },
  { href: "/ai", label: "Oído", bottom: true },
  { href: "/members", label: "Grupo", bottom: true },
] as const;

export default function NavLinks({ slug, variant }: { slug: string; variant: "side" | "bottom" }) {
  const path = usePathname();
  const base = `/g/${slug}`;
  const links = ITEMS.filter((it) => variant === "side" || it.bottom).map((it) => {
    const href = base + it.href;
    const active = it.href === "" ? path === base || path.startsWith(`${base}/review`) || path.startsWith(`${base}/pick`) || path.startsWith(`${base}/album`) || path.startsWith(`${base}/reveal`) : path.startsWith(href);
    return (
      <Link
        key={it.href}
        href={href}
        aria-current={active ? "page" : undefined}
        onClick={() => {
          if (!active) {
            sfx.click();
            buzz(6);
          }
        }}
      >
        <span>{it.label}</span>
      </Link>
    );
  });
  return variant === "side" ? <nav aria-label="Principal">{links}</nav> : <nav className="bottomnav" aria-label="Principal">{links}</nav>;
}
