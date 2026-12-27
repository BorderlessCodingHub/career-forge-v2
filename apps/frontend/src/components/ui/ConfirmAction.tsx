"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import { Button } from "./Button";
import { InlineConfirm } from "./InlineConfirm";

type ConfirmActionProps = {
  children: ReactNode;
  prompt: string;
  cancelLabel: string;
  confirmLabel: string;
  disabled?: boolean;
  className?: string;
  /** Resolves to whether it worked. The question stays open when it did not. */
  onConfirm: () => Promise<boolean>;
};

/** A button that turns into its own confirmation. Cancel gives the focus back to it. */
export function ConfirmAction({
  children,
  prompt,
  cancelLabel,
  confirmLabel,
  disabled = false,
  className = "",
  onConfirm,
}: ConfirmActionProps) {
  const [state, setState] = useState<"idle" | "asking" | "busy">("idle");
  const trigger = useRef<HTMLSpanElement>(null);
  const cancelled = useRef(false);

  useEffect(() => {
    if (state !== "idle" || !cancelled.current) return;
    cancelled.current = false;
    trigger.current?.querySelector("button")?.focus();
  }, [state]);

  if (state === "idle") {
    return (
      <span ref={trigger} className={`block ${className}`}>
        <Button type="button" variant="ghost" disabled={disabled} onClick={() => setState("asking")}>
          {children}
        </Button>
      </span>
    );
  }
  return (
    <InlineConfirm
      prompt={prompt}
      cancelLabel={cancelLabel}
      confirmLabel={confirmLabel}
      busy={state === "busy"}
      onCancel={() => {
        cancelled.current = true;
        setState("idle");
      }}
      onConfirm={() => {
        setState("busy");
        void onConfirm().then((worked) => setState(worked ? "idle" : "asking"));
      }}
    />
  );
}
