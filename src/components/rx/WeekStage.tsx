"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { RxCover } from "./Bits";

/** Funda + vinilo. El vinilo sale de la funda según cuántos ya entregaron (0 a 4 de 4). */
export default function WeekStage({ href, url, title, out, label }: { href: string | null; url: string | null; title: string; out: number; label: string }) {
  const [o, setO] = useState(0);
  useEffect(() => { const id = requestAnimationFrame(() => requestAnimationFrame(() => setO(out))); return () => cancelAnimationFrame(id); }, [out]);
  const sleeve = <RxCover url={url} title={title} priority />;
  return (
    <div className="wk-stage">
      <div className="vin" style={{ ["--out" as string]: o }}><div className="rvinyl" style={{ ["--label" as string]: label }} /></div>
      {href ? <Link className="wk-sleeve press" href={href} aria-label={`Ficha de ${title}`}>{sleeve}</Link> : <div className="wk-sleeve">{sleeve}</div>}
    </div>
  );
}
