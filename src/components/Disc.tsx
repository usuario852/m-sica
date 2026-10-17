/** El disco de musica: un círculo partido en tantas porciones como personas. Sirve de marca y de progreso. */
export interface Slice { color: string; filled: boolean }

function arc(i: number, n: number, r: number) {
  if (n === 1) return `M50 ${50 - r} A${r} ${r} 0 1 1 49.99 ${50 - r} Z`;
  const a0 = (-90 + (360 / n) * i) * (Math.PI / 180);
  const a1 = (-90 + (360 / n) * (i + 1)) * (Math.PI / 180);
  const x0 = 50 + r * Math.cos(a0), y0 = 50 + r * Math.sin(a0);
  const x1 = 50 + r * Math.cos(a1), y1 = 50 + r * Math.sin(a1);
  const large = 360 / n > 180 ? 1 : 0;
  return `M50 50 L${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`;
}

export default function Disc({ slices, size = 30, ink = "currentColor", hole = "var(--p, var(--bg))", empty = "transparent", stroke = 5, label, holeR = 13, text, className = "disc" }: {
  slices: Slice[]; size?: number | string; ink?: string; hole?: string; empty?: string; stroke?: number; label?: string; holeR?: number; text?: string; className?: string;
}) {
  const n = Math.max(1, slices.length);
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 100 100" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {slices.map((s, i) => (
        <path key={i} d={arc(i, n, 47)} fill={s.filled ? s.color : empty} stroke={ink} strokeWidth={stroke} strokeLinejoin="round" />
      ))}
      <circle cx="50" cy="50" r={holeR} fill={hole} stroke={ink} strokeWidth={stroke} />
      {text && <text x="50" y="50" dy="0.35em" textAnchor="middle" fontWeight="800" fontSize="20" fill={ink} fontFamily="inherit">{text}</text>}
    </svg>
  );
}

/** Marca fija de la app con los cuatro primeros colores de la paleta. */
export const BRAND_SLICES: Slice[] = ["#3A5BFF", "#F2542D", "#17A864", "#FFBE0B"].map((c) => ({ color: c, filled: true }));
