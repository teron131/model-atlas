"use client";

/** The one full-screen dialog of the documentation: a phone opens its contents and its enlarged figures here. */

import { X } from "lucide-react";
import type { ReactNode } from "react";

import styles from "./methodology.module.css";

/** Open for as long as it is mounted; `onClose` also covers Escape and the phone's back gesture. */
export function ScreenDialog({
  label,
  actions,
  children,
  onClose,
}: {
  label: string;
  actions?: ReactNode;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <dialog
      ref={(dialog) => {
        // Strict Mode attaches the ref twice, and the second attach finds the dialog already open.
        if (dialog == null || dialog.open) return;
        dialog.showModal();
        // Focus rests on the dialog, or Safari rings its first link as though the reader had chosen it.
        dialog.focus();
      }}
      tabIndex={-1}
      className={styles.screenDialog}
      aria-label={label}
      onClose={onClose}
    >
      <form method="dialog">
        {actions}
        <button
          type="submit"
          className="dashboard-action-button"
          aria-label={`Close ${label.toLowerCase()}`}
          title="Close"
        >
          <X aria-hidden="true" />
        </button>
      </form>
      {children}
    </dialog>
  );
}
