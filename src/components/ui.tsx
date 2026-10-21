import type { CSSProperties, ReactNode } from "react";
import { deriveTheme } from "@/lib/color";

export function Flash({ e, m }: { e?: string; m?: string }) {
  if (!e && !m) return null;
  return (
    <div className={`flash ${e ? "e" : "m"}`} role={e ? "alert" : "status"}>
      {e ?? m}
    </div>
  );
}

export function Avatar({ name, color, size }: { name: string; color: string; size?: "lg" }) {
  return (
    <span className={`avatar ${size ?? ""}`} style={{ background: color }} aria-hidden="true">
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/** Variables CSS del escenario del álbum para ambos temas. Sin paleta válida no se define nada (tokens base). */
export function albumVars(palette: string[] | null | undefined): CSSProperties {
  const l = deriveTheme(palette, "light");
  const d = deriveTheme(palette, "dark");
  if (!l || !d) return {};
  const v: Record<string, string> = {};
  for (const [suffix, t] of [["light", l], ["dark", d]] as const) {
    v[`--alb-bg-${suffix}`] = t.bg;
    v[`--alb-bg2-${suffix}`] = t.bg2;
    v[`--alb-fg-${suffix}`] = t.fg;
    v[`--alb-muted-${suffix}`] = t.muted;
    v[`--alb-accent-${suffix}`] = t.accent;
    v[`--alb-on-${suffix}`] = t.onAccent;
  }
  return v as CSSProperties;
}

export function Cover({ url, title, className = "cover", priority }: { url: string | null; title: string; className?: string; priority?: boolean }) {
  if (!url) {
    return (
      <div className="cover-ph" role="img" aria-label={`Sin portada: ${title}`}>
        <span>Sin portada<br />{title}</span>
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return (
    <img
      src={url}
      alt={`Portada de ${title}`}
      className={className}
      referrerPolicy="no-referrer"
      decoding="async"
      fetchPriority={priority ? "high" : "auto"}
      onError={(e) => {
        const fallback = `/api/cover/${encodeURIComponent(title.slice(0, 80))}`;
        if (!e.currentTarget.src.includes("/api/cover/")) {
          e.currentTarget.src = fallback;
        }
      }}
    />
  );
}

const ICONS: Record<string, ReactNode> = {
  home: <path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  archive: <><rect x="3" y="3" width="8" height="8" rx="1.5" /><rect x="13" y="3" width="8" height="8" rx="1.5" /><rect x="3" y="13" width="8" height="8" rx="1.5" /><rect x="13" y="13" width="8" height="8" rx="1.5" /></>,
  group: <><circle cx="9" cy="8" r="3.2" /><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5" /><circle cx="17.5" cy="9" r="2.5" /><path d="M17 14.5c2.4.2 4 1.8 4 4.5" /></>,
  stats: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
  ai: <><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></>,
};
export function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg className="nav-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}
