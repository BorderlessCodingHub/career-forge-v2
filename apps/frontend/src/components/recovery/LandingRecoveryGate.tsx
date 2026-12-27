"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { GoalPicker } from "@/components/diagnosis";
import { PaywallPanel } from "@/components/billing/PaywallPanel";
import { StudioHome } from "@/components/home/StudioHome";
import { PageHeading } from "@/components/studio";
import { Button, ButtonLink } from "@/components/ui";
import {
  getMyProfile,
  getRoadmap,
  getStudyDesk,
  listForges,
  openForge,
  startForgeRunFromProfile,
} from "@/lib/api-client";
import { setForgeRunId } from "@/lib/forge-session";
import { hydrateOnboardingFromProfile } from "@/lib/profile-reuse";
import { isPaywallError, type PaywallError } from "@/lib/paywall";
import type { ForgeArtifactSummary, RoadmapResponse, StudyDesk } from "@/types/contracts";

type GateState =
  | { status: "loading" }
  | { status: "empty"; hasDiagnosis: boolean }
  | {
      status: "ready";
      items: ForgeArtifactSummary[];
      hasDiagnosis: boolean;
      roadmap: RoadmapResponse | null;
      desk: StudyDesk | null;
    }
  | { status: "error"; message: string };

function pickContinueTarget(items: ForgeArtifactSummary[]): ForgeArtifactSummary {
  return items.find((item) => item.is_active) ?? items[0];
}

export function LandingRecoveryGate() {
  const router = useRouter();
  const t = useTranslations("recovery");
  const startingNew = useSearchParams().get("new") === "1";
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<GateState>({ status: "loading" });
  const [busy, setBusy] = useState(false);
  const [paywall, setPaywall] = useState<PaywallError | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [{ items }, profile] = await Promise.all([
          listForges(),
          getMyProfile().catch(() => null),
        ]);
        if (cancelled) return;
        const hasDiagnosis = Boolean(profile?.has_diagnosis);
        if (items.length === 0) {
          setState({ status: "empty", hasDiagnosis });
          return;
        }
        // Study answers for the active trail. Without one, she opens the last trail first.
        const active = pickContinueTarget(items).is_active;
        const [roadmap, desk] = active
          ? await Promise.all([
              getRoadmap().catch(() => null),
              getStudyDesk().catch(() => null),
            ])
          : [null, null];
        if (cancelled) return;
        setState({ status: "ready", items, hasDiagnosis, roadmap, desk });
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : t("failedLoad");
        setState({ status: "error", message });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [t, attempt]);

  async function handleContinue(items: ForgeArtifactSummary[]) {
    const target = pickContinueTarget(items);
    setBusy(true);
    try {
      await openForge(target.public_id);
      router.push("/roadmap");
    } catch (err) {
      setBusy(false);
      setState({
        status: "error",
        message: err instanceof Error ? err.message : t("failedOpen"),
      });
    }
  }

  async function handleReforgeFromProfile() {
    setBusy(true);
    setPaywall(null);
    try {
      const profile = await getMyProfile();
      if (!profile.has_diagnosis || !profile.diagnosis) {
        setBusy(false);
        setState({
          status: "error",
          message: t("noDiagnosis"),
        });
        return;
      }
      const hydrated = hydrateOnboardingFromProfile(profile);
      if (hydrated) {
        router.push("/onboarding/edit");
        return;
      }
      const forge = await startForgeRunFromProfile();
      setForgeRunId(forge.run_id);
      router.push("/forge");
    } catch (err) {
      setBusy(false);
      if (isPaywallError(err)) {
        setPaywall(err);
        return;
      }
      setState({
        status: "error",
        message:
          err instanceof Error
            ? err.message
            : t("failedStart"),
      });
    }
  }

  if (state.status === "loading") {
    return (
      <main className="studio-page" data-width="wide">
        <p className="text-text-secondary" data-testid="landing-recovery-loading">
          {t("checking")}
        </p>
      </main>
    );
  }

  if (state.status === "error") {
    if (startingNew) return <GoalPicker />;
    return (
      <main className="mx-auto w-[90%] max-w-lg space-y-4 py-11" data-screen="landing-recovery">
        <p role="alert" className="text-text-secondary">
          {state.message}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button
            data-testid="landing-recovery-retry"
            onClick={() => {
              setBusy(false);
              setState({ status: "loading" });
              setAttempt((count) => count + 1);
            }}
          >
            {t("retry")}
          </Button>
          <ButtonLink href="/?new=1" variant="ghost" data-testid="landing-recovery-fallback">
            {t("startNew")}
          </ButtonLink>
        </div>
      </main>
    );
  }

  const paywallPanel = paywall ? (
    <div className="mx-auto w-[90%] max-w-[1320px] pt-8">
      <PaywallPanel checkoutAvailable={paywall.checkoutAvailable} />
    </div>
  ) : null;

  if (state.status === "ready") {
    const current = pickContinueTarget(state.items);
    if (startingNew) return <GoalPicker suggestedGoal={current.goal_id} />;
    return (
      <>
        {paywallPanel}
        <StudioHome
          trails={state.items}
          current={current}
          roadmap={state.roadmap}
          desk={state.desk}
          hasDiagnosis={state.hasDiagnosis}
          busy={busy}
          quietPrimary={paywall !== null}
          onOpen={() => void handleContinue(state.items)}
          onNew={() => router.push("/?new=1")}
          onReuseDiagnosis={() => void handleReforgeFromProfile()}
        />
      </>
    );
  }

  if (!state.hasDiagnosis || startingNew) return <GoalPicker />;

  return (
    <main className="studio-page" data-width="text" data-screen="landing-recovery">
      <PageHeading title={t("welcome")} lead={t("savedDiagnosis")} />
      <div className="flex flex-wrap gap-3">
        <Button
          variant={paywall ? "ghost" : "primary"}
          data-testid="landing-reforge-profile"
          disabled={busy}
          onClick={() => void handleReforgeFromProfile()}
        >
          {t("reforge")}
        </Button>
        <Button
          variant="ghost"
          data-testid="landing-new-forge"
          disabled={busy}
          onClick={() => router.push("/?new=1")}
        >
          {t("newFromScratch")}
        </Button>
      </div>
      {paywallPanel}
    </main>
  );
}
