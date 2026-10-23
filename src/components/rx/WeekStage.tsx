"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { RxCover } from "./Bits";
import { CarrierArt, useCarrier } from "./Carrier";

/**
 * Funda + objeto (vinilo, CD, cassette…, el que cada uno elija). Siempre asoma un poco al costado
 * y sale más a medida que el club entrega sus reseñas.
 */
export default function WeekStage({ href, url, title, out, label }: { href: string | null; url: string | null; title: string; out: number; label: string }) {
  const kind = useCarrier();
  const [o, setO] = useState(0);
  useEffect(() => { const id = requestAnimationFrame(() => requestAnimationFrame(() => setO(0.42 + 0.58 * out))); return () => cancelAnimationFrame(id); }, [out]);
  const sleeve = <RxCover url={url} title={title} priority />;
  const disc = kind === "vinilo" || kind === "vinilo-color" || kind === "cd";
  return (
    <div className="wk-stage">
      <div className={`vin k-${kind} ${disc ? "disc" : "box"}`} style={{ ["--out" as string]: o }}><CarrierArt kind={kind} label={label} /></div>
      {href ? <Link className="wk-sleeve press" href={href} aria-label={`Ficha de ${title}`}>{sleeve}</Link> : <div className="wk-sleeve">{sleeve}</div>}
    </div>
  );
}
