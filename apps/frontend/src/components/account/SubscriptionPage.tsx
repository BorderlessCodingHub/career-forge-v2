"use client";

import { ArrowRight, CreditCard, ExternalLink, FileText, Layers, RefreshCw, Target } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import { usePrivateData } from "@/components/privacy/usePrivateData";
import { Button, ButtonLink } from "@/components/ui";
import { getBillingSummary, startBillingCheckout, startBillingPortal } from "@/lib/api-client";
import type { BillingSummary } from "@/types/contracts";

import { Panel, PrivateAccountScreen, Row } from "./parts";
import { Quota } from "./Quota";

type Money = { amount: number; currency: string };

/** Stripe keeps the smallest unit, and some currencies have no cents. */
export function formatMoney({ amount, currency }: Money, locale: string): string {
  const format = new Intl.NumberFormat(locale, { style: "currency", currency });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: amount % 10 ** digits === 0 ? 0 : digits,
  }).format(amount / 10 ** digits);
}

function formatDay(iso: string, locale: string): string {
  return new Date(iso).toLocaleDateString(locale, { dateStyle: "medium" });
}

export function SubscriptionPage() {
  const t = useTranslations("subscription");
  const ta = useTranslations("account");
  return (
    <PrivateAccountScreen
      back={{ href: "/account", label: ta("title") }}
      title={t("title")}
      lead={t("lead")}
      data-testid="subscription"
    >
      <Subscription />
    </PrivateAccountScreen>
  );
}

function Subscription() {
  const t = useTranslations("subscription");
  const locale = useLocale();
  const { data, failed, retry } = usePrivateData(getBillingSummary);
  if (!data) {
    return failed ? (
      <div className="ac-stack justify-items-start">
        <p role="alert">{t("loadFailed")}</p>
        <Button type="button" onClick={retry}>{t("retry")}</Button>
      </div>
    ) : (
      <p role="status">{t("loading")}</p>
    );
  }
  return (
    <div className="ac-grid">
      <div className="ac-stack">
        <Panel title={t("yourPlan")}>
          <Quota summary={data} />
          <ButtonLink href="/forges" variant="ghost">{t("seeTrails")}</ButtonLink>
        </Panel>
        <Panel title={t("receipts")}>
          {data.receipts.length > 0 ? (
            data.receipts.map((receipt) => (
              <Row
                key={`${receipt.paid_at}-${receipt.url}`}
                icon={FileText}
                label={formatDay(receipt.paid_at, locale)}
                detail={
                  receipt.url ? (
                    <a className="underline underline-offset-4" href={receipt.url} target="_blank" rel="noopener noreferrer">
                      {t("receipt")}
                    </a>
                  ) : null
                }
              >
                <b>{formatMoney(receipt, locale)}</b>
              </Row>
            ))
          ) : (
            <p className="ac-detail">{t(data.payment_data_failed ? "stripeFailed" : "noReceipts")}</p>
          )}
        </Panel>
      </div>
      <PlanPanel summary={data} />
    </div>
  );
}

function PlanPanel({ summary }: { summary: BillingSummary }) {
  const t = useTranslations("subscription");
  const locale = useLocale();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const { plan, used, limit, price, subscription } = summary;

  async function open(start: () => Promise<string>) {
    setState("busy");
    try {
      window.location.assign(await start());
    } catch {
      setState("failed");
    }
  }

  const create = (
    <ButtonLink href="/?new=1">
      {t("create")}
      <ArrowRight className="h-[17px] w-[17px]" aria-hidden />
    </ButtonLink>
  );
  const failure = state === "failed" ? <p role="alert" className="text-warning">{t("openFailed")}</p> : null;
  const monthly = price ? (
    <p className="ac-price">
      <b>{formatMoney(price, locale)}</b> {t(price.interval === "year" ? "perYear" : "perMonth")}
    </p>
  ) : null;

  const payment = (
    <Panel title={t("payment")}>
      {plan !== "individual" && !subscription?.ends_at ? <p className="ac-detail">{t("stillPaying")}</p> : null}
      {monthly}
      {summary.payment_data_failed ? <p className="ac-detail">{t("stripeFailed")}</p> : null}
      {subscription?.status === "past_due" ? (
        <p role="alert" className="text-warning">{t("pastDue")}</p>
      ) : null}
      {summary.portal_available ? (
        <Row
          icon={CreditCard}
          label={t("card")}
          detail={subscription?.card_last4 ? t("cardEnds", { digits: subscription.card_last4 }) : t("cardAtStripe")}
        >
          <Button type="button" variant="ghost" disabled={state === "busy"} onClick={() => void open(() => startBillingPortal("card"))}>
            {t("updateCard")}
          </Button>
        </Row>
      ) : (
        <p className="ac-detail">{t("teamAccess")}</p>
      )}
      {subscription?.ends_at || subscription?.renews_at ? (
        <Row
          icon={RefreshCw}
          label={t(subscription.ends_at ? "ends" : "renews")}
          detail={formatDay((subscription.ends_at ?? subscription.renews_at)!, locale)}
        />
      ) : null}
      {summary.portal_available && !subscription?.ends_at ? (
        <>
          <Button type="button" variant="quiet" className="ac-danger" disabled={state === "busy"} onClick={() => void open(() => startBillingPortal("cancel"))}>
            {t("cancelPlan")}
            <ExternalLink className="h-4 w-4" aria-hidden />
          </Button>
          <p className="ac-detail">{t("cancelNote")}</p>
        </>
      ) : null}
      {failure}
    </Panel>
  );

  if (plan === "base" || plan === "psp") {
    const full = limit !== null && used >= limit;
    return (
      <div className="ac-stack">
        <Panel title={t("borderless")}>
          <p className="ac-detail">{t(full ? "monthFull" : "borderlessNote")}</p>
          {full ? null : create}
        </Panel>
        {subscription || summary.payment_data_failed ? payment : null}
      </div>
    );
  }
  if (plan === "individual") return payment;
  if (used === 0) {
    return (
      <Panel title={t("firstFree")}>
        <p className="ac-detail">{t("firstFreeNote")}</p>
        {create}
      </Panel>
    );
  }
  return (
    <Panel title={t("plan.individual")}>
      <p className="ac-detail">{t("freeSpent")}</p>
      {monthly}
      <Row icon={Layers} label={t("moreTrails")} detail={t("moreTrailsNote")} />
      <Row icon={Target} label={t("moreDiagnosis")} detail={t("moreDiagnosisNote")} />
      {summary.checkout_available ? (
        <Button type="button" disabled={state === "busy"} data-testid="subscription-checkout" onClick={() => void open(startBillingCheckout)}>
          {t(state === "busy" ? "opening" : "subscribe")}
          <ArrowRight className="h-[17px] w-[17px]" aria-hidden />
        </Button>
      ) : (
        <p className="ac-detail">{t("notOpen")}</p>
      )}
      {failure}
    </Panel>
  );
}
