"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { FileText, Menu } from "lucide-react";
import { useTranslations } from "next-intl";

import { SignOutButton } from "@/components/auth/SignOutButton";
import { CodingAgentLink } from "@/components/coding-agent/CodingAgentLink";
import { FeedbackLink } from "@/components/feedback/FeedbackLink";
import { LocaleSwitch } from "@/components/i18n/LocaleSwitch";
import { FundamentalsLink } from "@/components/layout/FundamentalsLink";
import { PrivacyLink } from "@/components/privacy/PrivacyLink";

export const learnerTopbarClass =
  "relative z-30 flex flex-nowrap items-center justify-between gap-6 overflow-visible border-b border-border bg-bg-sidebar px-5 py-3";

type LearnerTopbarActionsProps = {
  fundamentals?: boolean;
  feedback?: boolean;
  codingAgent?: boolean;
  mentorReport?: boolean;
  signOut?: boolean;
  children?: ReactNode;
};

function AccountCluster({
  fundamentals = false,
  feedback = false,
  codingAgent = false,
  mentorReport = false,
  signOut = false,
  children,
  stacked = false,
}: LearnerTopbarActionsProps & { stacked?: boolean }) {
  const t = useTranslations("chrome");
  const links = fundamentals || feedback || codingAgent;

  return (
    <div className={stacked ? "flex flex-col items-start gap-3" : "flex shrink-0 items-center gap-5"}>
      {links ? (
        <div className={stacked ? "flex flex-col items-start gap-3" : "flex items-center gap-4"}>
          {fundamentals ? <FundamentalsLink appearance="quiet" /> : null}
          {codingAgent ? <CodingAgentLink /> : null}
          {feedback ? <FeedbackLink appearance="quiet" /> : null}
        </div>
      ) : null}
      {mentorReport ? (
        <Link
          href="/report"
          className="inline-flex h-9 items-center gap-2 rounded-md bg-accent px-3 text-xs font-medium text-white transition hover:opacity-90"
          data-testid="mentor-report-link"
        >
          <FileText className="h-4 w-4" aria-hidden />
          <span>{t("mentorReport")}</span>
        </Link>
      ) : null}
      <div
        className={
          stacked
            ? "flex flex-col items-start gap-3 border-t border-border pt-3"
            : "flex items-center gap-3 border-l border-border pl-4"
        }
      >
        <LocaleSwitch />
        {signOut ? <PrivacyLink /> : null}
        {signOut ? <SignOutButton appearance="quiet" /> : null}
        {children}
      </div>
    </div>
  );
}

export function LearnerTopbarActions(props: LearnerTopbarActionsProps) {
  const t = useTranslations("chrome");
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  // The filled report action does not fit beside the text links below 1280px.
  const collapsed = props.mentorReport ? "xl:hidden" : "lg:hidden";
  const expanded = props.mentorReport ? "xl:flex" : "lg:flex";

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <>
      <div className={`relative ${collapsed}`} ref={rootRef}>
        <button
          type="button"
          className="inline-flex h-9 w-9 items-center justify-center rounded-md text-text-secondary transition hover:text-text-primary"
          aria-expanded={open}
          aria-controls={menuId}
          aria-label={t("accountMenu")}
          onClick={() => setOpen((current) => !current)}
        >
          <Menu className="h-5 w-5" aria-hidden />
        </button>
        {open ? (
          <div
            id={menuId}
            role="group"
            aria-label={t("accountMenu")}
            data-testid="learner-topbar-menu"
            className="absolute right-0 top-full z-20 mt-2 min-w-56 rounded-md border border-border bg-bg-sidebar p-4"
            onClick={(event) => {
              if ((event.target as HTMLElement).closest("a")) setOpen(false);
            }}
          >
            <AccountCluster {...props} stacked />
          </div>
        ) : null}
      </div>
      <div className={`hidden ${expanded}`} data-testid="learner-topbar-row">
        <AccountCluster {...props} />
      </div>
    </>
  );
}
