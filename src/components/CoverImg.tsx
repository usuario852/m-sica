"use client";

/** Portada con respaldo: si la imagen falla, se sustituye por la portada generada del propio título. */
export default function CoverImg({ url, title, className, priority }: { url: string; title: string; className: string; priority?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={`Portada de ${title}`}
      className={className}
      referrerPolicy="no-referrer"
      decoding="async"
      fetchPriority={priority ? "high" : "auto"}
      onError={(e) => {
        const fallback = `/api/cover/${encodeURIComponent(title.slice(0, 80))}`;
        if (!e.currentTarget.src.includes("/api/cover/")) e.currentTarget.src = fallback;
      }}
    />
  );
}
