"use client";

import { useTranslations } from "next-intl";

import type { YearsXpRange } from "@/lib/onboarding-session";
import { yearMessageKey, YEARS_XP_OPTIONS } from "@/lib/years-xp";

const HOURS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 30, 40];

const field =
  "mt-2 h-12 w-full rounded-md border border-border bg-bg px-3 text-sm font-normal text-text-primary";

type ExperienceFieldsProps = {
  yearsXp: YearsXpRange | "";
  weeklyHours: number | null;
  hoursOptional?: boolean;
  /** Show what is missing. */
  errors?: boolean;
  onYearsXp: (value: YearsXpRange | "") => void;
  onWeeklyHours: (value: number | null) => void;
};

/** Experience and hours, before the diagnosis and again when she reviews it. */
export function ExperienceFields({
  yearsXp,
  weeklyHours,
  hoursOptional = false,
  errors = false,
  onYearsXp,
  onWeeklyHours,
}: ExperienceFieldsProps) {
  const t = useTranslations("goal");
  const hoursMissing = errors && !hoursOptional && weeklyHours === null;
  const yearsMissing = errors && !yearsXp;
  const hours = weeklyHours && !HOURS.includes(weeklyHours) ? [weeklyHours, ...HOURS] : HOURS;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <label htmlFor="years-xp" className="text-sm font-bold text-text-primary">
          {t("years")}
        </label>
        <select
          id="years-xp"
          data-testid="years-xp-select"
          className={field}
          value={yearsXp}
          aria-invalid={yearsMissing}
          aria-describedby={yearsMissing ? "years-error" : undefined}
          onChange={(event) => onYearsXp(event.target.value as YearsXpRange | "")}
        >
          <option value="">{t("yearsPlaceholder")}</option>
          {YEARS_XP_OPTIONS.map((option) => {
            const key = yearMessageKey(option.value);
            return (
              <option key={option.value} value={option.value}>
                {key ? t(key) : option.label}
              </option>
            );
          })}
        </select>
        {yearsMissing && (
          <p id="years-error" className="mt-2 text-sm text-warning">
            {t("yearsRequired")}
          </p>
        )}
      </div>
      <div>
        <label htmlFor="weekly-hours" className="text-sm font-bold text-text-primary">
          {t(hoursOptional ? "hoursOptional" : "hours")}
        </label>
        <select
          id="weekly-hours"
          data-testid="weekly-hours-select"
          className={field}
          value={weeklyHours ?? ""}
          aria-invalid={hoursMissing}
          aria-describedby={hoursMissing ? "hours-error" : undefined}
          onChange={(event) => onWeeklyHours(event.target.value ? Number(event.target.value) : null)}
        >
          <option value="">{t("yearsPlaceholder")}</option>
          {hours.map((value) => (
            <option key={value} value={value}>
              {t("hoursOption", { count: value })}
            </option>
          ))}
        </select>
        {hoursMissing && (
          <p id="hours-error" className="mt-2 text-sm text-warning">
            {t("hoursRequired")}
          </p>
        )}
      </div>
    </div>
  );
}
