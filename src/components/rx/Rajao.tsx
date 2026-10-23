/**
 * El Rajao: un vinilo con cara; la boca es la raja que parte el disco. Estilo «garabato vivo»:
 * plumón grueso con la línea que hierve (filtro #rx-boil, animado por <RajaoBoil/>).
 * Componente puro: sirve en el servidor y en el cliente.
 */
export type Face = "esceptico" | "contento" | "emocionado" | "indignado" | "pensando" | "dormido" | "sorprendido" | "decepcionado" | "euforico" | "tranquilo" | "enamorado";
export const FACES: [Face, string][] = [["esceptico", "Escéptico"], ["contento", "Contento"], ["emocionado", "Emocionado"], ["euforico", "Eufórico"], ["enamorado", "Enamorado"], ["tranquilo", "Tranquilo"], ["sorprendido", "Sorprendido"], ["pensando", "Pensando"], ["decepcionado", "Decepcionado"], ["indignado", "Indignado"], ["dormido", "Dormido"]];
/** Cómo se dice cada cara en una frase («quedó …»). */
export const FACE_WORD: Record<Face, string> = { esceptico: "escéptico", contento: "contento", emocionado: "emocionado", euforico: "eufórico", enamorado: "enamorado", tranquilo: "tranquilo", sorprendido: "sorprendido", pensando: "pensativo", decepcionado: "decepcionado", indignado: "indignado", dormido: "dormido" };

type Eyes = "arc" | "happy" | "heart";
const MX: Record<Face, { bl: string; br: string; m: string; mo: string; ey: number; look?: number; open?: string; eyes?: Eyes }> = {
  esceptico: { bl: "M66 76 L88 70", br: "M112 66 L136 76", m: "M66 128 L80 120 L94 130 L108 121 L122 129 L136 120", mo: "M66 130 L80 116 L94 134 L108 117 L122 133 L136 120", ey: 9 },
  contento: { bl: "M66 70 Q77 62 88 66", br: "M112 66 Q123 62 134 70", m: "M64 120 L78 134 L92 126 L106 136 L120 126 L136 134", mo: "M64 118 L78 140 L92 124 L106 142 L120 124 L136 134", ey: 8 },
  emocionado: { bl: "M66 60 Q77 50 88 56", br: "M112 56 Q123 50 134 60", m: "M66 122 L82 140 L98 126 L114 142 L130 124 L136 124", mo: "M66 120 L82 146 L98 124 L114 148 L130 122 L136 124", ey: 12, open: "M70 124 L84 146 L100 130 L116 148 L132 126 Z" },
  indignado: { bl: "M64 64 L90 78", br: "M110 78 L136 64", m: "M68 134 L82 124 L96 134 L110 124 L124 134 L136 126", mo: "M68 136 L82 118 L96 138 L110 118 L124 138 L136 126", ey: 7 },
  pensando: { bl: "M66 74 L88 72", br: "M112 60 Q123 54 134 58", m: "M76 128 L90 124 L104 128 L118 124 L136 126", mo: "M76 130 L90 120 L104 132 L118 120 L136 126", ey: 8, look: -4 },
  dormido: { bl: "M66 84 L88 84", br: "M112 84 L134 84", m: "M76 128 L92 126 L108 128 L124 126 L136 126", mo: "M76 130 L92 124 L108 130 L124 124 L136 126", ey: 0, eyes: "arc" },
  sorprendido: { bl: "M66 58 Q77 48 88 54", br: "M112 54 Q123 48 134 58", m: "M88 128 Q100 112 112 128 Q100 146 88 128 L136 126", mo: "M86 128 Q100 108 114 128 Q100 150 86 128 L136 126", ey: 12, open: "M89 128 Q100 114 111 128 Q100 144 89 128 Z" },
  decepcionado: { bl: "M66 72 L88 80", br: "M112 80 L134 72", m: "M68 136 L82 128 L96 132 L110 126 L124 132 L136 132", mo: "M68 138 L82 126 L96 134 L110 124 L124 134 L136 132", ey: 6, look: 4 },
  euforico: { bl: "M64 58 Q77 44 90 54", br: "M110 54 Q123 44 136 58", m: "M62 118 L80 146 L98 122 L116 150 L134 120 L136 120", mo: "M62 116 L80 152 L98 120 L116 156 L134 118 L136 120", ey: 0, eyes: "happy", open: "M66 120 L80 148 L98 126 L116 152 L132 122 Z" },
  tranquilo: { bl: "M66 74 Q77 70 88 72", br: "M112 72 Q123 70 134 74", m: "M72 124 Q90 136 108 128 Q122 122 136 126", mo: "M72 126 Q90 134 108 130 Q122 124 136 126", ey: 0, eyes: "arc" },
  enamorado: { bl: "M66 66 Q77 58 88 62", br: "M112 62 Q123 58 134 66", m: "M66 120 L80 134 L94 126 L108 136 L122 126 L136 130", mo: "M66 118 L80 138 L94 124 L108 140 L122 124 L136 130", ey: 0, eyes: "heart" },
};

export function isFace(x: unknown): x is Face { return typeof x === "string" && x in MX; }

/** Cara por defecto de cada persona (estable): para que no todos se vean iguales. */
export function defaultFace(id: string): Face {
  let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0;
  const pool: Face[] = ["esceptico", "contento", "pensando", "emocionado", "tranquilo", "sorprendido"];
  return pool[Math.abs(h) % pool.length];
}

export default function Rajao({ face = "esceptico", label = "#E5D79B", className = "", title }: { face?: Face; label?: string; className?: string; title?: string }) {
  const X = MX[face] ?? MX.esceptico;
  const endY = X.m.split(" ").slice(-1)[0];
  const lk = X.look ?? 0;
  return (
    <svg className={`rj ${className}`} data-e={face} viewBox="-10 -10 220 220" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <circle cx="104" cy="104" r="94" fill="#2a2730" />
      <circle cx="96" cy="103" r="58" style={{ fill: label }} />
      <g filter="url(#rx-boil)">
        <circle cx="100" cy="100" r="95" fill="none" stroke="#0c0b0e" strokeWidth="7" />
        <path d="M28 92 A72 72 0 0 1 60 40 M172 108 A72 72 0 0 1 144 160" stroke="#0c0b0e" strokeWidth="4" fill="none" strokeLinecap="round" />
        <path d="M40 60 A68 68 0 0 1 70 34" stroke="#fff" strokeOpacity=".28" strokeWidth="5" fill="none" strokeLinecap="round" />
        <circle cx="100" cy="100" r="60" fill="none" stroke="#0c0b0e" strokeWidth="7" />
        <g className="rj-eyes">
          {X.ey ? (
            <>
              <ellipse cx="80" cy="94" rx="7" ry={X.ey} fill="#111014" />
              <ellipse cx="120" cy="94" rx="7" ry={X.ey} fill="#111014" />
              <circle cx={82 + lk / 2} cy={90 + lk} r="2.2" fill="#fff" />
              <circle cx={122 + lk / 2} cy={90 + lk} r="2.2" fill="#fff" />
            </>
          ) : X.eyes === "happy" ? <path d="M70 98 Q80 84 90 98 M110 98 Q120 84 130 98" className="ln" fill="none" />
            : X.eyes === "heart" ? <g className="rj-hearts"><path d="M80 104 L70 94 A6 6 0 0 1 80 86 A6 6 0 0 1 90 94 Z" fill="#e8344a" className="ln" /><path d="M120 104 L110 94 A6 6 0 0 1 120 86 A6 6 0 0 1 130 94 Z" fill="#e8344a" className="ln" /></g>
            : <path d="M70 96 Q80 104 90 96 M110 96 Q120 104 130 96" className="ln" fill="none" />}
        </g>
        <path d={X.bl} className="ln" fill="none" />
        <path d={X.br} className="ln" fill="none" />
        <circle cx="100" cy="110" r="4.5" fill="#111014" />
        {X.open && <path d={X.open} fill="#3A1418" className="ln" />}
        <path className="ln rj-m" d={X.m} data-m={X.m} data-mo={X.mo} fill="none" />
        <path d={`M136 ${endY} L156 116 L170 128 L196 118`} fill="none" style={{ stroke: label }} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        {face === "sorprendido" && <path className="rj-fx" d="M150 40 L156 56 M166 46 L160 60 M176 62 L162 66" stroke={label} strokeWidth="5" strokeLinecap="round" />}
        {face === "decepcionado" && <path className="rj-fx rj-drop" d="M150 66 Q144 78 150 84 Q156 78 150 66 Z" fill="#7fc4ff" stroke="#0c0b0e" strokeWidth="3" />}
        {face === "euforico" && <g className="rj-fx"><path d="M28 40 l4 10 l10 4 l-10 4 l-4 10 l-4 -10 l-10 -4 l10 -4 Z" style={{ fill: label }} /><path d="M166 30 l3 7 l7 3 l-7 3 l-3 7 l-3 -7 l-7 -3 l7 -3 Z" style={{ fill: label }} /></g>}
        {face === "enamorado" && <path className="rj-fx rj-float" d="M160 70 L150 60 A6 6 0 0 1 160 52 A6 6 0 0 1 170 60 Z" fill="#e8344a" />}
        {face === "dormido" && <text className="rj-z" x="150" y="62" fontSize="26" fontWeight="900" fill={label} fontFamily="sans-serif">z</text>}
      </g>
    </svg>
  );
}

/** Filtros SVG compartidos (una sola vez por página). */
export function RajaoDefs() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <defs>
        <filter id="rx-boil" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence id="rx-boil-t" type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="2" />
          <feDisplacementMap in="SourceGraphic" scale="6" />
        </filter>
        <filter id="rx-boil-s" x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence id="rx-boil-ts" type="fractalNoise" baseFrequency="0.35" numOctaves="1" seed="2" />
          <feDisplacementMap in="SourceGraphic" scale="1.6" />
        </filter>
        {/* el mismo trazo, quieto: para la barra (que no repinte el vidrio a cada cuadro) */}
        <filter id="rx-rough" x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.35" numOctaves="1" seed="5" />
          <feDisplacementMap in="SourceGraphic" scale="1.4" />
        </filter>
      </defs>
    </svg>
  );
}

/** Íconos de la barra en el mismo trazo de garabato. */
export function NavIcon({ name }: { name: "semana" | "archivo" | "club" | "admin" }) {
  const P = {
    semana: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="2.5" /></>,
    archivo: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>,
    club: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2a6.5 6.5 0 0 1 3.5 5.8" /></>,
    admin: <><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2.2" /><circle cx="10" cy="17" r="2.2" /></>,
  }[name];
  return <svg viewBox="0 0 24 24" className="mi" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><g filter="url(#rx-rough)">{P}</g></svg>;
}
