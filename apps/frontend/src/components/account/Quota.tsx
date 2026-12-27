"use client";

import { CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";

import type { BillingSummary } from "@/types/contracts";

/** Her plan and how much of it is used, by the same rules that allow a new roadmap. */
export function Quota({ summary }: { summary: BillingSummary }) {
  const t = useTranslations("subscription");
  const { plan, used, limit } = summary;
  const state = plan === "individual" ? "active" : plan === "free" ? "noCharge" : "included";
  return (
    <div className="ac-quota" data-testid="account-quota">
      <div className="ac-between">
        <b>{t(`plan.${plan}`)}</b>
        <span className="ac-status">
          <CircleCheck className="h-[15px] w-[15px]" aria-hidden />
          {t(state)}
        </span>
      </div>
      {limit === null ? (
        <p className="ac-detail">{t("unlimited")}</p>
      ) : (
        <>
          <div className="ac-meter" aria-hidden>
            {Array.from({ length: limit }, (_, index) => (
              <i key={index} className={index < used ? "used" : undefined} />
            ))}
          </div>
          <p className="ac-detail">{t(plan === "free" ? "freeUsed" : "monthUsed", { used, limit })}</p>
        </>
      )}
    </div>
  );
}
