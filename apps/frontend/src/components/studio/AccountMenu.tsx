"use client";

import Link from "next/link";
import { MessageSquare, ShieldCheck, Terminal, User } from "lucide-react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";

import { SignOutButton } from "@/components/auth/SignOutButton";
import { LocaleSwitch } from "@/components/i18n/LocaleSwitch";
import { getMyProfile } from "@/lib/api-client";

const itemClass =
  "flex min-h-11 items-center gap-3 rounded-md px-2 text-sm font-medium text-text-primary transition hover:bg-surface-elevated hover:text-accent-ink";

export function AccountMenu() {
  const t = useTranslations("chrome");
  const tAgent = useTranslations("codingAgent");
  const tPrivacy = useTranslations("privacyControls");
  const tFeedback = useTranslations("feedback");
  const pathname = usePathname();
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getMyProfile()
      .then((profile) => {
        if (!cancelled) setEmail(profile.email);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const from = pathname === "/feedback" ? "" : `?from=${encodeURIComponent(pathname)}`;

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface-elevated text-text-primary transition hover:border-accent-ink"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={t("accountMenu")}
        onClick={() => setOpen((shown) => !shown)}
      >
        <User className="h-[18px] w-[18px]" aria-hidden />
      </button>
      {open ? (
        <div
          id={menuId}
          role="group"
          aria-label={t("accountMenu")}
          data-testid="account-menu"
          className="absolute right-0 top-full z-20 mt-2 w-64 rounded-card border border-border bg-surface p-3 shadow-xl"
          onClick={(event) => {
            if ((event.target as HTMLElement).closest("a")) setOpen(false);
          }}
        >
          {email ? (
            <p className="truncate px-2 pb-2 text-sm text-text-secondary" title={email}>
              {email}
            </p>
          ) : null}
          <Link href="/coding-agent" className={itemClass}>
            <Terminal className="h-4 w-4 text-accent-ink" aria-hidden />
            {tAgent("link")}
          </Link>
          <Link href="/privacy" className={itemClass}>
            <ShieldCheck className="h-4 w-4 text-accent-ink" aria-hidden />
            {tPrivacy("link")}
          </Link>
          {email ? (
            <Link href={`/feedback${from}`} className={itemClass} data-testid="feedback-link">
              <MessageSquare className="h-4 w-4 text-accent-ink" aria-hidden />
              {tFeedback("link")}
            </Link>
          ) : null}
          <div className="mt-2 flex items-center justify-between gap-3 border-t border-border px-2 pt-3">
            <LocaleSwitch />
            <SignOutButton appearance="quiet" />
          </div>
        </div>
      ) : null}
    </div>
  );
}
