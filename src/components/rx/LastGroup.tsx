"use client";
import { useEffect } from "react";

/** Recuerda en qué grupo estabas, para que perfil/ajustes y la portada te devuelvan ahí. */
export default function LastGroup({ slug }: { slug: string }) {
  useEffect(() => { document.cookie = `lastg=${encodeURIComponent(slug)}; path=/; max-age=31536000; samesite=lax`; }, [slug]);
  return null;
}
