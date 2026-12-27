import type {
  ChatMessage,
  ConversationSummary,
  CvAttachment,
  CvData,
  CvSignals,
  DiagnosisConfirmResponse,
  DiagnosisIntake,
  DiagnosisResponse,
  DiagnosisStreamEvent,
  ForgeRunResponse,
  Conversation,
  EvidenceDraft,
  EvidencePick,
  SharedRoadmap,
  SharePreview,
  InterviewTurnRequest,
  InterviewTurnResponse,
  KnowledgeGapItem,
  MentorContextSnapshot,
  MentorReportResponse,
  MentorRunResponse,
  MockInterviewQuestionsResponse,
  MockInterviewRequest,
  MockInterviewRunResponse,
  TutorRequest,
  TutorRunResponse,
  ChecklistToggleRequest,
  ForgeArtifactListResponse,
  ForgeArtifactSummary,
  ForgeLinkMintResponse,
  ForgeShareMintResponse,
  ForgeShareRevokeResponse,
  ForgeShareSummary,
  YearsXpRange,
  BillingSummary,
  ReminderSchedule,
  PrivacySettings,
  MeEmailUpdateResponse,
  MeProfileResponse,
  CodingAgentConnectVisit,
  LearnerAgentCredentialSummary,
  IdentityModeResponse,
  OtpEmailOwnedConflict,
  OtpRequestResponse,
  OtpVerifyResponse,
  SigninResponse,
  ResumeConsumeResponse,
  ResumeEmailResponse,
  RoadmapResponse,
  RoadmapForgeEvent,
  RoadmapSyncNode,
  StudyDesk,
  StudyEvidence,
  StudyEvidenceList,
  StudyPosition,
  CanonicalPage,
  FundamentalsCatalog,
  FundamentalsGuide,
  Modality,
  ValidationQuestionsResponse,
  ValidationRequest,
  ValidationRunResponse,
} from "@/types/contracts";
import { consumeFetchEventStream } from "@/lib/sse/consume";
import { toInterviewCv } from "@/lib/diagnosis-interview";
import {
  applyForgeStreamEvent,
  createInitialForgeStreamState,
  parseForgeStreamEvent,
  type ForgeStreamSideEffects,
} from "@/lib/forge-stream";
import {
  getUserId,
  setSessionFromOtp,
} from "@/lib/user-session";
import {
  QUOTA_EXHAUSTED_COPY,
  isQuotaExhaustedMessage,
  toUserFacingApiError,
} from "@/lib/quota";
import { isPaywallError, paywallErrorFromResponse } from "@/lib/paywall";

export { QUOTA_EXHAUSTED_COPY, isQuotaExhaustedMessage };

/** Next basePath for same-origin API calls (see next.config.mjs). */
function sameOriginApiBase(): string {
  return (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/$/, "");
}

/** Learner browser calls stay same-origin so the HttpOnly session cookie is sent. */
function resolveBackendUrl(): string {
  return sameOriginApiBase();
}

const backendUrl = resolveBackendUrl();

async function readApiError(res: Response): Promise<Error> {
  let body: { detail?: unknown } = {};
  try {
    body = (await res.json()) as { detail?: unknown };
  } catch {
    // ignore JSON parse errors
  }
  const paywall = paywallErrorFromResponse(res.status, body);
  if (paywall) return Object.assign(paywall, { status: res.status });
  const detail = body.detail;
  if (
    detail &&
    typeof detail === "object" &&
    "code" in detail &&
    detail.code === "monthly_forge_ceiling" &&
    "message" in detail &&
    typeof detail.message === "string"
  ) {
    return new Error(detail.message);
  }
  let message = `${res.status} ${res.statusText}`;
  if (typeof detail === "string") {
    message = detail;
  } else if (
    detail &&
    typeof detail === "object" &&
    "message" in detail &&
    typeof detail.message === "string"
  ) {
    message = detail.message;
  }
  return Object.assign(new Error(toUserFacingApiError(res.status, message)), {
    status: res.status,
  });
}

async function apiFetch<T>(
  path: string,
  init?: RequestInit,
  errorFor?: (status: number) => Error | null,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${backendUrl}${path}`, {
      ...init,
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        ...init?.headers,
      },
    });
  } catch (cause) {
    const origin =
      typeof window !== "undefined" ? window.location.origin : null;
    const corsHint = origin
      ? ` Ensure backend CORS_ORIGINS includes ${origin} (see .env.example).`
      : "";
    const message =
      cause instanceof Error ? cause.message : "Network request failed";
    throw new Error(
      `Cannot reach API ${backendUrl}${path}: ${message}.${corsHint}`,
    );
  }
  if (!res.ok) {
    throw errorFor?.(res.status) ?? (await readApiError(res));
  }
  // 204 has no body.
  return (res.status === 204 ? undefined : await res.json()) as T;
}

function parseDiagnosisStreamEvent(raw: Record<string, unknown>): DiagnosisStreamEvent | null {
  if (typeof raw.type !== "string") return null;
  return raw as DiagnosisStreamEvent;
}

function graphOutputToTurnResponse(
  output: InterviewTurnResponse & { session?: unknown },
): InterviewTurnResponse {
  return {
    session_id: output.session_id,
    status: output.status,
    round_count: output.round_count ?? 0,
    questions: output.questions ?? [],
    mapping_progress: output.mapping_progress ?? [],
    diagnosis: output.diagnosis,
    cv_signals: output.cv_signals,
  };
}

export async function getDiagnosisInterviewSession(
  sessionId: string,
): Promise<InterviewTurnResponse> {
  return apiFetch<InterviewTurnResponse>(
    `/diagnosis/interview/${encodeURIComponent(sessionId)}`,
  );
}

async function consumeDiagnosisInterviewStream(
  path: string,
  body: unknown,
  onEvent?: (event: DiagnosisStreamEvent) => void,
): Promise<InterviewTurnResponse> {
  let finalResponse: InterviewTurnResponse | null = null;
  let streamError: Error | null = null;

  try {
    await consumeFetchEventStream<DiagnosisStreamEvent>(
      `${backendUrl}${path}`,
      {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      },
      (_eventName, payload) => {
        onEvent?.(payload);
        if (payload.type === "error") {
          streamError = new Error(payload.message);
          return;
        }
        if (payload.type === "graph_complete") {
          finalResponse = graphOutputToTurnResponse(payload.output);
        }
      },
      (raw) => parseDiagnosisStreamEvent(raw as Record<string, unknown>),
    );
  } catch (cause) {
    if (isPaywallError(cause)) throw cause;
    const message =
      cause instanceof Error ? cause.message : "Network request failed";
    throw new Error(`Cannot reach API ${backendUrl}${path}: ${message}.`);
  }

  if (streamError) throw streamError;
  if (!finalResponse) {
    throw new Error("Stream ended without a final diagnosis response.");
  }
  return finalResponse;
}

export async function streamDiagnosisInterviewStart(
  payload: DiagnosisIntake,
  onEvent?: (event: DiagnosisStreamEvent) => void,
): Promise<InterviewTurnResponse> {
  return consumeDiagnosisInterviewStream(
    "/diagnosis/interview/start/stream",
    { user_id: getUserId(), ...payload },
    onEvent,
  );
}

export async function streamDiagnosisInterviewTurn(
  sessionId: string,
  payload: InterviewTurnRequest,
  onEvent?: (event: DiagnosisStreamEvent) => void,
): Promise<InterviewTurnResponse> {
  return consumeDiagnosisInterviewStream(
    `/diagnosis/interview/${encodeURIComponent(sessionId)}/turn/stream`,
    payload,
    onEvent,
  );
}

export async function confirmDiagnosis(payload: {
  diagnosis: DiagnosisResponse;
  goal_id: string;
  motivation: string;
  years_xp?: DiagnosisIntake["years_xp"];
  weekly_hours?: number | null;
  cv_signals?: CvSignals | null;
  answers?: Record<string, string>;
}): Promise<DiagnosisConfirmResponse> {
  return apiFetch<DiagnosisConfirmResponse>("/diagnosis/confirm", {
    method: "POST",
    body: JSON.stringify({
      user_id: getUserId(),
      diagnosis: payload.diagnosis,
      goal_id: payload.goal_id,
      motivation: payload.motivation,
      years_xp: payload.years_xp,
      answers: payload.answers,
      cv_signals: payload.cv_signals,
    }),
  });
}

/** HAC-52/57 — enqueue forge from persisted profile (no inline diagnosis). */
export async function startForgeRunFromProfile(
  userId?: string,
): Promise<ForgeRunResponse> {
  const resolvedUserId = userId ?? getUserId();
  return apiFetch<ForgeRunResponse>("/forge/runs", {
    method: "POST",
    body: JSON.stringify({ user_id: resolvedUserId }),
  });
}

type ForgeStreamTicketResponse = {
  ticket: string;
  expires_in: number;
};

function forgeStreamUrl(runId: string, ticket: string): string {
  const params = new URLSearchParams({ ticket });
  return `${backendUrl}/forge/${runId}/stream?${params.toString()}`;
}

/** CAR-26 — Bearer mint → short-lived ticket for SSE (EventSource-compatible). */
async function mintForgeStreamTicket(
  runId: string,
): Promise<ForgeStreamTicketResponse> {
  return apiFetch<ForgeStreamTicketResponse>(
    `/forge/${runId}/stream-ticket`,
    { method: "POST" },
  );
}

export async function streamForgeRun(
  runId: string,
  effects: ForgeStreamSideEffects = {},
): Promise<RoadmapForgeEvent[]> {
  let state = createInitialForgeStreamState();
  let streamError: Error | null = null;

  const { ticket } = await mintForgeStreamTicket(runId);

  await consumeFetchEventStream<RoadmapForgeEvent>(
    forgeStreamUrl(runId, ticket),
    { method: "GET" },
    (_eventName, payload) => {
      if (payload.type === "error") {
        streamError = new Error(payload.message);
        effects.onError?.(payload.message);
        return;
      }
      state = applyForgeStreamEvent(state, payload, effects);
    },
    parseForgeStreamEvent,
  );

  if (streamError) throw streamError;
  return state.events;
}

export async function recordRoadmapPresence(): Promise<void> {
  await apiFetch<{ recorded: boolean }>("/roadmap/presence", { method: "POST" });
}

/** One of the learner's Roadmaps. The active one when none is named. */
export async function getRoadmap(roadmapId?: string | null): Promise<RoadmapResponse> {
  // /roadmap/current avoids App Router page collision on Labs (CAR-30 / CAR-20 pattern).
  return apiFetch<RoadmapResponse>(`/roadmap/current?${onRoadmap(roadmapId)}`);
}

function onRoadmap(roadmapId?: string | null, more: Record<string, string> = {}): string {
  const params = new URLSearchParams({ user_id: getUserId(), ...more });
  if (roadmapId) params.set("roadmap_id", roadmapId);
  return params.toString();
}

export async function getReferenceEmbedHosts(): Promise<string[]> {
  const body = await apiFetch<{ hosts: string[] }>("/reference/embed-hosts");
  return body.hosts;
}

export async function getCanonicalContent(skillId: string): Promise<CanonicalPage> {
  return apiFetch<CanonicalPage>(
    `/learn/${encodeURIComponent(skillId)}/content`,
  );
}

export async function listFundamentals(): Promise<FundamentalsCatalog> {
  return apiFetch<FundamentalsCatalog>("/fundamentals");
}

export async function getFundamentalsGuide(
  goalId: string,
  locale: "en" | "pt-BR",
): Promise<FundamentalsGuide> {
  const params = new URLSearchParams({ locale });
  return apiFetch<FundamentalsGuide>(
    `/fundamentals/${encodeURIComponent(goalId)}/guide?${params.toString()}`,
  );
}

/** Download a published section lab zip (Bearer required). */
export async function downloadFundamentalsLab(
  goalId: string,
  sectionId: string,
): Promise<void> {
  const path = `/fundamentals/${encodeURIComponent(goalId)}/sections/${encodeURIComponent(sectionId)}/lab`;
  const res = await fetch(`${backendUrl}${path}`, {
    credentials: "same-origin",
  });
  if (!res.ok) {
    throw await readApiError(res);
  }
  await saveResponse(res, `career-forge-${sectionId}-lab.zip`);
}

/** Hand the browser a file the API returned. */
async function saveResponse(res: Response, fallbackName: string): Promise<void> {
  const blob = await res.blob();
  const disposition = res.headers.get("Content-Disposition") ?? "";
  const filename = /filename="([^"]+)"/i.exec(disposition)?.[1] ?? fallbackName;
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function syncRoadmap(
  nodes: RoadmapSyncNode[],
  userId?: string,
): Promise<RoadmapResponse> {
  const resolvedUserId = userId ?? getUserId();
  return apiFetch<RoadmapResponse>("/roadmap/sync", {
    method: "POST",
    body: JSON.stringify({ user_id: resolvedUserId, nodes }),
  });
}

export async function patchRoadmapChecklist(
  nodeId: string,
  body: Omit<ChecklistToggleRequest, "user_id">,
  userId?: string,
): Promise<RoadmapResponse> {
  const resolvedUserId = userId ?? getUserId();
  return apiFetch<RoadmapResponse>(
    `/roadmap/nodes/${encodeURIComponent(nodeId)}/checklist`,
    {
      method: "PATCH",
      body: JSON.stringify({ user_id: resolvedUserId, ...body }),
    },
  );
}

export async function getValidationQuestions(
  nodeId: string,
  modality: Modality,
  roadmapId?: string | null,
): Promise<ValidationQuestionsResponse> {
  const params = new URLSearchParams({ node_id: nodeId, modality });
  if (roadmapId) params.set("roadmap_id", roadmapId);
  return apiFetch<ValidationQuestionsResponse>(`/validation/questions?${params.toString()}`);
}

/** The attempt was left, handed in from another tab, or expired. */
export class AttemptEndedError extends Error {
  readonly name = "AttemptEndedError";
}

export async function submitValidation(
  payload: ValidationRequest & { attempt_id: string | null },
): Promise<ValidationRunResponse> {
  return apiFetch<ValidationRunResponse>(
    "/validation",
    { method: "POST", body: JSON.stringify({ user_id: getUserId(), ...payload }) },
    (status) => (status === 409 ? new AttemptEndedError() : null),
  );
}

export async function getKnowledgeGaps(
  nodeId: string,
  roadmapId?: string | null,
  userId?: string,
): Promise<KnowledgeGapItem[]> {
  const resolvedUserId = userId ?? getUserId();
  const params = new URLSearchParams({ user_id: resolvedUserId, node_id: nodeId });
  if (roadmapId) params.set("roadmap_id", roadmapId);
  return apiFetch<KnowledgeGapItem[]>(`/knowledge-gaps?${params.toString()}`);
}

export async function getMockInterviewQuestions(
  nodeId: string,
  roadmapId?: string | null,
  userId?: string,
): Promise<MockInterviewQuestionsResponse> {
  const params = new URLSearchParams({ node_id: nodeId, user_id: userId ?? getUserId() });
  if (roadmapId) params.set("roadmap_id", roadmapId);
  return apiFetch<MockInterviewQuestionsResponse>(
    `/mock-interview/questions?${params.toString()}`,
  );
}

export async function submitMockInterview(
  payload: MockInterviewRequest,
  userId?: string,
): Promise<MockInterviewRunResponse> {
  const resolvedUserId = userId ?? getUserId();
  return apiFetch<MockInterviewRunResponse>("/mock-interview", {
    method: "POST",
    body: JSON.stringify({ user_id: resolvedUserId, ...payload }),
  });
}

/** Leave an official attempt without handing it in. The assistants come back. */
export async function leaveAssessment(
  nodeId: string,
  modality: Modality,
  roadmapId?: string | null,
): Promise<void> {
  const query = onRoadmap(roadmapId, { node_id: nodeId, modality });
  return apiFetch<void>(`/validation/attempt?${query}`, { method: "DELETE" });
}

export async function getMentorContext(
  roadmapId?: string | null,
): Promise<MentorContextSnapshot> {
  return apiFetch<MentorContextSnapshot>(`/mentor/context?${onRoadmap(roadmapId)}`);
}

export async function getMentorConversation(roadmapId?: string | null): Promise<Conversation> {
  return apiFetch<Conversation>(`/mentor/conversation?${onRoadmap(roadmapId)}`);
}

export async function sendMentorMessage(payload: {
  message: string;
  roadmap_id?: string | null;
}): Promise<MentorRunResponse> {
  return apiFetch<MentorRunResponse>("/mentor", {
    method: "POST",
    body: JSON.stringify({ user_id: getUserId(), ...payload }),
  });
}

export async function dismissMentorSuggestion(
  key: string,
  roadmapId?: string | null,
): Promise<void> {
  return apiFetch<void>("/mentor/suggestions/dismiss", {
    method: "POST",
    body: JSON.stringify({ user_id: getUserId(), roadmap_id: roadmapId, key }),
  });
}

export async function getTutorConversation(
  nodeId: string,
  roadmapId?: string | null,
): Promise<Conversation> {
  return apiFetch<Conversation>(
    `/tutor/conversation?${onRoadmap(roadmapId, { node_id: nodeId })}`,
  );
}

export async function sendTutorMessage(payload: TutorRequest): Promise<TutorRunResponse> {
  return apiFetch<TutorRunResponse>("/tutor", {
    method: "POST",
    body: JSON.stringify({ user_id: getUserId(), ...payload }),
  });
}

/** One Node to study. Without a Node, the one where she stopped. */
export async function getStudyDesk(
  nodeId?: string | null,
  roadmapId?: string | null,
): Promise<StudyDesk> {
  return apiFetch<StudyDesk>(
    `/study/desk?${onRoadmap(roadmapId, nodeId ? { node_id: nodeId } : {})}`,
  );
}

export async function saveStudyPosition(
  where: { node_id: string; roadmap_id?: string | null },
  position: Omit<StudyPosition, "focus"> & { focus?: boolean },
): Promise<StudyPosition> {
  return apiFetch<StudyPosition>("/study/position", {
    method: "PUT",
    body: JSON.stringify({ user_id: getUserId(), ...where, ...position }),
  });
}

/** Without a Node, everything she saved on the Roadmap. */
export async function listStudyEvidence(
  nodeId: string | null,
  roadmapId?: string | null,
): Promise<StudyEvidenceList> {
  return apiFetch<StudyEvidenceList>(
    `/study/evidence?${onRoadmap(roadmapId, nodeId ? { node_id: nodeId } : {})}`,
  );
}

/** Create, or replace the one with this id. */
export async function saveStudyEvidence(
  where: { node_id: string; roadmap_id?: string | null },
  draft: EvidenceDraft,
  id?: string | null,
): Promise<StudyEvidence> {
  const query = onRoadmap();
  return id
    ? apiFetch<StudyEvidence>(`/study/evidence/${encodeURIComponent(id)}?${query}`, {
        method: "PUT",
        body: JSON.stringify(draft),
      })
    : apiFetch<StudyEvidence>("/study/evidence", {
        method: "POST",
        body: JSON.stringify({ user_id: getUserId(), ...where, ...draft }),
      });
}

export async function deleteStudyEvidence(id: string): Promise<void> {
  return apiFetch<void>(`/study/evidence/${encodeURIComponent(id)}?${onRoadmap()}`, {
    method: "DELETE",
  });
}

export async function getMentorReport(userId?: string): Promise<MentorReportResponse> {
  const resolvedUserId = userId ?? getUserId();
  return apiFetch<MentorReportResponse>(
    `/mentor-report?user_id=${encodeURIComponent(resolvedUserId)}`,
  );
}

/** CAR-27 — list historical forge artifacts for the Bearer principal. */
export async function listForges(): Promise<ForgeArtifactListResponse> {
  return apiFetch<ForgeArtifactListResponse>("/me/forges");
}

/** CAR-27 — freeze-before-promote and return live roadmap. */
export async function openForge(publicId: string): Promise<RoadmapResponse> {
  return apiFetch<RoadmapResponse>(`/me/forges/${encodeURIComponent(publicId)}/open`, {
    method: "POST",
  });
}

export type ShareExpiryDays = 1 | 7 | 30;

export async function mintShareLink(
  publicId: string,
  expiresInDays: ShareExpiryDays,
  approved: EvidencePick & { preview_version: string },
): Promise<ForgeShareMintResponse> {
  return apiFetch<ForgeShareMintResponse>(
    `/me/forges/${encodeURIComponent(publicId)}/share`,
    { method: "POST", body: JSON.stringify({ expires_in_days: expiresInDays, ...approved }) },
  );
}

export async function mintResumeLink(publicId: string): Promise<ForgeLinkMintResponse> {
  return apiFetch<ForgeLinkMintResponse>(
    `/me/forges/${encodeURIComponent(publicId)}/resume`,
    { method: "POST" },
  );
}

export async function emailResumeLink(
  publicId: string,
): Promise<ResumeEmailResponse> {
  return apiFetch<ResumeEmailResponse>(
    `/me/forges/${encodeURIComponent(publicId)}/resume/email`,
    { method: "POST" },
  );
}

export async function revokeShareLink(
  publicId: string,
): Promise<ForgeShareRevokeResponse> {
  return apiFetch<ForgeShareRevokeResponse>(
    `/me/forges/${encodeURIComponent(publicId)}/share/revoke`,
    { method: "POST" },
  );
}

export async function updateForgeTitle(
  publicId: string,
  title: string,
): Promise<ForgeArtifactSummary> {
  return apiFetch<ForgeArtifactSummary>(
    `/me/forges/${encodeURIComponent(publicId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ title }),
    },
  );
}

export async function getMyProfile(): Promise<MeProfileResponse> {
  return apiFetch<MeProfileResponse>("/me/profile");
}

export async function loadCodingAgentAuthorization(
  search: string,
): Promise<CodingAgentConnectVisit> {
  const query = search.startsWith("?") ? search : `?${search}`;
  return apiFetch<CodingAgentConnectVisit>(`/oauth/authorize${query}`);
}

export async function allowCodingAgentAuthorization(
  id: string,
): Promise<{ redirect_to: string }> {
  return apiFetch<{ redirect_to: string }>(
    `/oauth/authorize/${encodeURIComponent(id)}/allow`,
    { method: "POST" },
  );
}

export async function refuseCodingAgentAuthorization(id: string): Promise<void> {
  await apiFetch<unknown>(`/oauth/authorize/${encodeURIComponent(id)}/refuse`, {
    method: "POST",
  });
}

export async function leaveCodingAgentAuthorization(id: string): Promise<void> {
  await apiFetch<unknown>(`/oauth/authorize/${encodeURIComponent(id)}/leave`, {
    method: "POST",
  });
}

export async function createLearnerAgentCredential(name: string): Promise<{
  id: string;
  name: string;
  secret: string;
  created_at: string;
}> {
  return apiFetch("/me/agent-credentials", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}

export async function listLearnerAgentCredentials(): Promise<LearnerAgentCredentialSummary[]> {
  const body = await apiFetch<{ credentials: LearnerAgentCredentialSummary[] }>(
    "/me/agent-credentials",
  );
  return body.credentials;
}

export async function revokeAllLearnerAgentCredentials(): Promise<void> {
  const res = await fetch(`${backendUrl}/me/agent-credentials`, {
    method: "DELETE",
    credentials: "same-origin",
  });
  if (!res.ok) throw await readApiError(res);
}

export async function revokeLearnerAgentCredential(id: string): Promise<void> {
  const res = await fetch(
    `${backendUrl}/me/agent-credentials/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      credentials: "same-origin",
    },
  );
  if (!res.ok) throw await readApiError(res);
}

export class FeedbackLimitError extends Error {
  readonly name = "FeedbackLimitError";
}

export async function submitLearnerFeedback(input: {
  message: string;
  path: string | null;
}): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${backendUrl}/me/feedback`, {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: input.message,
        path: input.path,
      }),
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Network request failed";
    throw new Error(`Cannot reach API ${backendUrl}/me/feedback: ${message}.`);
  }
  if (res.status === 429) throw new FeedbackLimitError();
  if (!res.ok) throw await readApiError(res);
}

/** A field left out stays as it is. */
export async function updateMyProfile(changes: {
  display_name?: string;
  motivation?: string;
  years_xp?: YearsXpRange | null;
  weekly_hours?: number | null;
}): Promise<MeProfileResponse> {
  return apiFetch<MeProfileResponse>("/me/profile", {
    method: "PATCH",
    body: JSON.stringify(changes),
  });
}

export async function updateStudyReminders(
  enabled: boolean,
  schedule: ReminderSchedule | null,
): Promise<PrivacySettings> {
  return apiFetch<PrivacySettings>("/me/privacy", {
    method: "PATCH",
    body: JSON.stringify({ study_reminders: enabled, reminder_schedule: schedule }),
  });
}

export async function getBillingSummary(): Promise<BillingSummary> {
  return apiFetch<BillingSummary>("/billing/summary", { cache: "no-store" });
}

export async function updateMyLocale(locale: "en" | "pt-BR"): Promise<void> {
  await apiFetch("/me/locale", {
    method: "PATCH",
    body: JSON.stringify({ locale }),
  });
}

/** With an action, Stripe returns her to the subscription screen. */
export async function startBillingPortal(action?: "card" | "cancel"): Promise<string> {
  const body = await apiFetch<{ portal_url: string }>("/billing/portal", {
    method: "POST",
    ...(action ? { body: JSON.stringify({ action }) } : {}),
  });
  return body.portal_url;
}

export async function startBillingCheckout(): Promise<string> {
  const body = await apiFetch<{ checkout_url: string }>("/billing/checkout", {
    method: "POST",
  });
  return body.checkout_url;
}

export async function syncBillingSession(
  sessionId: string,
): Promise<{ billing_entitled: boolean }> {
  return apiFetch<{ billing_entitled: boolean }>("/billing/sync", {
    method: "POST",
    body: JSON.stringify({ session_id: sessionId }),
  });
}

export async function updateMyEmail(email: string): Promise<MeEmailUpdateResponse> {
  return apiFetch<MeEmailUpdateResponse>("/me/email", {
    method: "PATCH",
    body: JSON.stringify({ email }),
  });
}

/** Public OTP request — code delivered via mailer (dev: backend logs). */
export async function requestOtp(email: string): Promise<OtpRequestResponse> {
  const res = await fetch(`${backendUrl}/auth/otp/request`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  if (!res.ok) {
    throw await readApiError(res);
  }
  return res.json() as Promise<OtpRequestResponse>;
}

/** Public: OTP vs pilot-list enter (CAR-100). */
export async function getIdentityMode(): Promise<IdentityModeResponse> {
  const res = await fetch(`${backendUrl}/auth/identity-mode`, {
    credentials: "same-origin",
  });
  if (!res.ok) {
    throw await readApiError(res);
  }
  return res.json() as Promise<IdentityModeResponse>;
}

const SIGNIN_COPY: Record<number, string> = {
  401: "Invalid email or password",
  429: "Too many sign-in attempts. Try again later.",
  503: "Sign-in is temporarily unavailable. Try again in a moment.",
};

function signInUserMessage(status: number): string {
  if (SIGNIN_COPY[status]) return SIGNIN_COPY[status];
  if (status === 403 || status === 409) return SIGNIN_COPY[401];
  return SIGNIN_COPY[503];
}

export class EmailUnconfirmedError extends Error {
  constructor() {
    super("Email is not confirmed");
    this.name = "EmailUnconfirmedError";
  }
}

export class AccountExistsError extends Error {
  constructor() {
    super("This email already has an account");
    this.name = "AccountExistsError";
  }
}

export class MailDeliveryError extends Error {
  constructor() {
    super("Could not send the email");
    this.name = "MailDeliveryError";
  }
}

type AccountAck = { ok: true; email: string };

async function postCareerForgeAccount(
  path: string,
  body: Record<string, string>,
): Promise<Response> {
  return fetch(`${backendUrl}${path}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function storeSignin(data: SigninResponse): SigninResponse {
  setSessionFromOtp(data.external_id);
  return data;
}

export class BorderlessOAuthError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "BorderlessOAuthError";
    this.status = status;
  }
}

/** Exchange a Borderless authorization code. The session cookie is Set-Cookie; the page keeps only external_id. */
export async function completeBorderlessOAuth(
  code: string,
  state: string,
): Promise<SigninResponse> {
  // Same origin as the start redirect so the HttpOnly state cookies are sent.
  const res = await fetch(`${sameOriginApiBase()}/auth/borderless/exchange`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, state }),
  });
  if (!res.ok) {
    let detail = "";
    try {
      const body = (await res.json()) as { detail?: unknown };
      if (typeof body.detail === "string") detail = body.detail;
    } catch {
      detail = "";
    }
    const specific = res.status === 403 || res.status === 409;
    throw new BorderlessOAuthError(
      specific && detail ? detail : "Sign-in with Borderless did not finish",
      res.status,
    );
  }
  return storeSignin((await res.json()) as SigninResponse);
}

/** Pending Career Forge account. The confirmation link opens the session. */
export async function registerCareerForgeAccount(
  name: string,
  email: string,
  password: string,
  phone?: string,
): Promise<AccountAck> {
  const body: Record<string, string> = { name, email, password };
  if (phone) body.phone = phone;
  const res = await postCareerForgeAccount("/auth/account/signup", body);
  if (res.status === 409) throw new AccountExistsError();
  if (res.status === 503) throw new MailDeliveryError();
  if (!res.ok) throw await readApiError(res);
  return res.json() as Promise<AccountAck>;
}

/** Another confirmation link for a pending account. The password stays. */
export async function resendCareerForgeConfirmation(email: string): Promise<AccountAck> {
  const res = await postCareerForgeAccount("/auth/account/resend", { email });
  if (res.status === 503) throw new MailDeliveryError();
  if (!res.ok) throw await readApiError(res);
  return res.json() as Promise<AccountAck>;
}

/** Consume the confirmation link and open the session in this browser. */
export async function confirmCareerForgeEmail(token: string): Promise<SigninResponse> {
  const res = await postCareerForgeAccount("/auth/account/confirm", { token });
  if (!res.ok) throw await readApiError(res);
  return storeSignin((await res.json()) as SigninResponse);
}

/** The response is the same whether or not a reset link was sent. */
export async function requestCareerForgePasswordReset(email: string): Promise<void> {
  const res = await postCareerForgeAccount("/auth/account/forgot", { email });
  if (res.status === 503) throw new MailDeliveryError();
  if (!res.ok) throw await readApiError(res);
}

/** Store a new Career Forge password from a reset link and open a session. */
export async function resetCareerForgePassword(
  token: string,
  password: string,
): Promise<SigninResponse> {
  const res = await postCareerForgeAccount("/auth/account/reset", { token, password });
  if (!res.ok) throw await readApiError(res);
  return storeSignin((await res.json()) as SigninResponse);
}

/** Later access with the stored Career Forge password. Not the Borderless password. */
export async function signInWithCareerForgePassword(
  email: string,
  password: string,
): Promise<SigninResponse> {
  const res = await postCareerForgeAccount("/auth/account/signin", { email, password });
  if (res.status === 403) {
    const err = await readApiError(res);
    if (err.message.includes("Email is not confirmed")) throw new EmailUnconfirmedError();
    throw err;
  }
  if (!res.ok) {
    if (res.status === 400) throw await readApiError(res);
    throw new Error(signInUserMessage(res.status));
  }
  return storeSignin((await res.json()) as SigninResponse);
}

/** Product-loop session check — false when freeze list rejects the cookie. */
export async function checkAuthSession(): Promise<boolean> {
  const res = await fetch(`${backendUrl}/auth/session`, {
    method: "GET",
    credentials: "same-origin",
  });
  if (res.status === 401 || res.status === 403) {
    return false;
  }
  return res.ok;
}

export async function discardPendingAdopt(): Promise<void> {
  const res = await fetch(`${backendUrl}/auth/pending-adopt/discard`, {
    method: "POST",
    credentials: "same-origin",
  });
  if (!res.ok && res.status !== 204) {
    throw await readApiError(res);
  }
}

export async function switchPendingAdopt(): Promise<{ external_id: string }> {
  const res = await fetch(`${backendUrl}/auth/pending-adopt/switch`, {
    method: "POST",
    credentials: "same-origin",
  });
  if (!res.ok) throw await readApiError(res);
  const data = (await res.json()) as { external_id: string };
  setSessionFromOtp(data.external_id);
  return data;
}

/** Mint email JWT when the address is on billing_pilot_emails (CAR-100 freeze). */
export async function enterPilot(email: string): Promise<OtpVerifyResponse> {
  const res = await fetch(`${backendUrl}/auth/pilot/enter`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, external_id: getUserId() }),
  });
  if (!res.ok) {
    throw await readApiError(res);
  }
  const data = (await res.json()) as OtpVerifyResponse;
  setSessionFromOtp(data.external_id);
  return data;
}

export class OtpEmailOwnedError extends Error {
  readonly conflict: OtpEmailOwnedConflict;

  constructor(conflict: OtpEmailOwnedConflict) {
    super(conflict.message);
    this.name = "OtpEmailOwnedError";
    this.conflict = conflict;
  }
}

/** Verify OTP — promote anon or mint email JWT via external_id (CAR-57). */
export async function verifyOtp(
  email: string,
  code: string,
): Promise<OtpVerifyResponse> {
  const payload: { email: string; code: string; external_id?: string } = {
    email,
    code,
    external_id: getUserId(),
  };

  const res = await fetch(`${backendUrl}/auth/otp/verify`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (res.status === 409) {
    try {
      const body = (await res.json()) as { detail?: unknown };
      const detail = body.detail;
      if (
        detail &&
        typeof detail === "object" &&
        "code" in detail &&
        (detail as OtpEmailOwnedConflict).code === "email_owned" &&
        "existing" in detail
      ) {
        throw new OtpEmailOwnedError(detail as OtpEmailOwnedConflict);
      }
    } catch (err) {
      if (err instanceof OtpEmailOwnedError) throw err;
    }
    throw new Error(toUserFacingApiError(409, "email already linked"));
  }
  if (!res.ok) {
    throw await readApiError(res);
  }
  const data = (await res.json()) as OtpVerifyResponse;
  setSessionFromOtp(data.external_id);
  return data;
}

/** Public share fetch — no identity adoption (Bearer optional). */
export async function fetchSharedForge(token: string): Promise<SharedRoadmap> {
  const res = await fetch(
    `${backendUrl}/public/share/${encodeURIComponent(token)}`,
    { cache: "no-store", signal: AbortSignal.timeout(8000) },
  );
  if (!res.ok) {
    throw await readApiError(res);
  }
  return res.json() as Promise<SharedRoadmap>;
}

export class ResumeConflictError extends Error {
  readonly externalId: string;

  constructor(externalId: string) {
    super("This browser already has a different Email identity session");
    this.name = "ResumeConflictError";
    this.externalId = externalId;
  }
}

/** Public resume consume — Set-Cookie on success; 409 holds a pending adopt. */
export async function consumeResumeLink(
  token: string,
): Promise<ResumeConsumeResponse> {
  const res = await fetch(
    `${backendUrl}/public/resume/${encodeURIComponent(token)}`,
    { method: "POST", credentials: "same-origin" },
  );
  if (res.status === 409) {
    try {
      const body = (await res.json()) as {
        detail?: { code?: string; existing?: { external_id?: string } };
      };
      const externalId = body.detail?.existing?.external_id;
      if (body.detail?.code === "resume_conflict" && externalId) {
        throw new ResumeConflictError(externalId);
      }
    } catch (err) {
      if (err instanceof ResumeConflictError) throw err;
    }
    throw new Error("Resume link conflict");
  }
  if (!res.ok) {
    throw await readApiError(res);
  }
  const data = (await res.json()) as ResumeConsumeResponse;
  setSessionFromOtp(data.external_id);
  return data;
}

/** Absolute app URL for copy-to-clipboard deep-links (respects basePath). */
export function absoluteAppUrl(path: string): string {
  if (typeof window === "undefined") return path;
  const base = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/$/, "");
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${window.location.origin}${base}${normalized}`;
}


export async function listShareLinks(): Promise<ForgeShareSummary[]> {
  const body = await apiFetch<{ items: ForgeShareSummary[] }>("/me/shares", {
    cache: "no-store",
  });
  return body.items;
}

/** What a public link created now would show. */
export function fetchSharePreview(publicId: string, pick: EvidencePick) {
  const query = new URLSearchParams([
    ...pick.evidence_ids.map((id) => ["evidence_ids", id]),
    ...pick.reveal_ids.map((id) => ["reveal_ids", id]),
  ]).toString();
  return apiFetch<SharePreview>(
    `/me/forges/${encodeURIComponent(publicId)}/share-preview${query && `?${query}`}`,
    { cache: "no-store" },
  );
}

/** A link already revoked elsewhere counts as revoked. */
export async function revokeOneShareLink(publicId: string, shareId: number): Promise<void> {
  try {
    await apiFetch<ForgeShareRevokeResponse>(
      `/me/forges/${encodeURIComponent(publicId)}/shares/${shareId}`,
      { method: "DELETE" },
    );
  } catch (error) {
    if ((error as { status?: number }).status !== 404) throw error;
  }
}

export function getPrivacySettings() {
  return apiFetch<PrivacySettings>("/me/privacy", { cache: "no-store" });
}

export function setStudyReminders(enabled: boolean) {
  return apiFetch<PrivacySettings>("/me/privacy", {
    method: "PATCH",
    body: JSON.stringify({ study_reminders: enabled }),
  });
}

/** Stops links, agents and reminders at once. Erasing the data comes later. */
export function requestAccountDeletion() {
  return apiFetch<PrivacySettings>("/me/privacy/deletion-request", {
    method: "POST",
    body: JSON.stringify({ confirm: true }),
  });
}

export function getCvData() {
  return apiFetch<CvData>("/me/privacy/cv", { cache: "no-store" });
}

export function keepCvData(signals: CvSignals) {
  return apiFetch<CvData>("/me/privacy/cv", { method: "PUT", body: JSON.stringify(signals) });
}

export function removeCvData() {
  return apiFetch<void>("/me/privacy/cv", { method: "DELETE" });
}

export async function listConversations(): Promise<ConversationSummary[]> {
  const body = await apiFetch<{ items: ConversationSummary[] }>("/me/conversations", {
    cache: "no-store",
  });
  return body.items;
}

export async function readSavedConversation(id: string): Promise<ChatMessage[]> {
  const body = await apiFetch<Conversation>(`/me/conversations/${encodeURIComponent(id)}`, {
    cache: "no-store",
  });
  return body.messages;
}

/** One conversation, or every one of them. One already gone counts as deleted. */
export async function deleteConversations(id?: string): Promise<void> {
  try {
    await apiFetch<void>(`/me/conversations${id ? `/${encodeURIComponent(id)}` : ""}`, {
      method: "DELETE",
    });
  } catch (error) {
    if ((error as { status?: number }).status !== 404) throw error;
  }
}

export async function downloadMyData(): Promise<void> {
  const res = await fetch(`${backendUrl}/me/export`, {
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!res.ok) throw await readApiError(res);
  await saveResponse(res, "career-forge.zip");
}
