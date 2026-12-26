"use client";

import { useTranslations } from "next-intl";

import { ProductEntryGate } from "@/components/auth";
import { PrivacyPanel } from "@/components/privacy/PrivacyPanel";

export function PrivacyPage() {
  const t = useTranslations("privacyControls");
  return (
    <ProductEntryGate>
      <main className="mx-auto w-full max-w-xl px-6 py-10" data-testid="privacy">
        <p className="text-sm text-text-secondary">{t("label")}</p>
        <h1 className="mt-1 text-2xl font-semibold text-text-primary">{t("title")}</h1>
        <PrivacyPanel />
      </main>
    </ProductEntryGate>
  );
}
