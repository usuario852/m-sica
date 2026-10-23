"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { RxCover } from "./Bits";
import { kick } from "./Living";
import { buzz, chord, tick } from "@/lib/sfx";

/** Después de entregar: el vinilo entra en la funda con un golpe de luz y un acorde. */
export default function Delivered({ slug, url, title, label, text }: { slug: string; url: string | null; title: string; label: string; text: string }) {
  const router = useRouter();
  const [inn, setIn] = useState(false);
  const [open, setOpen] = useState(true);
  useEffect(() => {
    const a = requestAnimationFrame(() => requestAnimationFrame(() => setIn(true)));
    const t1 = setTimeout(() => { tick(300, 0.12, 0.09); buzz([15, 40, 25]); kick(); }, 750);
    const t2 = setTimeout(chord, 900);
    return () => { cancelAnimationFrame(a); clearTimeout(t1); clearTimeout(t2); };
  }, []);
  if (!open) return null;
  return (
    <div className={`deliv ${inn ? "in" : ""}`} role="dialog" aria-label="Reseña entregada">
      <div className="bg" />
      <div className="st2"><div className="dv"><div className="rvinyl" style={{ ["--label" as string]: label }} /></div><div className="slv"><RxCover url={url} title={title} /></div></div>
      <h2 className="disp">Entregada</h2>
      <p>{text}</p>
      <button className="rcta press" type="button" onClick={() => { setOpen(false); router.replace(`/g/${slug}`, { scroll: false }); }}>Volver a la semana</button>
    </div>
  );
}
