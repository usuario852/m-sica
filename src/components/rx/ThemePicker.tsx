"use client";
import { useState, useTransition } from "react";
import { themeAction } from "@/app/actions";

/** Tema: se aplica en el momento (sin recargar) y se guarda en segundo plano. */
export function applyTheme(t: string) {
  document.documentElement.dataset.theme = t;
  window.dispatchEvent(new Event("rx-theme"));
}
export default function ThemePicker({ current }: { current: string }) {
  const [v, setV] = useState(current);
  const [, start] = useTransition();
  return (
    <select id="theme" name="theme" value={v} onChange={(e) => { const t = e.target.value; setV(t); applyTheme(t); start(async () => { await themeAction(t).catch(() => null); }); }}>
      <option value="system">Como el teléfono</option>
      <option value="light">Claro</option>
      <option value="dark">Oscuro</option>
    </select>
  );
}
