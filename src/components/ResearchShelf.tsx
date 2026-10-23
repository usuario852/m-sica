"use client";

import { useState } from "react";
import type { ResearchFinding, ResearchKind } from "@/lib/ai/research";
import styles from "./ResearchShelf.module.css";

const CATEGORIES: { id: "all" | ResearchKind; label: string }[] = [
  { id: "all", label: "Todo" },
  { id: "grabacion", label: "Grabación" },
  { id: "contexto", label: "Contexto" },
  { id: "influencias", label: "Influencias" },
  { id: "recepcion", label: "Crítica" },
  { id: "canciones", label: "Canciones" },
  { id: "otros", label: "Más" },
];

/** Un fichero de pruebas y una fuente para cada dato; nunca muestra notas ocultas. */
export default function ResearchShelf({ findings }: { findings: ResearchFinding[] }) {
  const [active, setActive] = useState<"all" | ResearchKind>("all");
  if (!findings.length) return null;
  const categories = CATEGORIES.filter((c) => c.id === "all" || findings.some((x) => x.kind === c.id));
  const visible = active === "all" ? findings : findings.filter((x) => x.kind === active);
  return (
    <div className={styles.root}>
      <div className={styles.filters} role="group" aria-label="Filtrar hallazgos por tema">
        {categories.map((category) => (
          <button key={category.id} type="button" aria-pressed={active === category.id}
            className={`${styles.filter} ${active === category.id ? styles.selected : ""}`}
            onClick={() => setActive(category.id)}>
            {category.label}
          </button>
        ))}
      </div>
      <ol className={styles.entries} aria-live="polite">
        {visible.map((finding, i) => (
          <li className={styles.entry} key={`${finding.sourceUrl}-${finding.kind}-${i}`}>
            <span className={styles.number}>{String(i + 1).padStart(2, "0")}</span>
            <div className={styles.text}>
              <p>{finding.fact}</p>
              <a href={finding.sourceUrl} target="_blank" rel="noopener noreferrer">{finding.sourceTitle} <span aria-hidden="true">↗</span></a>
            </div>
          </li>
        ))}
      </ol>
      <p className="mag-note">El Rajao enlazó estos datos a páginas encontradas en su búsqueda. La presencia de un enlace no constituye una comprobación independiente de cada frase.</p>
    </div>
  );
}
