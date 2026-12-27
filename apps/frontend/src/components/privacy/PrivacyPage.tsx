"use client";

import { useTranslations } from "next-intl";

import { PrivateAccountScreen } from "@/components/account/parts";
import { PrivacyPanel } from "@/components/privacy/PrivacyPanel";

export function PrivacyPage() {
  const t = useTranslations("privacyControls");
  return (
    <PrivateAccountScreen
      back={{ href: "/account", label: t("label") }}
      title={t("title")}
      lead={t("lead")}
      data-testid="privacy"
    >
      <PrivacyPanel />
    </PrivateAccountScreen>
  );
}
