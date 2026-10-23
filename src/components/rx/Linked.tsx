import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Texto con palabras enlazadas, como en Wikipedia: nombres de canciones, músicos, influencias y discos
 * que aparecen en el texto llevan a su sección de la ficha (o a otro disco del club).
 * Solo se enlaza la primera aparición de cada término en el párrafo, y nunca dentro de otra palabra.
 */
export interface LinkTerm { term: string; href: string }

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function prepTerms(list: LinkTerm[]): LinkTerm[] {
  const seen = new Set<string>();
  return list
    .map((t) => ({ term: t.term.trim(), href: t.href }))
    .filter((t) => t.term.length >= 4 && !seen.has(t.term.toLowerCase()) && seen.add(t.term.toLowerCase()))
    .sort((a, b) => b.term.length - a.term.length)
    .slice(0, 80);
}

export default function Linked({ text, terms, self }: { text: string; terms: LinkTerm[]; self?: string }) {
  if (!text) return null;
  const usable = terms.filter((t) => t.href !== self);
  if (!usable.length) return <>{text}</>;
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(${usable.map((t) => esc(t.term)).join("|")})(?![\\p{L}\\p{N}])`, "giu");
  const used = new Set<string>();
  const out: ReactNode[] = [];
  let last = 0, m: RegExpExecArray | null, k = 0;
  while ((m = re.exec(text))) {
    const key = m[1].toLowerCase();
    const t = usable.find((x) => x.term.toLowerCase() === key);
    if (!t || used.has(key)) continue;
    used.add(key);
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(t.href.startsWith("#")
      ? <a key={k++} className="wl" href={t.href}>{m[1]}</a>
      : <Link key={k++} className="wl" href={t.href}>{m[1]}</Link>);
    last = m.index + m[1].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}
