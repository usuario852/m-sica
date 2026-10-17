import Link from "next/link";
import { requireGroup } from "@/lib/session";
import NavLinks from "@/components/NavLinks";
import { Avatar } from "@/components/ui";
import Disc, { BRAND_SLICES } from "@/components/Disc";
import PullToRefresh from "@/components/PullToRefresh";
import LiquidNav from "@/components/LiquidNav";

export default async function GroupLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { user, ctx } = await requireGroup(slug);
  return (
    <div className="shell">
      <aside className="side">
        <div>
          <Link href={`/g/${slug}`} className="wordmark"><Disc slices={BRAND_SLICES} size={28} /><span>musica</span></Link>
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
        {children}
      </div>
      <LiquidNav slug={slug} />
      <PullToRefresh />
    </div>
  );
}
