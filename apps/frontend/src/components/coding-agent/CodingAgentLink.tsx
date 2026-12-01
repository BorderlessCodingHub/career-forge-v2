"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { hasEmailIdentity } from "@/lib/user-session";

const quietClass =
  "inline-flex items-center text-sm font-medium text-text-secondary transition hover:text-text-primary";

export function CodingAgentLink() {
  const t = useTranslations("codingAgent");
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setVisible(hasEmailIdentity());
  }, []);

  if (!visible) return null;

  return (
    <Link href="/coding-agent" className={quietClass} data-testid="coding-agent-link">
      {t("link")}
    </Link>
  );
}
