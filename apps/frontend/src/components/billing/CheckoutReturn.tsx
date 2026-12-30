"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { SplitPage } from "@/components/studio";
import { ButtonLink } from "@/components/ui";
import { syncBillingSession } from "@/lib/api-client";

type CheckoutReturnProps = {
  billing: string | null;
  sessionId: string | null;
};

type SyncState = "pending" | "paid" | "failed";

export function CheckoutReturn({ billing, sessionId }: CheckoutReturnProps) {
  const t = useTranslations("billing");
  const cancelled = billing === "cancel";
  const [syncState, setSyncState] = useState<SyncState>("pending");

  useEffect(() => {
    if (cancelled || billing !== "success" || !sessionId) {
      if (!cancelled) setSyncState("failed");
      return;
    }
    let cancelledEffect = false;
    syncBillingSession(sessionId)
      .then(() => {
        if (!cancelledEffect) setSyncState("paid");
      })
      .catch(() => {
        if (!cancelledEffect) setSyncState("failed");
      });
    return () => {
      cancelledEffect = true;
    };
  }, [billing, cancelled, sessionId]);

  const showForgesLink = cancelled || syncState === "paid";
  const message = cancelled
    ? t("nothingCharged")
    : syncState === "paid"
      ? t("thanks")
      : syncState === "failed"
        ? t("confirmFailed")
        : null;

  return (
    <SplitPage
      eyebrow={t("eyebrow")}
      title={t(cancelled ? "cancelledTitle" : syncState === "paid" ? "activeTitle" : syncState === "failed" ? "failedTitle" : "checking")}
      lead={message}
    >
      <div className="st-panel ac-panel">
        <h2>{t("access")}</h2>
        <p className="ac-detail">{t("accessNote")}</p>
        <div className="ac-actions">
          {showForgesLink ? <ButtonLink href="/forges">{t("seeForges")}</ButtonLink> : null}
          <ButtonLink href="/account/subscription" variant="ghost">{t("manage")}</ButtonLink>
        </div>
      </div>
    </SplitPage>
  );
}
