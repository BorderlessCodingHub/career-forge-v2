"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { listShareLinks } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format-date";

/** Warns before links created without a deadline stop working. */
export function LegacyLinksNotice() {
  const t = useTranslations("sharePrivacy");
  const locale = useLocale();
  const [firstExpiry, setFirstExpiry] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    listShareLinks()
      .then((links) => {
        const dates = links.filter((link) => link.is_legacy).map((link) => link.expires_at);
        if (!ignore) setFirstExpiry(dates.sort()[0] ?? null);
      })
      .catch(() => {
        /* The Privacy page reports a failed load. The forge list still works. */
      });
    return () => { ignore = true; };
  }, []);

  if (!firstExpiry) return null;
  return (
    <p
      className="rounded-md border border-border bg-surface px-4 py-3 text-sm leading-6 text-text-secondary"
      data-testid="legacy-links-notice"
    >
      {t("legacyNotice", { date: formatDateTime(firstExpiry, locale) })}{" "}
      <Link href="/privacy" className="text-text-primary underline">{t("reviewLinks")}</Link>
    </p>
  );
}
