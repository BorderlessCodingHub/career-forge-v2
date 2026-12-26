"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

import { useEmailIdentity } from "@/lib/use-email-identity";

export function PrivacyLink() {
  const t = useTranslations("privacyControls");
  const visible = useEmailIdentity();

  if (!visible) return null;

  return (
    <Link
      href="/privacy"
      className="inline-flex items-center text-sm font-medium text-text-secondary transition hover:text-text-primary"
      data-testid="privacy-link"
    >
      {t("link")}
    </Link>
  );
}
