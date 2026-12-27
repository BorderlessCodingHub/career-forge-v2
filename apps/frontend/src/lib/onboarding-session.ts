import {
  readJson,
  readString,
  removeItem,
  removeItems,
  writeJson,
  writeString,
} from "@/lib/session/storage";
import type {
  CvAttachment,
  CvSignals,
  DiagnosisMode,
  DiagnosisResponse,
  YearsXpRange,
} from "@/types/contracts";

export type { CvAttachment, YearsXpRange } from "@/types/contracts";

const GOAL_KEY = "career-forge.goal";
const MOTIVATION_KEY = "career-forge.motivation";
const YEARS_XP_KEY = "career-forge.years-xp";
const WEEKLY_HOURS_KEY = "career-forge.weekly-hours";
const DIAGNOSIS_MODE_KEY = "career-forge.diagnosis-mode";
const CV_ATTACHMENT_KEY = "career-forge.cv-attachment";
const DIAGNOSIS_SESSION_KEY = "career-forge.diagnosis-session-id";
const ANSWERS_KEY = "career-forge.answers";
const DIAGNOSIS_KEY = "career-forge.diagnosis";
const CV_SIGNALS_KEY = "career-forge.cv-signals";

export function getSelectedGoal(): string | null {
  return readString(GOAL_KEY);
}

export function setSelectedGoal(goalId: string) {
  writeString(GOAL_KEY, goalId);
}

export function getMotivation(): string {
  return readString(MOTIVATION_KEY) ?? "";
}

export function setMotivation(value: string) {
  writeString(MOTIVATION_KEY, value);
}

export function getYearsXp(): YearsXpRange | null {
  const raw = readString(YEARS_XP_KEY);
  if (raw === "0-1" || raw === "1-3" || raw === "3-5" || raw === "5+") return raw;
  return null;
}

export function setYearsXp(value: YearsXpRange | null) {
  if (value) writeString(YEARS_XP_KEY, value);
  else removeItem(YEARS_XP_KEY);
}

export function getWeeklyHours(): number | null {
  const hours = Number(readString(WEEKLY_HOURS_KEY));
  return Number.isInteger(hours) && hours > 0 ? hours : null;
}

export function setWeeklyHours(hours: number | null) {
  if (hours) writeString(WEEKLY_HOURS_KEY, String(hours));
  else removeItem(WEEKLY_HOURS_KEY);
}

export function getDiagnosisMode(): DiagnosisMode {
  return readString(DIAGNOSIS_MODE_KEY) === "express" ? "express" : "personalized";
}

// Raw files are transient. Drop any copy written by an older tab version.
let pendingAttachment: CvAttachment | null = null;
if (typeof window !== "undefined") {
  removeItem(CV_ATTACHMENT_KEY);
  window.addEventListener("pagehide", clearCvAttachment);
}

export function getCvAttachment(): CvAttachment | null {
  return pendingAttachment;
}

export function setCvAttachment(attachment: CvAttachment) {
  if (typeof window !== "undefined") pendingAttachment = attachment;
}

export function clearCvAttachment() {
  pendingAttachment = null;
  removeItem(CV_ATTACHMENT_KEY);
}

export function getDiagnosisSessionId(): string | null {
  return readString(DIAGNOSIS_SESSION_KEY);
}

export function setDiagnosisSessionId(sessionId: string) {
  writeString(DIAGNOSIS_SESSION_KEY, sessionId);
}

export function clearDiagnosisSessionId() {
  removeItem(DIAGNOSIS_SESSION_KEY);
}

export function getAnswers(): Record<string, string> {
  return readJson<Record<string, string>>(ANSWERS_KEY) ?? {};
}

export function setAnswers(answers: Record<string, string>) {
  writeJson(ANSWERS_KEY, answers);
}

export function getStoredDiagnosis(): DiagnosisResponse | null {
  return readJson<DiagnosisResponse>(DIAGNOSIS_KEY);
}

export function setStoredDiagnosis(diagnosis: DiagnosisResponse) {
  writeJson(DIAGNOSIS_KEY, diagnosis);
}

/** What was read in the résumé and she has not rejected. */
export function getCvSignals(): CvSignals | null {
  return readJson<CvSignals>(CV_SIGNALS_KEY);
}

export function setCvSignals(signals: CvSignals | null | undefined) {
  if (signals) writeJson(CV_SIGNALS_KEY, signals);
  else removeItem(CV_SIGNALS_KEY);
}

export function clearPrivateIntake() {
  clearStoredDiagnosis();
  clearCvAttachment();
  removeItems([GOAL_KEY, MOTIVATION_KEY, YEARS_XP_KEY, WEEKLY_HOURS_KEY, DIAGNOSIS_MODE_KEY]);
}

export function clearStoredDiagnosis() {
  removeItems([DIAGNOSIS_KEY, CV_SIGNALS_KEY, DIAGNOSIS_SESSION_KEY, ANSWERS_KEY]);
}

/** What she declares before a diagnosis. */
export type DiagnosisChoice = {
  goalId: string;
  motivation: string;
  yearsXp: YearsXpRange;
  weeklyHours: number | null;
  mode: DiagnosisMode;
};

/** Keep an open interview only while it is about the same intake. A finished one is not reused. */
export function beginDiagnosis(choice: DiagnosisChoice) {
  const same =
    getSelectedGoal() === choice.goalId &&
    getMotivation() === choice.motivation &&
    getYearsXp() === choice.yearsXp &&
    getWeeklyHours() === choice.weeklyHours &&
    getDiagnosisMode() === choice.mode &&
    !getCvAttachment() &&
    !getStoredDiagnosis();
  if (!same) clearStoredDiagnosis();
  setSelectedGoal(choice.goalId);
  setMotivation(choice.motivation);
  setYearsXp(choice.yearsXp);
  setWeeklyHours(choice.weeklyHours);
  writeString(DIAGNOSIS_MODE_KEY, choice.mode);
}
