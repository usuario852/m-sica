import Link from "next/link";
import Disc, { BRAND_SLICES } from "@/components/Disc";

export const metadata = { title: "Página no encontrada" };

export default function NotFound() {
  return (
    <div className="ground-page grain" style={{ display: "grid", placeItems: "center", minHeight: "100dvh", padding: "20px" }}>
      <main className="stack" style={{ maxWidth: 480, textAlign: "center", alignItems: "center" }}>
        <div style={{ animation: "spin 12s linear infinite", width: 140, height: 140 }}>
          <Disc slices={BRAND_SLICES} size={140} stroke={2.5} holeR={12} label="Disco del club" />
        </div>
        <p className="big-num" style={{ fontSize: "5rem", margin: "10px 0 0", letterSpacing: "-0.05em" }}>404</p>
        <h1 style={{ fontSize: "1.8rem", letterSpacing: "-0.03em", margin: 0 }}>Aguja fuera del surco</h1>
        <p className="muted" style={{ fontSize: "1.05rem", lineHeight: 1.5, margin: "6px 0 16px" }}>
          La página o el álbum que buscas no está por aquí, o tal vez cambió de dirección.
        </p>
        <Link className="btn big" href="/" style={{ padding: "0 28px" }}>
          Volver al inicio
        </Link>
      </main>
    </div>
  );
}
