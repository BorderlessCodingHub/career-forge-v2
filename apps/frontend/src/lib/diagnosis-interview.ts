import type {
  CvAttachment,
  DiagnosisIntake,
  DiagnosisInterviewCvAttachment,
  DiagnosisMode,
  YearsXpRange,
} from "@/types/contracts";

/** Mirror backend diagnosis_interview.py interview limits. */
const MAX_ROUNDS: Record<DiagnosisMode, number> = { personalized: 2, express: 1 };

export function maxInterviewRounds(mode: DiagnosisMode): number {
  return MAX_ROUNDS[mode];
}

// Keep aligned with backend InterviewAnswer.text: explicit short answers like
// "Nada." are meaningful signals for hands-on baseline.
export const MIN_ANSWER_LENGTH = 1;

const ROUND_MESSAGE_KEYS = ["roundPractice", "roundContext"] as const;

export type InterviewRoundMessageKey = (typeof ROUND_MESSAGE_KEYS)[number] | "roundEssential";

/** Express has one round. The interview's rounds mirror backend interview/script.py. */
export function interviewRoundMessageKey(
  roundCount: number,
  mode: DiagnosisMode,
): InterviewRoundMessageKey {
  if (mode === "express") return "roundEssential";
  const last = ROUND_MESSAGE_KEYS.length - 1;
  return ROUND_MESSAGE_KEYS[Math.max(0, Math.min(roundCount - 1, last))];
}

export function toInterviewCv(cv: CvAttachment): DiagnosisInterviewCvAttachment {
  if (cv.mimeType !== "application/pdf") {
    throw new Error(
      "Resume must be a PDF. Remove the attachment or upload a .pdf file.",
    );
  }
  return {
    filename: cv.filename,
    mime_type: "application/pdf",
    content_base64: cv.dataBase64,
  };
}

export function buildInterviewIntake(input: {
  goalId: string;
  motivation: string;
  yearsXp: YearsXpRange;
  weeklyHours: number | null;
  mode: DiagnosisMode;
  cv?: CvAttachment | null;
}): DiagnosisIntake {
  return {
    goal_id: input.goalId,
    motivation: input.motivation,
    years_xp: input.yearsXp,
    weekly_hours: input.weeklyHours,
    mode: input.mode,
    cv: input.cv ? toInterviewCv(input.cv) : undefined,
  };
}
