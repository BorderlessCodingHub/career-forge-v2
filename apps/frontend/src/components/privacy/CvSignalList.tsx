"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";

import type { CvSignals } from "@/types/contracts";

const YEARS: Record<string, string> = {
  "0-1": "years0to1",
  "1-3": "years1to3",
  "3-5": "years3to5",
  "5+": "years5plus",
};
const LISTS = ["skills", "roles", "education", "evidence_snippets"] as const;

type CvSignalListProps = {
  signals: CvSignals;
  disabled?: boolean;
  /** The signals left once she takes one out. */
  onChange: (next: CvSignals) => void;
};

export function hasSignals(signals: CvSignals | null): signals is CvSignals {
  return Boolean(signals && (signals.years_hint || LISTS.some((name) => signals[name]?.length)));
}

/** Everything read in the résumé, each item with its own way out. */
export function CvSignalList({ signals, disabled = false, onChange }: CvSignalListProps) {
  const t = useTranslations("cvData");
  const ty = useTranslations("goal");
  const groups = [
    ...LISTS.map((name) => ({
      name,
      items: (signals[name] ?? []).map((text) => ({
        text,
        remove: () =>
          onChange({ ...signals, [name]: signals[name].filter((item) => item !== text) }),
      })),
    })),
    {
      name: "years" as const,
      items: signals.years_hint
        ? [
            {
              text: YEARS[signals.years_hint] ? ty(YEARS[signals.years_hint]) : signals.years_hint,
              remove: () => onChange({ ...signals, years_hint: null }),
            },
          ]
        : [],
    },
  ].filter((group) => group.items.length > 0);

  return (
    <dl className="space-y-4" data-testid="cv-signals">
      {groups.map((group) => (
        <div key={group.name}>
          <dt className="text-sm text-text-secondary">{t(group.name)}</dt>
          <dd className="mt-2">
            <ul className="flex flex-wrap gap-2">
              {group.items.map((item) => (
                <li
                  key={item.text}
                  className="flex min-w-0 items-center gap-1 rounded-md border border-border bg-surface py-1 pl-3 pr-1 text-sm text-text-primary"
                >
                  <span className="min-w-0 [overflow-wrap:anywhere]">{item.text}</span>
                  <button
                    type="button"
                    disabled={disabled}
                    aria-label={t("remove", { item: item.text })}
                    className="rounded p-1.5 text-text-secondary hover:text-text-primary disabled:opacity-50"
                    onClick={item.remove}
                  >
                    <X size={14} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </dd>
        </div>
      ))}
    </dl>
  );
}
