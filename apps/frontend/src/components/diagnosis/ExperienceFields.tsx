"use client";

import { useTranslations } from "next-intl";

import type { YearsXpRange } from "@/lib/onboarding-session";
import { yearMessageKey, YEARS_XP_OPTIONS } from "@/lib/years-xp";

const HOURS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 30, 40];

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
    <div className="st-picks">
      <div className="st-field">
        <label htmlFor="years-xp">
          {t("years")}
        </label>
        <select
          id="years-xp"
          data-testid="years-xp-select"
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
          <p id="years-error" className="text-sm text-warning">
            {t("yearsRequired")}
          </p>
        )}
      </div>
      <div className="st-field">
        <label htmlFor="weekly-hours">
          {t(hoursOptional ? "hoursOptional" : "hours")}
        </label>
        <select
          id="weekly-hours"
          data-testid="weekly-hours-select"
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
          <p id="hours-error" className="text-sm text-warning">
            {t("hoursRequired")}
          </p>
        )}
      </div>
    </div>
  );
}
