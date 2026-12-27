"use client";

import { ArrowRight, Gauge, MessagesSquare, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { PageHeading, StudioArt } from "@/components/studio";
import { Button } from "@/components/ui";
import { trackMessageKey } from "@/lib/goal-copy";
import { CAREER_GOALS } from "@/lib/onboarding-data";
import {
  beginDiagnosis,
  clearCvAttachment,
  getCvAttachment,
  getDiagnosisMode,
  getMotivation,
  getSelectedGoal,
  getWeeklyHours,
  getYearsXp,
  setCvAttachment,
  type CvAttachment,
  type YearsXpRange,
} from "@/lib/onboarding-session";
import type { DiagnosisMode } from "@/types/contracts";

import { CvDropzone } from "./CvDropzone";
import { ExperienceFields } from "./ExperienceFields";

const MODES: { id: DiagnosisMode; icon: LucideIcon }[] = [
  { id: "express", icon: Gauge },
  { id: "personalized", icon: MessagesSquare },
];

const MIN_MOTIVATION = 20;

const choice =
  "rounded-md border p-4 text-left transition aria-pressed:border-accent-ink aria-pressed:bg-surface-selected border-border hover:border-text-muted";

type GoalPickerProps = {
  /** The specialization she already follows. */
  suggestedGoal?: string | null;
};

export function GoalPicker({ suggestedGoal }: GoalPickerProps) {
  const router = useRouter();
  const t = useTranslations("goal");
  const [goal, setGoal] = useState("rag-engineer");
  const [mode, setMode] = useState<DiagnosisMode>("personalized");
  const [motivation, setMotivation] = useState("");
  const [yearsXp, setYearsXp] = useState<YearsXpRange | "">("");
  const [weeklyHours, setWeeklyHours] = useState<number | null>(null);
  const [cv, setCv] = useState<CvAttachment | null>(null);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const known = CAREER_GOALS.find((item) => item.id === suggestedGoal)?.id;
    setGoal((current) => getSelectedGoal() ?? known ?? current);
    setMode(getDiagnosisMode());
    setMotivation(getMotivation());
    setYearsXp(getYearsXp() ?? "");
    setWeeklyHours(getWeeklyHours());
    setCv(getCvAttachment());
  }, [suggestedGoal]);

  const short = motivation.trim().length < MIN_MOTIVATION;
  const hoursMissing = mode === "express" && weeklyHours === null;
  const goalKey = trackMessageKey(goal);

  function start(event: React.FormEvent) {
    event.preventDefault();
    if (short || !yearsXp || hoursMissing) {
      setTouched(true);
      const first = short ? "motivation" : !yearsXp ? "years-xp" : "weekly-hours";
      document.getElementById(first)?.focus();
      return;
    }
    beginDiagnosis({ goalId: goal, motivation: motivation.trim(), yearsXp, weeklyHours, mode });
    router.push("/onboarding");
  }

  return (
    <main className="studio-page" data-testid="goal-picker">
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-[8%]">
        <div>
          <PageHeading className="mb-0" eyebrow={t("step")} title={t("title")} lead={t("lead")} />
          <div className="studio-sheet mx-auto mt-8 hidden max-w-md lg:block">
            <StudioArt goalId={goal} key={goal} className="studio-arrive" />
          </div>
        </div>

        <form
          className="space-y-6 rounded-card border border-border bg-surface p-5 sm:p-8"
          onSubmit={start}
          noValidate
        >
          <fieldset>
            <legend className="text-sm font-bold text-text-primary">{t("specialization")}</legend>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {CAREER_GOALS.map((item) => {
                const key = trackMessageKey(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`goal-${item.id}`}
                    aria-pressed={goal === item.id}
                    disabled={!item.active}
                    onClick={() => setGoal(item.id)}
                    className={`${choice} text-sm font-semibold text-text-primary`}
                  >
                    {key ? t(key) : item.title}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-sm font-bold text-text-primary">{t("pace")}</legend>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {MODES.map(({ id, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  data-testid={`mode-${id}`}
                  aria-pressed={mode === id}
                  onClick={() => setMode(id)}
                  className={choice}
                >
                  <span className="flex items-center gap-2 text-sm font-bold text-text-primary">
                    <Icon className="h-4 w-4 text-accent-ink" aria-hidden />
                    {t(`mode.${id}.name`)}
                  </span>
                  <span className="mt-1.5 block text-xs leading-5 text-text-secondary">
                    {t(`mode.${id}.note`)}
                  </span>
                </button>
              ))}
            </div>
          </fieldset>

          <div>
            <label
              htmlFor="motivation"
              className="flex items-center justify-between gap-3 text-sm font-bold text-text-primary"
            >
              {t("why")}
              <span className="font-normal text-text-muted">{motivation.length}/280</span>
            </label>
            <textarea
              id="motivation"
              data-testid="motivation-input"
              className="mt-2 min-h-24 w-full resize-y rounded-md border border-border bg-bg px-3.5 py-3 text-sm text-text-primary"
              placeholder={
                goalKey ? t(`motivationExample.${goalKey}`) : t("motivationPlaceholder")
              }
              value={motivation}
              maxLength={280}
              aria-invalid={touched && short}
              aria-describedby={touched && short ? "motivation-error" : undefined}
              onChange={(event) => setMotivation(event.target.value)}
            />
            {touched && short && (
              <p id="motivation-error" className="mt-2 text-sm text-warning">
                {t("motivationShort")}
              </p>
            )}
          </div>

          <ExperienceFields
            yearsXp={yearsXp}
            weeklyHours={weeklyHours}
            hoursOptional={mode !== "express"}
            onYearsXp={setYearsXp}
            onWeeklyHours={setWeeklyHours}
            errors={touched}
          />

          <div>
            <p className="text-sm font-bold text-text-primary">{t("resume")}</p>
            <CvDropzone
              attachment={cv}
              onAttach={(attachment) => {
                setCvAttachment(attachment);
                setCv(attachment);
              }}
              onRemove={() => {
                clearCvAttachment();
                setCv(null);
              }}
            />
          </div>

          <Button type="submit" className="w-full" data-testid="start-diagnosis">
            {t(`mode.${mode}.start`)}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Button>
        </form>
      </div>
    </main>
  );
}
