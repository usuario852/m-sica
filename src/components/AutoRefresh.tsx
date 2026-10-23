"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Mientras El Rajao escribe algo en segundo plano, la pantalla se actualiza sola hasta que aparece (o se rinde a los ~3 min). */
export default function AutoRefresh({ every = 6000, max = 30 }: { every?: number; max?: number }) {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const t = setInterval(() => { if (document.hidden) return; n++; router.refresh(); if (n >= max) clearInterval(t); }, every);
    return () => clearInterval(t);
  }, [router, every, max]);
  return null;
}
