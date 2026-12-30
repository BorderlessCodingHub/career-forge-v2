"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import { OptionGroup, StudioArt } from "@/components/studio";
import { BENCH_POSITIONS, BENCH_START } from "@/lib/bench";
import { machineOf } from "@/lib/studio-art";

/** The same example, beside the exercises of a Node. */
export function MiniBench({ goalId }: { goalId?: string | null }) {
  const t = useTranslations("bench");
  const titleId = useId();
  const [value, setValue] = useState(BENCH_START);
  const machine = machineOf(goalId);

  return (
    <section className="st-mini" aria-labelledby={titleId} data-testid="mini-bench">
      <div>
        <StudioArt goalId={machine} value={value} compact />
      </div>
      <div>
        <p className="studio-tag">{t("experiment")}</p>
        <h3 id={titleId}>{t(`labs.${machine}.control`)}</h3>
        <OptionGroup labelledBy={titleId} options={BENCH_POSITIONS} value={value} onChange={setValue} />
        <p role="status">{t(`labs.${machine}.notes.${value}`)}</p>
      </div>
    </section>
  );
}
