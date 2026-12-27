"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { AssistantDrawer, type AssistantRole } from "@/components/assistant";
import { Button } from "@/components/ui";
import { storeAdaptiveSession } from "@/lib/adaptive-session";
import {
  AttemptEndedError,
  getMockInterviewQuestions,
  getValidationQuestions,
  leaveAssessment,
  submitMockInterview,
  submitValidation,
} from "@/lib/api-client";
import type {
  MockInterviewQuestion,
  PlanUpdateResponse,
  ValidationQuestion,
  ValidationResponse,
} from "@/types/contracts";

import { MODE_ICONS, type AssessmentMode } from "./AssessmentChooser";
import { ValidationResult } from "./ValidationResult";

type InterviewLoopProps = {
  nodeId: string;
  mode: AssessmentMode;
  /** Roadmap on screen when the attempt started. */
  roadmapId?: string | null;
};

type Phase = "loading" | "interview" | "submitting" | "result";

type InterviewQuestion = ValidationQuestion | MockInterviewQuestion;

type Outcome = { result: ValidationResponse; masteryScore: number; reviewRecommended: boolean };

const QUESTION_LABELS = [
  "concept",
  "application",
  "deepening",
  "solution",
  "decision",
  "verification",
] as const;

const MODE_CHROME: Record<
  AssessmentMode,
  {
    screen: string;
    answerTestId: string;
    submitTestId: string;
  }
> = {
  practice: {
    screen: "mock-interview-loop",
    answerTestId: "mock-interview-answer",
    submitTestId: "mock-interview-submit",
  },
  interview: {
    screen: "validation",
    answerTestId: "validation-answer",
    submitTestId: "validation-submit",
  },
  challenge: {
    screen: "validation-challenge",
    answerTestId: "validation-answer",
    submitTestId: "validation-submit",
  },
};

function isMockQuestion(question: InterviewQuestion): question is MockInterviewQuestion {
  return "phase" in question;
}

function hasMcqOptions(question: InterviewQuestion | undefined): question is MockInterviewQuestion {
  return Boolean(question && "options" in question && question.options && question.options.length > 0);
}

export function InterviewLoop({ nodeId, mode, roadmapId = null }: InterviewLoopProps) {
  const t = useTranslations("assess");
  const ModeIcon = MODE_ICONS[mode];
  const official = mode !== "practice";
  const copy = {
    ...MODE_CHROME[mode],
    title: t(`${mode}.name`),
    subtitle: t(`${mode}.purpose`),
    footer: t(`${mode}.effect`),
  };
  const loadError = t("loadError");
  const router = useRouter();
  const trailHref = `/roadmap?node=${encodeURIComponent(nodeId)}`;
  const [phase, setPhase] = useState<Phase>("loading");
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [nodeTitle, setNodeTitle] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState("");
  const [startedOn, setStartedOn] = useState<string | null>(roadmapId);
  const [brief, setBrief] = useState<string | null>(null);
  const [threshold, setThreshold] = useState(70);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [planUpdate, setPlanUpdate] = useState<PlanUpdateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [ended, setEnded] = useState(false);
  const [assistant, setAssistant] = useState<AssistantRole | null>(null);

  const loadQuestions = useCallback(async () => {
    setPhase("loading");
    setError(null);
    try {
      if (mode === "practice") {
        const payload = await getMockInterviewQuestions(nodeId, roadmapId);
        setQuestions(payload.questions);
        setNodeTitle(payload.node_title);
        setSessionId(payload.session_id ?? null);
      } else {
        const payload = await getValidationQuestions(nodeId, mode, roadmapId);
        setQuestions(payload.questions);
        setNodeTitle(payload.node_title);
        setSessionId(null);
        setStartedOn(payload.roadmap_id ?? null);
        setAttemptId(payload.attempt_id);
        setBrief(payload.brief ?? null);
        setThreshold(payload.pass_threshold);
      }
      setCurrentIndex(0);
      setAnswers({});
      setDraft("");
      setOutcome(null);
      setPlanUpdate(null);
      setEnded(false);
      setPhase("interview");
    } catch (err) {
      setError(err instanceof Error ? err.message : loadError);
      setPhase("interview");
    }
  }, [loadError, mode, nodeId, roadmapId]);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  const currentQuestion = questions[currentIndex];
  const totalQuestions = questions.length;
  const isMcq = mode === "practice" && hasMcqOptions(currentQuestion);
  const canAdvance =
    phase !== "submitting" && (isMcq ? draft.trim().length === 1 : draft.trim().length >= 10);

  const goNext = () => {
    if (!currentQuestion || !canAdvance) return;
    const answer = isMcq ? draft.trim().toUpperCase() : draft.trim();
    const nextAnswers = { ...answers, [currentQuestion.id]: answer };
    setAnswers(nextAnswers);

    if (currentIndex < questions.length - 1) {
      setDraft("");
      setCurrentIndex((index) => index + 1);
      return;
    }

    void submitAll(nextAnswers);
  };

  const submitAll = async (finalAnswers: Record<string, string>) => {
    setPhase("submitting");
    setError(null);
    try {
      const base = {
        node_id: nodeId,
        node_title: nodeTitle,
        roadmap_id: startedOn,
        answers: questions.map((question) => ({
          question_id: question.id,
          answer: finalAnswers[question.id] ?? "",
        })),
      };
      const response =
        mode === "practice"
          ? await submitMockInterview({ ...base, session_id: sessionId })
          : await submitValidation({ ...base, modality: mode, attempt_id: attemptId });
      setOutcome({
        result: response.validation,
        masteryScore: response.mastery_score,
        reviewRecommended: response.review_recommended ?? false,
      });
      if (response.plan_update && response.roadmap) {
        setPlanUpdate(response.plan_update);
        storeAdaptiveSession({
          plan: response.plan_update,
          roadmap: response.roadmap,
          nodeId,
        });
      }
      setPhase("result");
    } catch (err) {
      setEnded(err instanceof AttemptEndedError);
      setError(
        err instanceof AttemptEndedError
          ? t("attemptEnded")
          : err instanceof Error
            ? err.message
            : t("evaluateFailed"),
      );
      setPhase("interview");
    }
  };

  // Her answers stay on screen, so hours of writing are not lost.
  const reopen = async () => {
    if (mode === "practice") return;
    try {
      const payload = await getValidationQuestions(nodeId, mode, startedOn);
      setAttemptId(payload.attempt_id);
      setEnded(false);
      setError(null);
    } catch {
      setError(loadError);
    }
  };

  // Leaving brings Tutor and Mentor back. Closing the tab does it hours later.
  const leave = async () => {
    if (mode !== "practice") {
      await leaveAssessment(nodeId, mode, startedOn).catch(() => undefined);
    }
    router.push(trailHref);
  };

  const handleAnswerKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Code and test output have line breaks, so a challenge only moves on by the button.
    if (event.key === "Enter" && !event.shiftKey && mode !== "challenge") {
      event.preventDefault();
      goNext();
    }
  };

  const questionLabel = (label: string) => {
    const known = QUESTION_LABELS.find((item) => item === label);
    return known ? t(`labels.${known}`) : label;
  };

  // Practice and review have help. An official attempt does not.
  const help = (
    <>
      <Button
        variant="ghost"
        onClick={() => setAssistant("tutor")}
        data-testid="assessment-assistant"
      >
        {t("askTutor")}
      </Button>
      <AssistantDrawer
        role={assistant}
        onRole={setAssistant}
        onClose={() => setAssistant(null)}
        node={{ node_id: nodeId, title: nodeTitle }}
        roadmapId={startedOn}
      />
    </>
  );

  if (phase === "result" && outcome) {
    return (
      <ValidationResult
        help={help}
        nodeTitle={nodeTitle}
        result={outcome.result}
        official={official}
        threshold={threshold}
        masteryScore={outcome.masteryScore}
        reviewRecommended={outcome.reviewRecommended}
        practiceHref={`${trailHref}&from=practice`}
        planUpdate={planUpdate}
        onRetry={() => {
          void loadQuestions();
        }}
      />
    );
  }

  if (phase === "loading") {
    return <p className="py-20 text-center text-sm text-text-muted animate-pulse">{t("loading")}</p>;
  }

  if (error && !currentQuestion) {
    return (
      <div className="mx-auto max-w-lg py-20 text-center">
        <p className="text-sm text-danger">{error}</p>
        <Link href={trailHref} className="mt-4 inline-block">
          <Button variant="ghost">{t("backToTrail")}</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10" data-screen={copy.screen}>
      <div className="text-center">
        <h1 className="text-3xl font-semibold text-text-primary">{copy.title}</h1>
        <p className="mt-2 text-sm text-text-secondary">{copy.subtitle}</p>
        {official && (
          <p className="mt-2 text-sm font-medium text-text-primary" data-testid="assessment-cutoff">
            {t("cutoff", { threshold })}
          </p>
        )}
        <p className="mt-2 text-sm text-text-secondary" data-testid="assessment-assistance">
          {t(official ? "assistPaused" : "assistOpen")}
        </p>
      </div>

      {currentQuestion && (
        <>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-surface px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-accent/20 text-sm font-semibold text-accent">
                <ModeIcon className="h-5 w-5" aria-hidden />
              </div>
              <p className="font-medium text-text-primary">{nodeTitle}</p>
            </div>
            <div className="flex items-center gap-2 text-xs text-text-muted">
              <span>
                {t("questionOf", {
                  current: currentIndex + 1,
                  total: totalQuestions,
                })}
              </span>
              {questions.map((question, index) => (
                <span
                  key={question.id}
                  className={`h-2 w-2 rounded-full ${
                    index < currentIndex
                      ? "bg-success"
                      : index === currentIndex
                        ? "bg-accent"
                        : "bg-border"
                  }`}
                />
              ))}
            </div>
          </div>

          {brief && (
            <p className="mt-6 text-sm text-text-secondary" data-testid="challenge-brief">
              {t("challengeBrief", { brief })}
            </p>
          )}

          <div className="mt-6 rounded-md border border-border bg-surface-elevated p-6">
            <p className="text-xs uppercase tracking-widest text-text-muted">
              {t("questionIndex", {
                index: String(currentIndex + 1).padStart(2, "0"),
                label: questionLabel(currentQuestion.label),
              })}
              {isMockQuestion(currentQuestion) && currentQuestion.phase !== "base" && (
                <span className="ml-2 rounded bg-accent/20 px-1.5 py-0.5 text-accent">
                  {currentQuestion.phase === "gap_probe" ? t("phaseGap") : t("phaseScenario")}
                </span>
              )}
            </p>
            <p className="mt-3 text-lg text-text-primary">{currentQuestion.prompt}</p>
            {official && (
              <p className="mt-3 text-sm text-text-secondary" data-testid="question-criterion">
                {t("criterion", { criterion: currentQuestion.rubric_criterion })}
              </p>
            )}
            {currentQuestion.hint && (
              <p className="mt-2 text-sm text-text-muted">
                {t("hint", { hint: currentQuestion.hint })}
              </p>
            )}
          </div>

          <div className="mt-4">
            {isMcq && currentQuestion.options ? (
              <div className="space-y-3" data-testid={copy.answerTestId}>
                {currentQuestion.options.map((option) => {
                  const selected = draft.toUpperCase() === option.letter;
                  return (
                    <button
                      key={option.letter}
                      type="button"
                      disabled={phase === "submitting"}
                      onClick={() => setDraft(option.letter)}
                      className={`flex w-full items-start gap-3 rounded-md border px-4 py-3 text-left text-sm transition ${
                        selected
                          ? "border-accent bg-accent/10 text-text-primary"
                          : "border-border bg-surface text-text-secondary hover:border-accent/60"
                      }`}
                      data-testid={`mock-interview-option-${option.letter}`}
                    >
                      <span className="font-mono font-semibold text-accent">{option.letter}</span>
                      <span>{option.text}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <>
                <textarea
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={handleAnswerKeyDown}
                  aria-label={currentQuestion.prompt}
                  placeholder={t("answerPlaceholder")}
                  disabled={phase === "submitting"}
                  className="min-h-[160px] w-full resize-none rounded-md border border-border bg-surface px-4 py-3 text-sm text-text-primary placeholder:text-text-muted"
                  data-testid={copy.answerTestId}
                />
                <div className="mt-2 flex justify-between text-xs text-text-muted">
                  <span>{t("charCount", { count: draft.length })}</span>
                  <span>{mode === "challenge" ? null : t("enterHint")}</span>
                </div>
              </>
            )}
          </div>
        </>
      )}

      {error && (
        <p className="mt-4 rounded-md border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
          {error}
          {ended && (
            <button
              type="button"
              onClick={() => void reopen()}
              className="mt-2 block font-medium text-text-primary underline underline-offset-4"
              data-testid="assessment-reopen"
            >
              {t("attemptReopen")}
            </button>
          )}
        </p>
      )}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-text-muted">{copy.footer}</p>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            disabled={phase === "submitting"}
            onClick={() => void leave()}
            data-testid="assessment-leave"
          >
            {t("giveUp")}
          </Button>
          {!official && help}
          <Button
            disabled={!canAdvance || ended}
            onClick={goNext}
            data-testid={copy.submitTestId}
          >
            {phase === "submitting"
              ? t("evaluating")
              : currentIndex === questions.length - 1
                ? t("submitAnswers")
                : t("nextQuestion")}
          </Button>
        </div>
      </div>
    </div>
  );
}
