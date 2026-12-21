"use client";

import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import { cn } from "../lib/cn";

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
};

export function Dialog({ open, onClose, title, children, footer, className }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={cn("lui-dialog", className)}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={onClose}
      aria-labelledby="lui-dialog-title"
    >
      <div className="lui-dialog-head">
        <h2 id="lui-dialog-title">{title}</h2>
        <button type="button" className="lui-icon-btn" aria-label="Close dialog" onClick={onClose}>
          ×
        </button>
      </div>
      <div className="lui-dialog-body">{children}</div>
      {footer ? <div className="lui-dialog-footer">{footer}</div> : null}
    </dialog>
  );
}
