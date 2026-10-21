"use client";

import type { CSSProperties, ReactNode } from "react";
import { buzz } from "@/lib/sfx";

interface ConfirmButtonProps {
  children: ReactNode;
  confirmMessage: string;
  className?: string;
  style?: CSSProperties;
  name?: string;
  value?: string;
}

export default function ConfirmButton({
  children,
  confirmMessage,
  className = "btn danger small",
  style,
  name,
  value,
}: ConfirmButtonProps) {
  return (
    <button
      type="submit"
      name={name}
      value={value}
      className={className}
      style={style}
      onClick={(e) => {
        buzz(12);
        if (!window.confirm(confirmMessage)) {
          e.preventDefault();
        }
      }}
    >
      {children}
    </button>
  );
}
