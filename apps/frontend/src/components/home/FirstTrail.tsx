"use client";

import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";

import { PaywallPanel } from "@/components/billing/PaywallPanel";
import { SplitPage, StudioArt } from "@/components/studio";
import { Button, ButtonLink } from "@/components/ui";
import type { PaywallError } from "@/lib/paywall";

type FirstTrailProps = {
  hasDiagnosis: boolean;
  busy: boolean;
  paywall: PaywallError | null;
  onResume: () => void;
};

/** Início before the first roadmap. */
export function FirstTrail({ hasDiagnosis, busy, paywall, onResume }: FirstTrailProps) {
  const t = useTranslations("home");
  return (
    <SplitPage
      data-testid="first-trail"
      eyebrow={t("eyebrow")}
      title={t("firstTitle")}
      lead={t(hasDiagnosis ? "firstLeadDiagnosis" : "firstLead")}
      aside={
        <div className="st-row">
          <ButtonLink href="/?new=1" variant={paywall ? "ghost" : "primary"} data-testid="landing-new-forge">
            {t("openBench")}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </ButtonLink>
          {hasDiagnosis ? (
            <Button variant="ghost" data-testid="landing-reforge-profile" disabled={busy} onClick={onResume}>
              {t("resumeDiagnosis")}
            </Button>
          ) : null}
        </div>
      }
    >
      {paywall ? (
        <PaywallPanel checkoutAvailable={paywall.checkoutAvailable} />
      ) : (
        <StudioArt goalId="rag-engineer" />
      )}
    </SplitPage>
  );
}
