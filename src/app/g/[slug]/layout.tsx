import Link from "next/link";
import { requireGroup } from "@/lib/session";
import NavLinks from "@/components/NavLinks";
import { Avatar } from "@/components/ui";

export default async function GroupLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { user, ctx } = await requireGroup(slug);
  return (
    <div className="shell">
      <aside className="side">
        <div>
          <Link href={`/g/${slug}`} className="brand">mus<b>i</b>ca</Link>
          <p className="muted small" style={{ marginTop: 4 }}>{ctx.name}</p>
        </div>
        <NavLinks slug={slug} variant="side" />
        <div style={{ marginTop: "auto" }}>
          <Link href="/settings" className="row" style={{ textDecoration: "none" }}>
            <Avatar name={user.displayName} color={user.avatarColor} />
            <span><strong>{user.displayName}</strong><br /><span className="muted small">Ajustes</span></span>
          </Link>
        </div>
      </aside>
      <div>
        <div className="main" style={{ paddingBottom: 0, paddingTop: "calc(16px + env(safe-area-inset-top))" }}>
          <div className="topbar topbar-mobile">
            <span className="muted small">{ctx.name}</span>
            <Link href="/settings" aria-label="Ajustes y perfil"><Avatar name={user.displayName} color={user.avatarColor} /></Link>
          </div>
        </div>
        {children}
      </div>
      <NavLinks slug={slug} variant="bottom" />
    </div>
  );
}
