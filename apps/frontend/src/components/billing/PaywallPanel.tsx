"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui";
import { startBillingCheckout } from "@/lib/api-client";

type PaywallPanelProps = {
  checkoutAvailable: boolean;
};

/** Shown when an external account has spent its included forge and has no subscription. */
export function PaywallPanel({ checkoutAvailable }: PaywallPanelProps) {
  const t = useTranslations("paywall");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubscribe() {
    setBusy(true);
    setError(null);
    try {
      const url = await startBillingCheckout();
      window.location.assign(url);
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : t("checkoutFailed"));
    }
  }

  return (
    <div
      className="st-panel ac-panel"
      data-testid="paywall-panel"
      role="status"
    >
      <p className="studio-tag">
        {t("eyebrow")}
      </p>
      <p className="text-text-primary">{t("body")}</p>
      <p className="ac-detail">{t("audience")}</p>
      {checkoutAvailable ? (
        <Button
          data-testid="paywall-subscribe"
          disabled={busy}
          onClick={() => void handleSubscribe()}
        >
          {busy ? t("opening") : t("subscribe")}
        </Button>
      ) : (
        <p className="ac-detail" data-testid="paywall-allowlist">
          {t("allowlist")}
        </p>
      )}
      {error ? (
        <p className="mt-3 text-sm text-danger" data-testid="paywall-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
