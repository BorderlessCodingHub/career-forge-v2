"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { Bench } from "@/components/bench";
import { SplitPage, StudioArt } from "@/components/studio";
import { Button } from "@/components/ui";
import { getBillingSummary } from "@/lib/api-client";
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

const MODES: DiagnosisMode[] = ["express", "personalized"];

const MIN_MOTIVATION = 20;

type GoalPickerProps = {
  /** The specialization she already follows. */
  suggestedGoal?: string | null;
  /** The specialization she chose on the bench before signing in. */
  chosenGoal?: string | null;
  startAt?: "bench" | "form";
};

export function GoalPicker({ suggestedGoal, chosenGoal, startAt = "bench" }: GoalPickerProps) {
  const router = useRouter();
  const t = useTranslations("goal");
  const [step, setStep] = useState(startAt);
  const heading = useRef<HTMLSpanElement>(null);
  const [goal, setGoal] = useState("rag-engineer");
  const [mode, setMode] = useState<DiagnosisMode>("personalized");
  const [motivation, setMotivation] = useState("");
  const [yearsXp, setYearsXp] = useState<YearsXpRange | "">("");
  const [weeklyHours, setWeeklyHours] = useState<number | null>(null);
  const [cv, setCv] = useState<CvAttachment | null>(null);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const known = (id?: string | null) => CAREER_GOALS.find((item) => item.id === id)?.id;
    setGoal((current) => known(chosenGoal) ?? getSelectedGoal() ?? known(suggestedGoal) ?? current);
    setMode(getDiagnosisMode());
    setMotivation(getMotivation());
    setYearsXp(getYearsXp() ?? "");
    setWeeklyHours(getWeeklyHours());
    setCv(getCvAttachment());
  }, [suggestedGoal, chosenGoal]);

  useEffect(() => {
    if (step === "form") heading.current?.focus();
  }, [step]);

  useEffect(() => {
    if (step !== "form") return;
    // Say it before she fills the form. If this fails, the server still decides.
    let left = false;
    getBillingSummary()
      .then((summary) => {
        if (!left && !summary.can_create) router.replace("/account/subscription");
      })
      .catch(() => undefined);
    return () => {
      left = true;
    };
  }, [step, router]);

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

  if (step === "bench") {
    return <Bench goalId={goal} onGoal={setGoal} onStart={() => setStep("form")} />;
  }

  return (
    <SplitPage
      data-testid="goal-picker"
      back={
        <button type="button" className="st-back" onClick={() => setStep("bench")}>
          <ArrowLeft className="h-4 w-4" aria-hidden />
          {t("back")}
        </button>
      }
      eyebrow={goalKey ? t(goalKey) : goal}
      title={
        <span ref={heading} tabIndex={-1} className="outline-none">
          {t("startTitle")}
        </span>
      }
      lead={t("lead")}
      art={<StudioArt goalId={goal} />}
    >
      <form className="st-panel st-form" onSubmit={start} noValidate>
        <p className="studio-tag">{t("step")}</p>
        <h2 id="pace">{t("pace")}</h2>
        <div className="st-picks" role="group" aria-labelledby="pace">
          {MODES.map((id) => (
            <button
              key={id}
              type="button"
              data-testid={`mode-${id}`}
              aria-pressed={mode === id}
              onClick={() => setMode(id)}
            >
              {t(`mode.${id}.name`)}
              <small>{t(`mode.${id}.note`)}</small>
            </button>
          ))}
        </div>

        <div className="st-field">
          <label htmlFor="motivation">{t("why")}</label>
          <textarea
            id="motivation"
            data-testid="motivation-input"
            rows={3}
            placeholder={goalKey ? t(`motivationExample.${goalKey}`) : t("motivationPlaceholder")}
            value={motivation}
            maxLength={280}
            aria-invalid={touched && short}
            aria-describedby={touched && short ? "motivation-error" : "motivation-count"}
            onChange={(event) => setMotivation(event.target.value)}
          />
          {touched && short ? (
            <p id="motivation-error" className="text-sm text-warning">
              {t("motivationShort")}
            </p>
          ) : (
            <small id="motivation-count" className="text-right text-text-secondary">
              {motivation.length}/280
            </small>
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

        <div className="st-field">
          <p>{t("resume")}</p>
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

        <Button type="submit" data-testid="start-diagnosis">
          {t(`mode.${mode}.start`)}
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Button>
      </form>
    </SplitPage>
  );
}
