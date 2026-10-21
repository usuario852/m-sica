"use client";
import { useFormStatus } from "react-dom";
import { buzz, sfx } from "@/lib/sfx";

interface PendingButtonProps {
  children: React.ReactNode;
  pendingText: string;
  className?: string;
  ariaLabel?: string;
  name?: string;
  value?: string;
  disabled?: boolean;
  style?: React.CSSProperties;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
}

/** Botón de formulario con estado de carga, prevención de doble envío y feedback táctil/auditivo. */
export default function PendingButton({
  children,
  pendingText,
  className = "btn big",
  ariaLabel,
  name,
  value,
  disabled,
  style,
  onClick,
}: PendingButtonProps) {
  const { pending } = useFormStatus();

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!pending && !disabled) {
      sfx.click();
      buzz(8);
    }
    onClick?.(e);
  };

  return (
    <button
      className={className}
      type="submit"
      name={name}
      value={value}
      style={style}
      disabled={disabled || pending}
      aria-busy={pending}
      aria-label={ariaLabel}
      onClick={handleClick}
    >
      {pending ? (
        <>
          <span className="dots3" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          {pendingText}
        </>
      ) : (
        children
      )}
    </button>
  );
}
