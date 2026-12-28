"use client";

import { ArrowRight, Sparkles, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { BackLink, ProgressBar, SplitPage } from "@/components/studio";
import { AssistantDrawer, type AssistantRole } from "@/components/assistant";
import { BrandLockup, Button, InlineConfirm } from "@/components/ui";
import { storeAdaptiveSession } from "@/lib/adaptive-session";
import {
  AttemptEndedError,
  getMockInterviewQuestions,
  getValidationQuestions,
  leaveAssessment,
  submitMockInterview,
  submitValidation,
} from "@/lib/api-client";
import { useElsewhere } from "@/lib/hooks/useElsewhere";
import { mapPath, nodePath } from "@/lib/study-path";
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
  const tStudy = useTranslations("study");
  const ModeIcon = MODE_ICONS[mode];
  const official = mode !== "practice";
  const copy = {
    ...MODE_CHROME[mode],
    title: t(`${mode}.name`),
    subtitle: t(`${mode}.purpose`),
    footer: t(`${mode}.effect`),
  };
  const answerNote = mode === "challenge" ? null : t("enterHint");
  const loadError = t("loadError");
  const router = useRouter();
  const elsewhere = useElsewhere(nodeId, roadmapId);
  const trailHref = mapPath(nodeId, elsewhere);
  const left = useRef(false);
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
  const [leaving, setLeaving] = useState(false);

  const loadQuestions = useCallback(async () => {
    setPhase("loading");
    setError(null);
    // The last attempt is over. A failure must not show it again.
    setQuestions([]);
    setAnswers({});
    setDraft("");
    try {
      if (mode === "practice") {
        const payload = await getMockInterviewQuestions(nodeId, roadmapId);
        setQuestions(payload.questions);
        setNodeTitle(payload.node_title);
        setSessionId(payload.session_id ?? null);
      } else {
        const payload = await getValidationQuestions(nodeId, mode, roadmapId);
        if (left.current) {
          // She gave up before it opened. Open, it would keep Tutor and Mentor paused.
          await leaveAssessment(nodeId, mode, payload.roadmap_id ?? null).catch(() => undefined);
          return;
        }
        setQuestions(payload.questions);
        setNodeTitle(payload.node_title);
        setSessionId(null);
        setStartedOn(payload.roadmap_id ?? null);
        setAttemptId(payload.attempt_id);
        setBrief(payload.brief ?? null);
        setThreshold(payload.pass_threshold);
      }
      setCurrentIndex(0);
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

  // The attempt has the whole screen, with its own way out.
  const immersive = phase !== "result";
  useEffect(() => {
    document.documentElement.toggleAttribute("data-studio-immersive", immersive);
    return () => document.documentElement.removeAttribute("data-studio-immersive");
  }, [immersive]);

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

    const next = questions[currentIndex + 1];
    if (next) {
      setDraft(nextAnswers[next.id] ?? "");
      setCurrentIndex(currentIndex + 1);
      return;
    }

    void submitAll(nextAnswers);
  };

  const goBack = () => {
    const previous = questions[currentIndex - 1];
    if (!currentQuestion || !previous) return;
    setAnswers({ ...answers, [currentQuestion.id]: draft });
    setDraft(answers[previous.id] ?? "");
    setCurrentIndex(currentIndex - 1);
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
    left.current = true;
    // While it loads there is nothing to end yet. The load ends it.
    if (mode !== "practice" && phase !== "loading") {
      await leaveAssessment(nodeId, mode, startedOn).catch(() => undefined);
    }
    router.push(trailHref);
  };

  const written = draft.trim() !== "" || Object.values(answers).some((answer) => answer.trim());
  const askToLeave = () => (written ? setLeaving(true) : void leave());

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
        <Sparkles className="h-4 w-4" aria-hidden />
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
        mode={mode}
        result={outcome.result}
        threshold={threshold}
        masteryScore={outcome.masteryScore}
        reviewRecommended={outcome.reviewRecommended}
        trailHref={trailHref}
        elsewhere={elsewhere}
        studyHref={nodePath("/study", nodeId, startedOn)}
        chooserHref={nodePath("/validate", nodeId, startedOn)}
        planUpdate={planUpdate}
        onRetry={() => {
          void loadQuestions();
        }}
      />
    );
  }

  const bar = (
    <header className="va-bar">
      <BrandLockup markSize={32} />
      <p className="studio-tag max-[600px]:hidden">{t(official ? "aloneTag" : "practiceTag")}</p>
      <Button
        variant="quiet"
        disabled={phase === "submitting"}
        onClick={askToLeave}
        data-testid="assessment-leave"
      >
        {t("giveUp")}
        <X className="h-4 w-4" aria-hidden />
      </Button>
    </header>
  );

  if (phase === "loading") {
    return (
      <>
        {bar}
        <main className="studio-page">
          <p role="status">{t("loading")}</p>
        </main>
      </>
    );
  }

  if (error && !currentQuestion) {
    return (
      <>
        {bar}
        <main className="studio-page">
          <p role="alert" className="text-danger">
            {error}
          </p>
          <div className="st-row mt-4">
            <Button onClick={() => void loadQuestions()} data-testid="assessment-reload">
              {t("reload")}
            </Button>
            <BackLink href={trailHref}>
              {elsewhere ? tStudy("backToTrails") : t("backToTrail")}
            </BackLink>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      {bar}
      <SplitPage
        className="va-wrap va-exam"
        data-screen={copy.screen}
        eyebrow={copy.title}
        title={nodeTitle}
        lead={copy.subtitle}
        aside={
          <>
            <div className="mt-4 space-y-1">
              {official && (
                <p className="va-note" data-testid="assessment-cutoff">
                  {t("cutoff", { threshold })}
                </p>
              )}
              <p className="va-note" data-testid="assessment-assistance">
                {t(official ? "assistPaused" : "assistOpen")}{" "}
                {official ? null : copy.footer}
              </p>
            </div>
            {brief && (
              <p className="va-file mt-4" data-testid="challenge-brief">
                {t("challengeBrief", { brief })}
              </p>
            )}
            {currentQuestion && (
              <div className="va-step">
                <div className="st-between">
                  <p className="studio-tag">
                    {t("questionOf", { current: currentIndex + 1, total: totalQuestions })}
                  </p>
                  <ModeIcon className="h-[19px] w-[19px]" aria-hidden />
                </div>
                <ProgressBar
                  value={currentIndex + 1}
                  max={totalQuestions}
                  label={t("questionProgress")}
                />
              </div>
            )}
            {!official && <div className="mt-6">{help}</div>}
          </>
        }
      >
        <div className="st-stack">
          {leaving && (
            <InlineConfirm
              prompt={t(official ? "leavePrompt" : "leavePracticePrompt")}
              cancelLabel={t("leaveCancel")}
              confirmLabel={t("leaveConfirm")}
              busy={false}
              onCancel={() => setLeaving(false)}
              onConfirm={() => void leave()}
            />
          )}
          {currentQuestion && (
            <div className="st-panel st-form">
              <p className="studio-tag">
                {t("questionIndex", {
                  index: String(currentIndex + 1).padStart(2, "0"),
                  label: questionLabel(currentQuestion.label),
                })}
                {isMockQuestion(currentQuestion) &&
                  currentQuestion.phase !== "base" &&
                  ` · ${t(currentQuestion.phase === "gap_probe" ? "phaseGap" : "phaseScenario")}`}
              </p>
              <h2 aria-live="polite" className="[overflow-wrap:anywhere]">
                {currentQuestion.prompt}
              </h2>
              {official && (
                <p className="va-note" data-testid="question-criterion">
                  {t("criterion", { criterion: currentQuestion.rubric_criterion })}
                </p>
              )}
              {currentQuestion.hint && (
                <p className="va-note">{t("hint", { hint: currentQuestion.hint })}</p>
              )}
              {isMcq && currentQuestion.options ? (
                <div className="va-options" data-testid={copy.answerTestId}>
                  {currentQuestion.options.map((option) => (
                    <button
                      key={option.letter}
                      type="button"
                      aria-pressed={draft.toUpperCase() === option.letter}
                      disabled={phase === "submitting"}
                      onClick={() => setDraft(option.letter)}
                      data-testid={`mock-interview-option-${option.letter}`}
                    >
                      <b>{option.letter}</b>
                      <span>{option.text}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div>
                  <textarea
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={handleAnswerKeyDown}
                    aria-label={currentQuestion.prompt}
                    placeholder={t("answerPlaceholder")}
                    disabled={phase === "submitting"}
                    rows={mode === "challenge" ? 10 : 6}
                    data-testid={copy.answerTestId}
                  />
                  <p className="mt-2 flex flex-wrap justify-between gap-x-4 text-xs">
                    <span>{t("charCount", { count: draft.length })}</span>
                    <span>{answerNote}</span>
                  </p>
                </div>
              )}
              {error && (
                <div role="alert" className="st-notice text-danger">
                  {error}
                  {ended && (
                    <Button
                      variant="ghost"
                      className="mt-3"
                      onClick={() => void reopen()}
                      data-testid="assessment-reopen"
                    >
                      {t("attemptReopen")}
                    </Button>
                  )}
                </div>
              )}
              <div className="st-between">
                {currentIndex > 0 ? (
                  <Button
                    variant="quiet"
                    disabled={phase === "submitting"}
                    onClick={goBack}
                    data-testid="assessment-previous"
                  >
                    {t("previousQuestion")}
                  </Button>
                ) : (
                  <span />
                )}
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
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Button>
              </div>
            </div>
          )}
        </div>
      </SplitPage>
    </>
  );
}
