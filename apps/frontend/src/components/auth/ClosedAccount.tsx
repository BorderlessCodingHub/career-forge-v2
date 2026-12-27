"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { PrivacyPanel } from "@/components/privacy/PrivacyPanel";
import { PageHeading } from "@/components/studio/PageHeading";
import { Button } from "@/components/ui";
import { signOut } from "@/lib/user-session";

/** All that is left of an erased account: the receipt, and the way out. */
export function ClosedAccount() {
  const t = useTranslations("accountDeletion");
  const tp = useTranslations("privacyControls");
  const tc = useTranslations("chrome");
  const [busy, setBusy] = useState(false);

  return (
    <main className="studio-page" data-width="text" data-testid="closed-account">
      <PageHeading className="mb-0" eyebrow={tp("label")} title={t("closedTitle")} />
      <PrivacyPanel />
      <p className="mt-6 text-sm leading-6 text-text-secondary">{t("startOver")}</p>
      <Button
        type="button"
        variant="ghost"
        className="mt-4"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await signOut({ skipConfirm: true });
          setBusy(false);
        }}
      >
        {tc("signOut")}
      </Button>
    </main>
  );
}
