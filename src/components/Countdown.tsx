"use client";
import { useEffect, useState } from "react";

export default function Countdown({ target }: { target: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  if (now === null) return <span className="count" aria-hidden="true">&nbsp;</span>;
  const ms = new Date(target).getTime() - now;
  if (ms <= 0) return <span className="count" style={{ fontSize: "1rem" }}>Fecha objetivo superada; esperando reseñas/autorización</span>;
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return (
    <span className="count" aria-label={`Faltan ${d} días, ${h} horas y ${m} minutos para la fecha objetivo`}>
      {d > 0 ? `${d} d ` : ""}
      {h} h {m} min
    </span>
  );
}
