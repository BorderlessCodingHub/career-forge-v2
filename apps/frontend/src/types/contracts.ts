/** Mirror of backend HAC-7 Pydantic contracts (SSE union + diagnosis). */

export type SkillStatus =
  | "bloqueado"
  | "recomendado"
  | "em_estudo"
  | "validar"
  | "aprovado"
  | "revisar";

/** Dynamic per-user skill state — mirrors backend UserSkillNode. */
export type RoadmapSyncNode = {
  node_id: string;
  title?: string | null;
  status: SkillStatus;
  mastery_score: number;
  priority?: string | null;
  rationale?: string | null;
  prerequisites?: string[];
  tasks?: Array<Record<string, string>>;
  references?: Array<Record<string, string>>;
};

/** Forge session graph node — same contract as RoadmapSyncNode. */
export type ForgeGraphNode = RoadmapSyncNode;

export type RoadmapForgeEvent =
  | { type: "reasoning_delta"; text: string; step: string }
  | {
      type: "artifact_found";
      label: string;
      detail: string;
      sources?: Array<{ title: string; url: string; snippet?: string }>;
    }
  | {
      type: "node_updated";
      node: {
        node_id: string;
        status?: SkillStatus;
        mastery_score?: number;
      };
    }
  | { type: "step_complete"; step: string; iteration: number }
  | {
      type: "graph_ready";
      graph: RoadmapSyncNode[];
    }
  | { type: "error"; message: string };

export type DiagnosisResponse = {
  profile: { label: string; track_id: string; persona_slug?: string | null };
  strengths: string[];
  gaps: string[];
  starting_priorities: string[];
  estimated_mastery: Record<string, number>;
  profile_score?: number;
  soft_gated?: boolean;
  soft_gate_warning?: string | null;
};

export type YearsXpRange = "0-1" | "1-3" | "3-5" | "5+";

export type CvAttachment = {
  filename: string;
  size: number;
  mimeType: string;
  dataBase64: string;
};

export type RoadmapTrack = {
  id: string;
  title: string;
  description?: string;
};

export type RoadmapCategory = {
  id: string;
  label: string;
};

export type RoadmapChecklistItem = {
  id: string;
  done: boolean;
  title?: string;
  outcome?: string;
  evidence_prompt?: string;
  url?: string;
  source?: string;
};

export type RoadmapNode = {
  node_id: string;
  title: string;
  category: string;
  description: string;
  icon: string;
  side: "left" | "right";
  sort_order: number;
  prerequisites: string[];
  outcomes: string[];
  rubric: string[];
  status: SkillStatus;
  mastery_score: number;
  /** Mastery stays approved; a later official attempt fell below the cutoff. */
  review_recommended?: boolean;
  priority?: string | null;
  rationale?: string | null;
  tasks: RoadmapChecklistItem[];
  references: RoadmapChecklistItem[];
  checklist_completed: number;
  checklist_total: number;
  canonical?: CanonicalRef | null;
};

export type CanonicalRef = {
  skill_id: string;
  title: string;
};

export type CanonicalPage = {
  skill_id: string;
  title: string;
  url: string | null;
  body_markdown: string;
};

export type FundamentalsGuideSection = {
  id: string;
  title: string;
  order: number;
  body_markdown: string;
  lab_available?: boolean;
};

export type FundamentalsGuide = {
  goal_id: string;
  locale: "en" | "pt-BR";
  body_markdown: string;
  sections?: FundamentalsGuideSection[];
};

export type PublishedGoal = {
  goal_id: string;
};

export type FundamentalsCatalog = {
  goals: PublishedGoal[];
};

export type ChecklistToggleRequest = {
  user_id?: string;
  item_type: "task" | "reference";
  item_id: string;
  done: boolean;
  roadmap_id?: string | null;
};

/** The Next Node and why it comes first. */
export type RoadmapRecommendation = {
  node_id: string;
  reason: "start" | "prerequisites_met" | "review";
  prerequisites: string[];
};

export type RoadmapResponse = {
  roadmap_id?: string | null;
  track: RoadmapTrack;
  categories: RoadmapCategory[];
  nodes: RoadmapNode[];
  recommendation?: RoadmapRecommendation | null;
};

/** CAR-27 — forge artifact list item from GET /me/forges */
export type ForgeArtifactSummary = {
  public_id: string;
  goal_id: string | null;
  title: string;
  is_active: boolean;
  created_at: string;
  graph_run_id: string;
  skills: number;
  validated: number;
  /** Null when the Roadmap has no study items. */
  study_pct: number | null;
  last_milestone: { node_id: string; title: string; validated_at: string } | null;
};

export type ForgeArtifactListResponse = {
  items: ForgeArtifactSummary[];
};

export type ForgeLinkMintResponse = {
  token: string;
  path: string;
};

export type ForgeShareMintResponse = ForgeLinkMintResponse & {
  id: number;
  created_at: string;
  expires_at: string;
};

/** Item from GET /me/shares. Only links that still open. */
export type ForgeShareSummary = {
  id: number;
  forge_public_id: string;
  forge_title: string;
  created_at: string;
  expires_at: string;
  is_legacy: boolean;
  evidence_count: number;
};

/** When the one reminder of a pause may be sent. 0 is Monday. */
export type ReminderSchedule = { days: number[]; time: string; timezone: string };
/** What to change. A field left out stays as it is. */
export type ReminderChange = { study_reminders?: boolean; reminder_schedule?: ReminderSchedule | null };

export type BillingSummary = {
  plan: "free" | "base" | "psp" | "individual";
  used: number;
  /** Null: this plan has no ceiling of its own. */
  limit: number | null;
  checkout_available: boolean;
  portal_available: boolean;
  /** Whether a new roadmap is allowed now. */
  can_create: boolean;
  price: { amount: number; currency: string; interval: string | null } | null;
  subscription: {
    status: string;
    renews_at: string | null;
    ends_at: string | null;
    card_last4: string | null;
  } | null;
  receipts: { paid_at: string; amount: number; currency: string; url: string | null }[];
  payment_data_failed: boolean;
};

export type PrivacySettings = {
  study_reminders: boolean;
  /** Null: any day, any time. */
  reminder_schedule?: ReminderSchedule | null;
  deletion_requested_at: string | null;
  deletion_completed_at: string | null;
  /** Null while the team has not set the term. */
  deletion_within_days: number | null;
  backups_kept_days: number | null;
};

/** What was read in the résumé. The file itself is never kept. */
export type CvSignals = {
  skills: string[];
  roles: string[];
  years_hint?: string | null;
  education: string[];
  evidence_snippets: string[];
};

export type CvData = {
  confirmed: CvSignals | null;
  /** Read in an interview she has not confirmed yet. */
  waiting: CvSignals | null;
};

export type ConversationSummary = {
  id: string;
  assistant: "tutor" | "mentor";
  roadmap_id?: string | null;
  /** Null for a conversation from before her first Roadmap. */
  roadmap_title?: string | null;
  node_id?: string | null;
  node_title?: string | null;
  /** From before conversations were kept by Roadmap. */
  archived?: boolean;
  messages: number;
  last_at: string;
};

export type ForgeShareRevokeResponse = {
  revoked: number;
};

export type ResumeConsumeResponse = {
  token_type: string;
  external_id: string;
  conflict?: boolean;
};

export type ResumeEmailResponse = {
  ok: boolean;
  email: string;
  path: string;
};

export type IdentityMethod = "email_otp" | "pilot_enter" | "borderless_password";

export type IdentityModeResponse = {
  email_otp_required: boolean;
  method: IdentityMethod;
  signup_url?: string;
  forgot_password_url?: string;
  borderless_oauth?: boolean;
};

export type SigninResponse = {
  token_type: string;
  external_id: string;
  provider: string;
  expires_in: number;
};

export type OtpRequestResponse = {
  ok: boolean;
  email: string;
  expires_in: number;
};

export type OtpVerifyResponse = {
  status: "promoted";
  token_type: string;
  external_id: string;
  provider: string;
  expires_in: number;
};

export type OtpEmailOwnedConflict = {
  code: "email_owned";
  message: string;
  existing: {
    token_type: string;
    external_id: string;
    provider: string;
    expires_in: number;
  };
};

export type MeEmailUpdateResponse = {
  email: string;
};

export type MembershipLabel = "base" | "psp" | "external";

export type MeProfileResponse = {
  external_id: string;
  /** Null while nobody told us her name. */
  display_name: string | null;
  email: string | null;
  membership_label: MembershipLabel;
  membership_entitled: boolean;
  billing_entitled: boolean;
  checkout_available: boolean;
  has_diagnosis: boolean;
  diagnosis: DiagnosisResponse | null;
  ui_locale: "en" | "pt-BR" | null;
  intake: {
    goal_id: string;
    motivation: string;
    years_xp?: YearsXpRange | null;
    weekly_hours?: number | null;
    answers?: Record<string, string>;
    cv_signals?: CvSignals | null;
  } | null;
};

export type LearnerAgentCredentialSummary = {
  id: string;
  name: string;
  created_at: string;
  last_used_at?: string | null;
};

export type CodingAgentConnectVisit = {
  id: string;
  name: string;
  email: string;
  adding_another: boolean;
};

export type ValidationStatus = "aprovado" | "revisar";

export type ValidationQuestion = {
  id: string;
  index: number;
  label: string;
  prompt: string;
  hint?: string | null;
  rubric_criterion: string;
};

/** The two official modalities. The free mock interview is not one of them. */
export type Modality = "interview" | "challenge";

export type ValidationQuestionsResponse = {
  attempt_id: string;
  node_id: string;
  node_title: string;
  node_icon: string;
  roadmap_id?: string | null;
  modality: Modality;
  brief?: string | null;
  pass_threshold: number;
  questions: ValidationQuestion[];
};

export type ValidationAnswer = {
  question_id: string;
  answer: string;
};

export type CriterionScore = {
  criterion: string;
  score: number;
  feedback: string;
};

export type ValidationResponse = {
  score: number;
  status: ValidationStatus;
  criteria?: CriterionScore[];
  strengths: string[];
  gaps: string[];
  next_action: string;
  mentor_summary: string;
};

export type ValidationRunResponse = {
  run_id: string;
  status: string;
  events: Array<Record<string, unknown>>;
  validation: ValidationResponse;
  node_id: string;
  node_status: string;
  mastery_score: number;
  review_recommended?: boolean;
  roadmap_id?: string | null;
  plan_update?: PlanUpdateResponse | null;
  roadmap?: RoadmapResponse | null;
};

export type MockInterviewOption = {
  letter: "A" | "B" | "C" | "D";
  text: string;
};

export type MockInterviewQuestion = ValidationQuestion & {
  phase: "base" | "gap_probe" | "scenario";
  options?: MockInterviewOption[] | null;
};

export type MockInterviewQuestionsResponse = {
  node_id: string;
  node_title: string;
  node_icon: string;
  session_id?: string | null;
  format?: "open" | "mcq";
  total_questions: number;
  questions: MockInterviewQuestion[];
};

export type MockInterviewRunResponse = ValidationRunResponse & {
  run_id?: string | null;
};

export type MockInterviewRequest = ValidationRequest & {
  session_id?: string | null;
};

export type TodayFocus = {
  node_id: string;
  title: string;
  duration_minutes: number;
  objective: string;
};

export type PlanUpdateResponse = {
  today_focus: TodayFocus;
  next_mission: string;
};

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

/** The open official attempt that pauses both assistants. */
export type PausedBy = {
  roadmap_id?: string | null;
  node_id: string;
  node_title: string;
  modality: Modality;
  opened_at: string;
};

export type Conversation = {
  /** To delete it. Null while it is empty or paused. */
  id?: string | null;
  messages: ChatMessage[];
  paused_by?: PausedBy | null;
};

export type ReviewSuggestion = {
  key: string;
  node_id: string;
  node_title: string;
  score?: number | null;
  attempted_at?: string | null;
  gaps: string[];
};

export type MentorContextSnapshot = {
  roadmap_title: string;
  next_title?: string | null;
  recent_gaps: string[];
  recent_strengths: string[];
  validation_count: number;
  last_validation_feedback?: string | null;
  suggestions: ReviewSuggestion[];
};

export type MentorRunResponse = {
  run_id: string;
  status: string;
  mentor: { reply: string; context_snapshot: MentorContextSnapshot };
  conversation_id: string;
};

export type HelpLevel = "hint" | "example" | "solution";

export type TutorRequest = {
  message: string;
  node_id: string;
  roadmap_id?: string | null;
  help: HelpLevel;
  evidence_ids?: string[];
  /** Evidence she sends without hiding what looks sensitive. */
  reveal_ids?: string[];
  reviewed_at?: Record<string, string>;
};

export type TutorRunResponse = {
  run_id: string;
  status: string;
  tutor: { reply: string; help: HelpLevel; references: string[]; used_concepts: string[] };
  conversation_id: string;
};

export type StudySection = "practice" | "concepts" | "references" | "evidence";

export type StudyPosition = {
  section: StudySection;
  reference_id?: string | null;
  focus: boolean;
};

export type FundamentalsChapterLink = {
  goal_id: string;
  section_id: string;
  title: string;
  lab_available: boolean;
};

export type StudyDesk = {
  roadmap_id?: string | null;
  roadmap_title: string;
  goal_id?: string | null;
  active: boolean;
  node: RoadmapNode;
  position?: StudyPosition | null;
  chapters: FundamentalsChapterLink[];
  paused_by?: PausedBy | null;
};

export type EvidenceKind = "explanation" | "code" | "result" | "link";

export type EvidenceDraft = { kind: EvidenceKind; title: string; body: string };

export type SensitiveFinding = {
  kind: "secret" | "email" | "phone" | "document" | "card";
  text: string;
};

export type StudyEvidence = EvidenceDraft & {
  id: string;
  updated_at: string;
  node_id: string;
  node_title?: string | null;
  sensitive: SensitiveFinding[];
};

/** Evidence she lets out. What looks sensitive is hidden unless revealed. */
export type EvidencePick = { evidence_ids: string[]; reveal_ids: string[] };

export type SharedEvidence = EvidenceDraft & { node_title: string };

export type SharedRoadmap = RoadmapResponse & { evidence: SharedEvidence[] };

/** The version ties the link to the copy she saw. */
export type SharePreview = SharedRoadmap & { version: string };

export type StudyEvidenceList = {
  evidence: StudyEvidence[];
  /** Saved before she had a Roadmap. */
  previous: StudyEvidence[];
};

export type MentorReportValidationEntry = {
  attempt_id?: string | null;
  node_id: string;
  node_title: string;
  modality?: Modality | null;
  criteria?: CriterionScore[];
  score: number;
  status: ValidationStatus;
  strengths: string[];
  gaps: string[];
  mentor_summary: string;
  recommended_intervention: string;
  validated_at?: string | null;
};

/** Study progress and validated mastery of one Node. Neither implies the other. */
export type MentorReportSkill = {
  node_id: string;
  node_title: string;
  validated: boolean;
  mastery_score: number;
  review_recommended: boolean;
  activities_completed: number;
  activities_total: number;
};

export type MentorReportStudyEntry = {
  node_id: string;
  node_title: string;
  completed_items: number;
};

export type MentorReportResponse = {
  user_id: string;
  display_name: string;
  goal: string;
  track_title: string;
  profile_label: string;
  pass_threshold?: number;
  skills?: MentorReportSkill[];
  validations: MentorReportValidationEntry[];
  previous_history?: MentorReportValidationEntry[];
  previous_study?: MentorReportStudyEntry[];
  previous_gaps?: Array<{ node_id: string; node_title: string; concept: string }>;
  learner_gaps: string[];
};

/** Universal profile dimension keys — mirrors backend PROFILE_DIMENSION_KEYS (ADR-002). */
export type RubricDimensionKey =
  | "motivation_goal"
  | "background_transfer"
  | "learning_velocity"
  | "hands_on_proof"
  | "constraints";

/** Ordered profile keys — must match backend PROFILE_DIMENSION_KEYS. */
export const PROFILE_DIMENSION_KEYS = [
  "motivation_goal",
  "background_transfer",
  "learning_velocity",
  "hands_on_proof",
  "constraints",
] as const satisfies readonly RubricDimensionKey[];

export type InterviewQuestion = {
  id: string;
  topic: string;
  rubric_key: RubricDimensionKey;
  question: string;
  example_of_answer: string;
};

export type InterviewAnswer = {
  question_id: string;
  text: string;
};

export type RubricDimensionStatus = "pending" | "mapped" | "needs_clarification";

export type RubricMapItem = {
  rubric_key: RubricDimensionKey;
  label: string;
  description: string;
  confidence: number;
  saturated: boolean;
  status: RubricDimensionStatus;
  note: string;
};

export type DiagnosisInterviewCvAttachment = {
  filename: string;
  mime_type: "application/pdf";
  content_base64: string;
  extracted_text?: string | null;
};

export type DiagnosisMode = "express" | "personalized";

export type DiagnosisIntake = {
  user_id?: string;
  goal_id: string;
  motivation: string;
  years_xp?: YearsXpRange;
  weekly_hours?: number | null;
  mode?: DiagnosisMode;
  cv?: DiagnosisInterviewCvAttachment;
};

export type InterviewTurnRequest = {
  answers: InterviewAnswer[];
};

export type InterviewTurnResponse = {
  session_id: string;
  mode?: DiagnosisMode;
  status: "asking" | "complete";
  round_count: number;
  questions: InterviewQuestion[];
  mapping_progress: RubricMapItem[];
  diagnosis?: DiagnosisResponse;
  cv_signals?: CvSignals | null;
};

export type DiagnosisInterviewStatusPhase =
  | "analyzing_intake"
  | "analyzing_cv"
  | "judging"
  | "loading_questions"
  | "planning_questions"
  | "processing_answers"
  | "finalizing";

export type DiagnosisStreamEvent =
  | { type: "interview_status"; phase: DiagnosisInterviewStatusPhase }
  | {
      type: "mapping_dimension";
      item: RubricMapItem;
      index: number;
      total: number;
    }
  | {
      type: "graph_complete";
      graph_name: string;
      output: InterviewTurnResponse & { session?: unknown };
    }
  | { type: "error"; message: string };

export type ForgeRunResponse = {
  run_id: string;
  status: string;
  events: Array<Record<string, unknown>>;
  output: Record<string, unknown> | null;
};

export type DiagnosisConfirmResponse = {
  user_id: string;
  profile_id: string;
  status: "confirmed";
};

export type KnowledgeGapItem = {
  concept: string;
  severity: "low" | "medium" | "high";
  status: "open" | "resolved";
  suggested_remediation: string | null;
  skill_node_id: string;
  updated_at: string | null;
};

export type ValidationRequest = {
  user_id?: string;
  node_id: string;
  node_title: string;
  roadmap_id?: string | null;
  modality?: Modality;
  rubric?: string[];
  answers: ValidationAnswer[];
};
