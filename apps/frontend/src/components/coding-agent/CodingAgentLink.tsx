"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

import { useEmailIdentity } from "@/lib/use-email-identity";

const quietClass =
  "inline-flex items-center text-sm font-medium text-text-secondary transition hover:text-text-primary";

export function CodingAgentLink() {
  const t = useTranslations("codingAgent");
  const visible = useEmailIdentity();

  if (!visible) return null;

  return (
    <Link href="/coding-agent" className={quietClass} data-testid="coding-agent-link">
      {t("link")}
    </Link>
  );
}
