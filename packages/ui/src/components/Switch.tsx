"use client";

import type { ButtonHTMLAttributes } from "react";
import { cn } from "../lib/cn";

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange"> & {
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
};

export function Switch({ checked, label, onChange, className, disabled, ...rest }: Props) {
  return (
    <button
      {...rest}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={cn("lui-switch", className)}
      data-state={disabled ? "disabled" : checked ? "on" : "off"}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span className="lui-switch-track" aria-hidden="true">
        <span className="lui-switch-thumb" />
      </span>
      <span>{label}</span>
    </button>
  );
}
