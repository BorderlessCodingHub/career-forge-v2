"use client";

import { useTranslations } from "next-intl";

import { PageHeading } from "@/components/studio";
import { ProductEntryGate } from "@/components/auth";
import { PrivacyPanel } from "@/components/privacy/PrivacyPanel";

export function PrivacyPage() {
  const t = useTranslations("privacyControls");
  return (
    <ProductEntryGate>
      <main className="studio-page" data-width="text" data-testid="privacy">
        <PageHeading eyebrow={t("label")} title={t("title")} />
        <PrivacyPanel />
      </main>
    </ProductEntryGate>
  );
}
