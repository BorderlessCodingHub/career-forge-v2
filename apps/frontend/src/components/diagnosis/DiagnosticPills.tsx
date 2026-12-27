"use client";

import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { PaywallPanel } from "@/components/billing/PaywallPanel";
import { InterviewRecap } from "@/components/diagnosis/InterviewRecap";
import { ProgressBar, SplitPage, StudioArt } from "@/components/studio";
import { Button } from "@/components/ui";
import { interviewRoundMessageKey } from "@/lib/diagnosis-interview";
import { trackMessageKey } from "@/lib/goal-copy";
import { useDiagnosisInterview } from "@/lib/hooks/useDiagnosisInterview";
import { getCvAttachment } from "@/lib/onboarding-session";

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
  const round = Math.max(1, roundCount);

  return (
    <SplitPage
      className="is-long"
      data-testid="diagnostic-pills"
      eyebrow={goalTitle}
      title={t(`headline.${intake.mode}`)}
      lead={t(`intro.${intake.mode}`)}
      art={<StudioArt goalId={intake.goalId} value={round + 1} />}
      aside={
        <InterviewRecap
          intake={intake}
          cvName={cvAttachment?.filename}
          streaming={streaming}
          streamPhaseLabel={streamPhaseLabel}
          mappingProgress={mappingProgress}
          activeKeys={activeKeys}
          analyzingKey={analyzingKey}
        />
      }
    >
      {paywall ? (
        <PaywallPanel checkoutAvailable={paywall.checkoutAvailable} />
      ) : (
        <form
          className="st-panel st-form"
          onSubmit={(event) => {
            event.preventDefault();
            void submitRound();
          }}
        >
          <div className="st-between">
            <p className="studio-tag">{t(`mode.${intake.mode}`)}</p>
            <small className="text-text-secondary">
              {t("roundOf", { round, total: maxRounds })}
            </small>
          </div>
          <ProgressBar value={progressPct} max={100} label={t("profileComplete")} />
          <h2>{t(interviewRoundMessageKey(roundCount, intake.mode))}</h2>

          {bootstrapping ? (
            <div className="st-stack" data-testid="diagnosis-bootstrapping">
              <div className="h-5 w-3/4 animate-pulse rounded bg-surface-elevated" />
              <div className="h-28 animate-pulse rounded-md bg-surface-elevated" />
              <p className="text-sm text-text-secondary" role="status">
                {streamPhaseLabel}
              </p>
            </div>
          ) : (
            <>
              {questions.map((question) => (
                <div key={question.id} className="st-field">
                  <p className="studio-tag">{question.topic}</p>
                  <label htmlFor={question.id}>{question.question}</label>
                  <textarea
                    id={question.id}
                    data-testid={`answer-${question.id}`}
                    rows={3}
                    placeholder={question.example_of_answer}
                    value={answers[question.id] ?? ""}
                    disabled={submitting}
                    onChange={(event) => setAnswer(question.id, event.target.value)}
                  />
                </div>
              ))}
              {submitting ? (
                <div
                  className="flex items-center gap-3 rounded-md bg-surface-elevated p-4 text-sm text-text-secondary"
                  data-testid="diagnosis-generating"
                  role="status"
                >
                  <span className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-accent-ink border-t-transparent" />
                  <span>
                    <strong className="text-text-primary">{t("processing")}</strong> {t("updatingMap")}
                  </span>
                </div>
              ) : (
                <>
                  <small className="text-text-secondary">
                    {t("questionsInRound", { count: questions.length })}
                  </small>
                  <Button
                    type="submit"
                    data-testid="submit-round"
                    disabled={!roundComplete || questions.length === 0}
                  >
                    {roundCount >= maxRounds ? t("generateDiagnosis") : t("nextRound")}
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </Button>
                </>
              )}
            </>
          )}
          {error && (
            <p role="alert" className="text-sm text-warning" data-testid="diagnosis-error">
              {error}
            </p>
          )}
        </form>
      )}
    </SplitPage>
  );
}
