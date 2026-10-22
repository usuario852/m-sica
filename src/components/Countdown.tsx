"use client";
import { useEffect, useState } from "react";

export default function Countdown({ target }: { target: string }) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const targetMs = new Date(target).getTime();
    const update = () => setNow(Date.now());

    // Si falta menos de 1 hora, actualiza cada segundo para máxima emoción
    const diff = targetMs - Date.now();
    const intervalMs = diff > 0 && diff < 3_600_000 ? 1000 : 15_000;
    const id = setInterval(update, intervalMs);
    return () => clearInterval(id);
  }, [target]);

  if (now === null) return <span className="count" aria-hidden="true">&nbsp;</span>;
  const ms = new Date(target).getTime() - now;
  if (ms <= 0) return <span className="count count-ended">Tiempo cumplido</span>;

  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);

  // Menos de 1 hora: cuenta regresiva segundo a segundo
  if (ms < 3_600_000) {
    return (
      <span className="count count-urgent" aria-label={`Faltan ${m} minutos y ${s} segundos para la revelación`}>
        {m}m {String(s).padStart(2, "0")}s
      </span>
    );
  }

  // Menos de 1 día
  if (d === 0) {
    return (
      <span className="count" aria-label={`Faltan ${h} horas y ${m} minutos`}>
        {h} h {m} min
      </span>
    );
  }

  // Más de 1 día
  return (
    <span className="count" aria-label={`Faltan ${d} días y ${h} horas`}>
      {d} d {h} h
    </span>
  );
}
