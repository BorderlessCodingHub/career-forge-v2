// @vitest-environment jsdom

import { beforeEach, expect, it } from "vitest";

import {
  getAnswers,
  getWeeklyHours,
  getYearsXp,
  setAnswers,
  setWeeklyHours,
  setYearsXp,
} from "@/lib/onboarding-session";
import type { MeProfileResponse } from "@/types/contracts";

import { hydrateOnboardingFromProfile } from "./profile-reuse";

beforeEach(() => sessionStorage.clear());

it("does not mix the saved profile with an interview she left open", () => {
  setAnswers({ q1: "about another goal" });
  setYearsXp("5+");
  setWeeklyHours(20);

  const viable = hydrateOnboardingFromProfile({
    diagnosis: { profile: { label: "Junior", track_id: "rag" } },
    intake: { goal_id: "rag-engineer", motivation: "Build an assistant.", years_xp: null },
  } as unknown as MeProfileResponse);

  expect(viable).toBe(true);
  expect(getAnswers()).toEqual({});
  expect(getYearsXp()).toBeNull();
  expect(getWeeklyHours()).toBeNull();
});
