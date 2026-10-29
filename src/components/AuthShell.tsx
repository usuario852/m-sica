import type { ReactNode } from "react";
import Disc, { BRAND_SLICES } from "./Disc";
import { logoOfToday } from "@/lib/logos";

/** Pantallas de entrada: un disco gigante asoma desde la esquina, "musica" en letras de cartel. */
export default function AuthShell({ children, title, lead }: { children: ReactNode; title?: string; lead: string }) {
  return (
    <main className="auth2">
      <div className="auth2-disc" aria-hidden="true"><Disc slices={BRAND_SLICES} size="100%" ink="var(--bg)" hole="var(--bg)" stroke={1.5} holeR={11} /></div>
      <div className="auth2-body stack">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="auth2-logo" src={logoOfToday()} alt="" width={88} height={88} />
        {title ? <p className="auth2-word" aria-hidden="true">musica</p> : <h1 className="auth2-word">musica</h1>}
        {title && <h1 style={{ fontSize: "2rem", letterSpacing: "-0.04em" }}>{title}</h1>}
        <p style={{ fontSize: "1.1rem", fontWeight: 600, lineHeight: 1.35 }}>{lead}</p>
        {children}
      </div>
    </main>
  );
}
