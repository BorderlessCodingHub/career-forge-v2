"use client";

import { useId } from "react";

import { Button } from "./Button";

type InlineConfirmProps = {
  prompt: string;
  cancelLabel: string;
  confirmLabel: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

/** Asks in place before an action that cannot be undone. Cancel holds the focus.
 * No filled button here: the screen around it already has its main action (ADR-017 §6). */
export function InlineConfirm({
  prompt,
  cancelLabel,
  confirmLabel,
  busy,
  onCancel,
  onConfirm,
}: InlineConfirmProps) {
  const promptId = useId();
  return (
    <div
      role="group"
      aria-labelledby={promptId}
      aria-busy={busy}
      data-inline-confirm
      className="mt-3 rounded-md border border-border bg-surface p-4"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        // Only this question closes, not the panel around it.
        event.stopPropagation();
        if (!busy) onCancel();
      }}
    >
      <p id={promptId} className="text-sm leading-6 text-text-primary">
        {prompt}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" variant="ghost" autoFocus disabled={busy} onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </div>
  );
}
