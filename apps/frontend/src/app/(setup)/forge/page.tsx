"use client";

import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useCallback } from "react";

import { ProductEntryGate } from "@/components/auth";
import { ForgeEventLine, ForgeStages, ForgeTimeline } from "@/components/forge";
import { PaywallPanel } from "@/components/billing/PaywallPanel";
import { SoftGateWarningBanner } from "@/components/diagnosis/SoftGateWarningBanner";
import { ProgressBar, Sheet, SplitPage, StudioArt } from "@/components/studio";
import { Button, ButtonLink } from "@/components/ui";
import { startForgeRunFromProfile, streamForgeRun } from "@/lib/api-client";
import {
  extractGraphFromEvents,
  getForgeRunId,
  setForgeGraph,
  setForgeRunId,
  clearForgeSession,
} from "@/lib/forge-session";
import { FORGE_STAGES, forgeProgress } from "@/lib/forge-stages";
import { markVideoReferencesPending } from "@/lib/video-reference-watch";
import { getMotivation, getSelectedGoal, getStoredDiagnosis } from "@/lib/onboarding-session";
import { isPaywallError, type PaywallError } from "@/lib/paywall";
import type { DiagnosisResponse, RoadmapForgeEvent } from "@/types/contracts";

const STATUS_LABEL = {
  idle: "statusIdle",
  starting: "statusStarting",
  streaming: "statusStreaming",
  done: "statusDone",
  error: "statusError",
} as const;

function ForgePageContent() {
  const t = useTranslations("forge");
  const router = useRouter();
  const [events, setEvents] = useState<RoadmapForgeEvent[]>([]);
  const [status, setStatus] = useState<"idle" | "starting" | "streaming" | "done" | "error">(
    "idle",
  );
  const [error, setError] = useState<string | null>(null);
  const [paywall, setPaywall] = useState<PaywallError | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  // The browser session is only there after the first render.
  const [stored, setStored] = useState<DiagnosisResponse | null>(null);
  useEffect(() => setStored(getStoredDiagnosis()), []);
  const softGateWarning = stored?.soft_gated ? stored.soft_gate_warning : null;
  const startedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const finishForge = useCallback(
    (collected: RoadmapForgeEvent[]) => {
      const graph = extractGraphFromEvents(collected);
      if (graph) {
        setForgeGraph(graph);
        markVideoReferencesPending();
      }
      setStatus("done");
      if (timerRef.current) clearInterval(timerRef.current);
    },
    [],
  );

  const connectStream = useCallback(
    async (runId: string) => {
      setStatus("streaming");
      let sawStreamError = false;

      try {
        const collected = await streamForgeRun(runId, {
          onEvent: (event) => {
            setEvents((previous) => [...previous, event]);
          },
          onComplete: (allEvents) => {
            finishForge(allEvents);
          },
          onError: () => {
            sawStreamError = true;
            setError(t("streamInterrupted"));
            setStatus("error");
            if (timerRef.current) clearInterval(timerRef.current);
          },
        });

        if (sawStreamError) return;

        if (collected.length > 0 && !collected.some((event) => event.type === "graph_ready")) {
          setError(t("endedEarly"));
          setStatus("error");
          if (timerRef.current) clearInterval(timerRef.current);
        }
      } catch (err) {
        if (sawStreamError) return;
        throw err;
      }
    },
    [finishForge, t],
  );

  const startForge = useCallback(async () => {
    setStatus("starting");
    setError(null);
    setPaywall(null);
    setEvents([]);
    timerRef.current = setInterval(() => setElapsedSec((s) => s + 1), 1000);

    try {
      const existingRunId = getForgeRunId();
      const runId = existingRunId
        ? existingRunId
        : (await startForgeRunFromProfile()).run_id;

      if (!existingRunId) {
        setForgeRunId(runId);
      }

      await connectStream(runId);
    } catch (err) {
      if (isPaywallError(err)) {
        setPaywall(err);
        setStatus("error");
        if (timerRef.current) clearInterval(timerRef.current);
        return;
      }
      const message = err instanceof Error ? err.message : "";
      if (message.includes("404")) {
        router.replace("/onboarding/edit");
        return;
      }
      setError(t("streamInterrupted"));
      setStatus("error");
      if (timerRef.current) clearInterval(timerRef.current);
    }
  }, [connectStream, router, t]);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void startForge();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [startForge]);

  const progress = forgeProgress(events);
  const done = status === "done";
  const title = done ? "doneTitle" : status === "error" ? "pausedTitle" : "title";

  return (
    <SplitPage
      className="st-live is-long"
      data-screen="forge-stream"
      eyebrow={
        <>
          {t("eyebrow")} / {t(STATUS_LABEL[status])} / <span className="tabular-nums">{elapsedSec}s</span>
        </>
      }
      title={t(title)}
      lead={done || status === "error" ? undefined : t("liveLead")}
      aside={
        <Sheet>
        <StudioArt
          goalId={getSelectedGoal()}
          value={Math.min(progress.done + 1, 4)}
          compact={done}
        />
        </Sheet>
      }
    >
      <div className="st-stack">
        <p className="studio-tag" role="status">
          {t("stage.count", {
            done: String(progress.done).padStart(2, "0"),
            total: String(FORGE_STAGES.length).padStart(2, "0"),
          })}
        </p>
        <ProgressBar value={progress.done} max={FORGE_STAGES.length} label={t("stage.progress")} />
        {softGateWarning ? (
          <SoftGateWarningBanner warning={softGateWarning} testId="soft-gate-warning-forge" />
        ) : null}
        <ForgeStages
          progress={progress}
          aim={getMotivation()}
          priority={stored?.starting_priorities[0]}
        />

        {paywall ? <PaywallPanel checkoutAvailable={paywall.checkoutAvailable} /> : null}
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}

        {status === "error" && !paywall && (
          <div className="st-row">
            <Button
              onClick={() => {
                clearForgeSession();
                void startForge();
              }}
            >
              {t("tryAgain")}
            </Button>
            <ButtonLink href="/onboarding/edit" variant="quiet">
              {t("backToDiagnosis")}
            </ButtonLink>
          </div>
        )}
        {done && (
          <ButtonLink href="/forge/complete">
            {t("reveal")}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </ButtonLink>
        )}

        <details>
          <summary className="text-sm font-bold text-text-primary">{t("log")}</summary>
          <div className="mt-4">
            <ForgeTimeline>
              {events.map((event, index) => (
                <ForgeEventLine key={`${event.type}-${index}`} event={event} index={index} />
              ))}
              {(status === "starting" || status === "streaming") && events.length === 0 && (
                <li className="text-sm text-text-secondary">{t("connecting")}</li>
              )}
            </ForgeTimeline>
          </div>
        </details>
      </div>
    </SplitPage>
  );
}

export default function ForgePage() {
  return (
    <ProductEntryGate>
      <ForgePageContent />
    </ProductEntryGate>
  );
}
