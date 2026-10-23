"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * Respuesta inmediata al tocar: en cuanto tocas un enlace o envías un formulario aparece una línea de carga arriba,
 * y se va cuando llega la pantalla nueva. Así nunca parece que el botón «no respondió».
 */
export default function NavProgress() {
  const path = usePathname();
  const search = useSearchParams();
  const [on, setOn] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { setOn(false); if (t.current) clearTimeout(t.current); }, [path, search]);
  useEffect(() => {
    const start = () => { setOn(true); if (t.current) clearTimeout(t.current); t.current = setTimeout(() => setOn(false), 12000); };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const a = (e.target as HTMLElement).closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const u = new URL(a.href, location.href);
      if (u.origin !== location.origin || (u.pathname === location.pathname && u.search === location.search)) return;
      start();
    };
    // Formularios que no navegan (el chat del Rajao, autoguardados) cancelan el envío: ahí no hay línea de carga.
    const onSubmit = (e: Event) => { if (!e.defaultPrevented) start(); };
    const onNav = () => start();
    document.addEventListener("click", onClick);
    document.addEventListener("submit", onSubmit);
    window.addEventListener("rx-nav-start", onNav);
    return () => { document.removeEventListener("click", onClick); document.removeEventListener("submit", onSubmit); window.removeEventListener("rx-nav-start", onNav); };
  }, []);
  return <div className={`rx-prog ${on ? "on" : ""}`} aria-hidden="true"><i /></div>;
}
