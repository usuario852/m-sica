"use client";
import { useFormStatus } from "react-dom";

/** Botón de formulario que muestra que El Rajao está pensando mientras espera al servidor. */
export default function PendingButton({ children, pendingText, className = "btn big", ariaLabel }: { children: React.ReactNode; pendingText: string; className?: string; ariaLabel?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={className} type="submit" disabled={pending} aria-busy={pending} aria-label={ariaLabel}>
      {pending ? <><span className="dots3" aria-hidden="true"><i /><i /><i /></span>{pendingText}</> : children}
    </button>
  );
}
