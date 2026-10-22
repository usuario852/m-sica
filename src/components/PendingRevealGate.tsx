"use client";
import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

/** El Wrapped real pendiente tiene prioridad incluso sobre enlaces directos a otras pantallas. */
export default function PendingRevealGate({ slug, cycleId }: { slug: string; cycleId: string | null }) {
  const path = usePathname();
  const router = useRouter();
  const navigated = useRef<string | null>(null);
  useEffect(() => {
    if (!cycleId || path.includes(`/g/${slug}/reveal/`) || navigated.current === cycleId) return;
    navigated.current = cycleId;
    router.replace(`/g/${slug}/reveal/${cycleId}`);
  }, [cycleId, path, router, slug]);
  return null;
}
