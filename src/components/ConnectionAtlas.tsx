"use client";

import { useState } from "react";
import type { ResearchConnection, ConnectionKind } from "@/lib/ai/research";
import styles from "./ConnectionAtlas.module.css";

type Props = { artist: string; album: string; connections: ResearchConnection[] };
const TYPE: Record<ConnectionKind, { title: string; side: "before" | "after" }> = {
  influencia_recibida: { title: "Una influencia de", side: "before" },
  influencia_ejercida: { title: "Inspiró a", side: "after" },
  produccion: { title: "Producción", side: "after" },
  colaboracion: { title: "Colaboración", side: "after" },
  afinidad: { title: "Comparación de la crítica", side: "before" },
};

/** No pide APIs al navegar: reutiliza relaciones acompañadas de la fuente recuperada por el Rajao. */
export default function ConnectionAtlas({ artist, album, connections }: Props) {
  const [selectedKey, setSelectedKey] = useState(0);
  const safe = connections.slice(0, 10);
  if (!safe.length) return null; // No fabricar relaciones cuando la evidencia es insuficiente.
  const index = Math.min(selectedKey, safe.length - 1);
  const selected = safe[index];
  const before = safe.map((connection, i) => ({ connection, i })).filter((item) => TYPE[item.connection.kind].side === "before");
  const after = safe.map((connection, i) => ({ connection, i })).filter((item) => TYPE[item.connection.kind].side === "after");
  const renderNode = (item: { connection: ResearchConnection; i: number }) => (
    <button
      type="button"
      key={`${item.connection.kind}-${item.connection.artist}-${item.i}`}
      className={`${styles.node} ${item.i === index ? styles.active : ""}`}
      aria-pressed={item.i === index}
      onClick={() => setSelectedKey(item.i)}
    >
      <span className={styles.nodeKicker}>{TYPE[item.connection.kind].title}</span>
      <span className={styles.nodeName}>{item.connection.artist}</span>
      <span className={styles.nodeDot} aria-hidden="true" />
    </button>
  );
  return (
    <section className={`mag-sec ${styles.atlas}`} aria-labelledby="atlas-title">
      <p className="mag-kicker">El mapa del Rajao</p>
      <h2 className="mag-h" id="atlas-title">Conexiones musicales</h2>
      <p className={styles.intro}>Una puerta a otros sonidos. Toca un nombre para descubrir qué relación encontró El Rajao y de dónde sale.</p>
      <div className={styles.graph}>
        <div className={styles.side} aria-label="Influencias y comparaciones musicales">
          <span className={styles.sideTitle}>Hacia sus raíces</span>
          {before.length ? before.map(renderNode) : <span className={styles.none}>Aún sin conexiones documentadas</span>}
        </div>
        <div className={styles.center}>
          <span className={styles.disc} aria-hidden="true"><span /></span>
          <strong>{artist}</strong>
          <small>{album}</small>
        </div>
        <div className={styles.side} aria-label="Legado, producción y colaboraciones">
          <span className={styles.sideTitle}>Hacia su legado</span>
          {after.length ? after.map(renderNode) : <span className={styles.none}>Aún sin conexiones documentadas</span>}
        </div>
      </div>
      <div className={styles.detail} aria-live="polite" aria-atomic="true">
        <span className={styles.detailKind}>{TYPE[selected.kind].title}</span>
        <h3>{selected.artist}</h3>
        <p>{selected.detail}</p>
        <a href={selected.sourceUrl} target="_blank" rel="noopener noreferrer" className={styles.source}>
          Ver fuente: {selected.sourceTitle} <span aria-hidden="true">↗</span>
        </a>
      </div>
      <p className="mag-note">Son conexiones propuestas por el Rajao a partir de enlaces encontrados, no hechos comprobados de manera independiente. Una similitud musical no se presenta como influencia reconocida. Contrasta las afirmaciones importantes con la fuente.</p>
    </section>
  );
}
