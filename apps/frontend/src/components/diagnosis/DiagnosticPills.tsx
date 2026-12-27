"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { PaywallPanel } from "@/components/billing/PaywallPanel";
import { Button } from "@/components/ui";
import { OnboardingRecapSidebar } from "@/components/diagnosis/OnboardingRecapSidebar";
import { trackMessageKey } from "@/lib/goal-copy";
import { interviewRoundMessageKey } from "@/lib/diagnosis-interview";
import { getCvAttachment } from "@/lib/onboarding-session";
import { PageHeading } from "@/components/studio";
import { useDiagnosisInterview } from "@/lib/hooks/useDiagnosisInterview";

import { PillRound } from "./PillRound";

export function DiagnosticPills() {
  const t = useTranslations("diagnosis");
  const tGoal = useTranslations("goal");
  const {
    intake,
    questions,
    mappingProgress,
    answers,
    roundCount,
    bootstrapping,
    submitting,
    streaming,
    streamPhaseLabel,
    analyzingKey,
    error,
    paywall,
    activeKeys,
    roundComplete,
    progressPct,
    setAnswer,
    submitRound,
    maxRounds,
  } = useDiagnosisInterview();
  // Only to name it here. The file leaves this browser once the server reads it.
  const [cvAttachment] = useState(getCvAttachment);

  if (!intake) return null;

  const goalKey = trackMessageKey(intake.goalId);
  const goalTitle = goalKey ? tGoal(goalKey) : intake.goalId;
  const roundTitle = t(interviewRoundMessageKey(roundCount, intake.mode));

  return (
    <main
      className="studio-page"
      data-testid="diagnostic-pills"
    >
      <PageHeading
        eyebrow={t(`mode.${intake.mode}`)}
        title={t(`headline.${intake.mode}`)}
        lead={t(`intro.${intake.mode}`)}
      />
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <OnboardingRecapSidebar
          goalTitle={goalTitle}
          motivation={intake.motivation}
          yearsXp={intake.yearsXp}
          weeklyHours={intake.weeklyHours}
          cvAttachment={cvAttachment}
          bootstrapping={bootstrapping}
          streaming={streaming}
          streamPhaseLabel={streamPhaseLabel}
          roundCount={roundCount}
          progressPct={progressPct}
          mappingProgress={mappingProgress}
          activeKeys={activeKeys}
          analyzingKey={analyzingKey}
        />

        <section className="order-first rounded-card border border-border bg-surface p-5 sm:p-8 lg:order-none">
          {paywall ? (
            <PaywallPanel checkoutAvailable={paywall.checkoutAvailable} />
          ) : bootstrapping ? (
            <div className="space-y-4" data-testid="diagnosis-bootstrapping">
              <div className="h-6 w-40 animate-pulse rounded bg-surface-elevated" />
              <div className="h-4 w-full max-w-md animate-pulse rounded bg-surface-elevated" />
              <div className="mt-6 h-32 animate-pulse rounded-card bg-surface-elevated" />
              <p className="text-sm text-text-muted">{streamPhaseLabel}</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <PillRound label={roundTitle} />
              </div>

              <div className="mt-6 grid gap-4">
                {questions.map((question) => (
                  <div
                    key={question.id}
                    className="rounded-md border border-border-soft bg-surface-elevated p-4"
                  >
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                      <PillRound label={question.topic} />
                      <label
                        htmlFor={question.id}
                        className="text-base font-bold leading-7 text-text-primary"
                      >
                        {question.question}
                      </label>
                    </div>
                    <textarea
                      id={question.id}
                      data-testid={`answer-${question.id}`}
                      className="min-h-[96px] w-full resize-none rounded-md border border-border bg-bg px-3 py-2 text-sm text-text-primary outline-none ring-accent focus:ring-2"
                      placeholder={question.example_of_answer}
                      value={answers[question.id] ?? ""}
                      disabled={submitting}
                      onChange={(event) => setAnswer(question.id, event.target.value)}
                    />
                  </div>
                ))}
              </div>

              {submitting ? (
                <div
                  className="mt-6 flex items-center gap-3 rounded-md border border-border-soft bg-surface-elevated p-4"
                  data-testid="diagnosis-generating"
                  role="status"
                >
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-accent border-t-transparent" />
                  <div className="text-sm text-text-secondary">
                    <strong className="text-text-primary">{t("processing")}</strong>{" "}
                    {t("updatingMap")}
                  </div>
                </div>
              ) : (
                <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
                  <span className="text-sm text-text-muted">
                    {t("questionsInRound", { count: questions.length })}
                  </span>
                  <Button
                    data-testid="submit-round"
                    disabled={!roundComplete || questions.length === 0}
                    onClick={() => void submitRound()}
                  >
                    {roundCount >= maxRounds ? t("generateDiagnosis") : t("nextRound")}
                  </Button>
                </div>
              )}
            </>
          )}

          {error && (
            <p role="alert" className="mt-4 text-sm text-warning" data-testid="diagnosis-error">
              {error}
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
