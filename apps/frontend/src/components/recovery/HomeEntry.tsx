"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { ProductEntryGate } from "@/components/auth/ProductEntryGate";
import { Bench } from "@/components/bench";
import { StudioTopbar } from "@/components/studio/StudioTopbar";
import { asksToSignIn, newTrailPath, SIGN_IN_PATH } from "@/lib/entry";
import { CAREER_GOALS } from "@/lib/onboarding-data";

import { LandingRecoveryGate } from "./LandingRecoveryGate";

/** A visitor tries the bench. An account is asked for only when she goes on. */
export function HomeEntry() {
  const params = useSearchParams();
  return (
    <ProductEntryGate visitor={asksToSignIn(params) ? undefined : <VisitorBench />}>
      <LandingRecoveryGate />
    </ProductEntryGate>
  );
}

function VisitorBench() {
  const router = useRouter();
  const [goal, setGoal] = useState(CAREER_GOALS[0].id);
  return (
    <>
      <StudioTopbar pathname="/" signedIn={false} signInHref={SIGN_IN_PATH} />
      <Bench goalId={goal} onGoal={setGoal} onStart={() => router.push(newTrailPath(goal))} />
    </>
  );
}
