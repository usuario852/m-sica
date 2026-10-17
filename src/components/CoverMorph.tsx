"use client";
import { ViewTransition } from "react";

/** La portada viaja entre pantallas: el mismo nombre en el Inicio y en la ficha hace que el navegador la anime de un lugar al otro. */
export default function CoverMorph({ name, children }: { name: string; children: React.ReactNode }) {
  return <ViewTransition name={name}>{children}</ViewTransition>;
}
