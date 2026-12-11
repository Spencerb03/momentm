"use client";
// A button that asks "Are you sure?" inline before acting.
// Used instead of the browser's confirm() popup, which some embedded browsers
// (like the editor's preview pane) block.

import { useState } from "react";

export default function ConfirmButton({
  label,
  question,
  confirmLabel = "Yes",
  onConfirm,
  danger = false,
  small = false,
  disabled = false,
  className = "",
}: {
  label: string;
  question: string;
  confirmLabel?: string;
  onConfirm: () => void | Promise<void>;
  danger?: boolean;
  small?: boolean;
  disabled?: boolean;
  /** Extra classes for the wrapper, e.g. "push-right". */
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const size = small ? " btn-small" : "";

  if (!open) {
    return (
      <span className={className}>
        <button
          type="button"
          className={`btn${danger ? " btn-danger" : ""}${size}`}
          disabled={disabled}
          onClick={() => setOpen(true)}
        >
          {label}
        </button>
      </span>
    );
  }

  return (
    <span className={`confirm-box ${className}`} role="group" aria-label="Confirm">
      <span className="confirm-question">{question}</span>
      <button
        type="button"
        className={`btn${danger ? " btn-danger" : " btn-primary"}${size}`}
        disabled={disabled}
        autoFocus
        onClick={async () => {
          setOpen(false);
          await onConfirm();
        }}
      >
        {confirmLabel}
      </button>
      <button type="button" className={`btn${size}`} onClick={() => setOpen(false)}>
        Cancel
      </button>
    </span>
  );
}
