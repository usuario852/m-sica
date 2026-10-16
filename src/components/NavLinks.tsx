"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./ui";

const ITEMS = [
  { href: "", label: "Inicio", icon: "home" },
  { href: "/archive", label: "Archivo", icon: "archive" },
  { href: "/members", label: "Grupo", icon: "group" },
  { href: "/stats", label: "Estadísticas", icon: "stats" },
  { href: "/ai", label: "IA", icon: "ai" },
] as const;

export default function NavLinks({ slug, variant }: { slug: string; variant: "side" | "bottom" }) {
  const path = usePathname();
  const base = `/g/${slug}`;
  const links = ITEMS.map((it) => {
    const href = base + it.href;
    const active = it.href === "" ? path === base || path.startsWith(`${base}/review`) || path.startsWith(`${base}/pick`) || path.startsWith(`${base}/album`) || path.startsWith(`${base}/reveal`) : path.startsWith(href);
    return (
      <Link key={it.href} href={href} aria-current={active ? "page" : undefined}>
        <Icon name={it.icon} />
        <span>{it.label}</span>
      </Link>
    );
  });
  return variant === "side" ? <nav aria-label="Principal">{links}</nav> : <nav className="bottomnav" aria-label="Principal">{links}</nav>;
}
