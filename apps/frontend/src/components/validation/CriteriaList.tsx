import { CircleCheck, Target } from "lucide-react";
import { useTranslations } from "next-intl";

import type { CriterionScore } from "@/types/contracts";

/** What each criterion added to the grade. */
export function CriteriaList({
  criteria,
  threshold = 70,
}: {
  criteria: CriterionScore[];
  threshold?: number;
}) {
  const t = useTranslations("assess");
  return (
    <ol className="st-stack">
      {criteria.map((item, index) => {
        const met = item.score >= threshold;
        const Icon = met ? CircleCheck : Target;
        return (
          <li key={index} className={`va-check ${met ? "va-ok" : "va-miss"}`}>
            <Icon className="h-[19px] w-[19px]" aria-hidden />
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <b>
                {t(met ? "criterionMet" : "criterionReview")} · {item.score}/100
              </b>
              <p>{item.criterion}</p>
              {item.feedback && <p className="va-note">{item.feedback}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
