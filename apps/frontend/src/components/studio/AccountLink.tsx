"use client";

import Link from "next/link";
import { User } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { getMyProfile } from "@/lib/api-client";
import { initialsOf, PROFILE_CHANGED } from "@/lib/initials";

/** Her initials, and the way to everything about the account: language and sign out too. */
export function AccountLink({ current }: { current: boolean }) {
  const t = useTranslations("account");
  const [initials, setInitials] = useState("");

  useEffect(() => {
    let cancelled = false;
    function read() {
      void getMyProfile()
        .then((profile) => {
          if (!cancelled) setInitials(initialsOf(profile));
        })
        .catch(() => undefined);
    }
    read();
    window.addEventListener(PROFILE_CHANGED, read);
    return () => {
      cancelled = true;
      window.removeEventListener(PROFILE_CHANGED, read);
    };
  }, []);

  return (
    <Link
      href="/account"
      aria-label={t("title")}
      aria-current={current ? "true" : undefined}
      data-testid="account-link"
      className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface-elevated text-sm font-semibold text-text-primary transition hover:border-accent-ink aria-[current]:border-accent-ink"
    >
      {initials || <User className="h-[18px] w-[18px]" aria-hidden />}
    </Link>
  );
}
