/** Hydrate onboarding session from persisted profile (CAR-29 diagnosis reuse). */

import {
  setAnswers,
  setCvSignals,
  setMotivation,
  setSelectedGoal,
  setStoredDiagnosis,
  setWeeklyHours,
  setYearsXp,
} from "@/lib/onboarding-session";
import type { MeProfileResponse, YearsXpRange } from "@/types/contracts";

function isYearsXp(value: unknown): value is YearsXpRange {
  return value === "0-1" || value === "1-3" || value === "3-5" || value === "5+";
}

/**
 * Write diagnosis + intake into sessionStorage for `/onboarding/edit`.
 * Replaces what an open interview left there, also where the profile has nothing.
 * Returns true when goal + motivation are present (edit path is viable).
 */
export function hydrateOnboardingFromProfile(profile: MeProfileResponse): boolean {
  if (!profile.diagnosis) return false;
  setStoredDiagnosis(profile.diagnosis);

  const intake = profile.intake;
  setCvSignals(intake?.cv_signals);
  if (!intake?.goal_id || !intake.motivation?.trim()) {
    return false;
  }
  setSelectedGoal(intake.goal_id);
  setMotivation(intake.motivation);
  setYearsXp(isYearsXp(intake.years_xp) ? intake.years_xp : null);
  setWeeklyHours(intake.weekly_hours ?? null);
  setAnswers(intake.answers ?? {});
  return true;
}
