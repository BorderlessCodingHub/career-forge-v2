"use client";

import { Send, Sparkles, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";

import { SensitiveNotice } from "@/components/privacy/SensitiveNotice";
import { Button, ButtonLink } from "@/components/ui";
import { ConfirmAction } from "@/components/ui/ConfirmAction";
import {
  deleteConversations,
  dismissMentorSuggestion,
  getMentorContext,
  getMentorConversation,
  getTutorConversation,
  leaveAssessment,
  listStudyEvidence,
  sendMentorMessage,
  sendTutorMessage,
} from "@/lib/api-client";
import { evidenceName } from "@/lib/evidence-name";
import { formatDateTime } from "@/lib/format-date";
import { holdPage } from "@/lib/hold-page";
import { NARROW, useMediaQuery } from "@/lib/hooks/useMediaQuery";
import { keepDraft, readDraft } from "@/lib/session/drafts";
import { nodePath } from "@/lib/study-path";
import type {
  ChatMessage,
  Conversation,
  HelpLevel,
  MentorContextSnapshot,
  StudyEvidence,
} from "@/types/contracts";

export type AssistantRole = "tutor" | "mentor";

type AssistantDrawerProps = {
  /** The assistant on screen. Closed when null. */
  role: AssistantRole | null;
  onRole: (role: AssistantRole) => void;
  onClose: () => void;
  node?: { node_id: string; title: string } | null;
  roadmapId?: string | null;
  roadmapTitle?: string;
  /** Evidence she chose to discuss before opening the Tutor. */
  evidenceId?: string | null;
  /** Sits beside the page instead of over it. Narrow screens always get the panel over it. */
  docked?: boolean;
};

const HELP: HelpLevel[] = ["hint", "example", "solution"];

/** The Tutor speaks about one Node. The Mentor speaks about the whole Roadmap. */
export function AssistantDrawer({
  role,
  onRole,
  onClose,
  node,
  roadmapId = null,
  roadmapTitle = "",
  evidenceId = null,
  docked = false,
}: AssistantDrawerProps) {
  const t = useTranslations("assistant");
  const panel = useRef<HTMLElement>(null);
  const open = role !== null;
  const narrow = useMediaQuery(NARROW);
  const beside = docked && !narrow;

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    const release = beside ? () => undefined : holdPage(panel.current);
    panel.current?.focus({ preventScroll: true });
    // Capture, so that Escape closes this panel and not also the one under it.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // A question inside the panel closes first.
      if (event.target instanceof Element && event.target.closest("[data-inline-confirm]")) return;
      // Beside the page, Escape belongs to the panel only while she is in it.
      if (beside && !panel.current?.contains(event.target as Node)) return;
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      release();
      if (opener instanceof HTMLElement) opener.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onClose is new on every render
  }, [open, beside]);

  if (role === null) return null;
  const about = role === "tutor" ? (node?.title ?? "") : roadmapTitle;

  return (
    <>
      {beside ? null : (
        <button
          type="button"
          aria-label={t("close")}
          tabIndex={-1}
          className="fixed inset-0 z-40 bg-black/40"
          onClick={onClose}
          data-shade
          data-testid="assistant-backdrop"
        />
      )}
      <aside
        ref={panel}
        tabIndex={-1}
        role={beside ? undefined : "dialog"}
        aria-modal={beside ? undefined : true}
        aria-label={t("title")}
        className={`st-side st-panel st-stack outline-none ${beside ? "" : "is-drawer"}`}
        data-testid="assistant-drawer"
      >
        <div className="st-between flex-nowrap">
          <p className="studio-tag flex items-center gap-2">
            <Sparkles className="h-4 w-4" aria-hidden />
            {t("title")}
          </p>
          <button
            type="button"
            data-button="quiet"
            className="st-icon"
            aria-label={t("close")}
            onClick={onClose}
          >
            <X className="h-[18px] w-[18px]" aria-hidden />
          </button>
        </div>
        <div className="st-picks" role="group" aria-label={t("choose")}>
          {(["tutor", "mentor"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={role === option}
              disabled={option === "tutor" && !node}
              onClick={() => onRole(option)}
              className="disabled:opacity-45"
              data-testid={`assistant-role-${option}`}
            >
              {t(option)}
            </button>
          ))}
        </div>
        <strong className="text-[15px] [overflow-wrap:anywhere]">
          {about
            ? t(role === "tutor" ? "tutorAbout" : "mentorAbout", { title: about })
            : t("mentorAboutTrail")}
        </strong>
        {/* A new context is a new conversation, so nothing of the last one carries over. */}
        <Thread
          key={[role, roadmapId, role === "tutor" ? node?.node_id : "", evidenceId].join("/")}
          role={role}
          node={node ?? null}
          roadmapId={roadmapId}
          evidenceId={evidenceId}
          onClose={onClose}
        />
      </aside>
    </>
  );
}

type ThreadProps = {
  role: AssistantRole;
  node: { node_id: string; title: string } | null;
  roadmapId: string | null;
  evidenceId: string | null;
  onClose: () => void;
};

function Thread({ role, node, roadmapId, evidenceId, onClose }: ThreadProps) {
  const t = useTranslations("assistant");
  const nodeId = node?.node_id;
  const mounted = useRef(true);
  // Only the last read counts, and none that started before a message was sent.
  const read = useRef(0);
  const end = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [paused, setPaused] = useState<Conversation["paused_by"]>(null);
  const [context, setContext] = useState<MentorContextSnapshot | null>(null);
  const [evidence, setEvidence] = useState<StudyEvidence[]>([]);
  const [picked, setPicked] = useState<string[]>(evidenceId ? [evidenceId] : []);
  const [revealed, setRevealed] = useState<string[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [help, setHelp] = useState<HelpLevel>("hint");
  // Kept when the panel closes or changes subject. Never on the server or in the browser.
  const conversation = [role, roadmapId, role === "tutor" ? nodeId : ""].join("/");
  const [draft, setDraft] = useState(() => readDraft(conversation));
  const write = (text: string) => {
    keepDraft(conversation, text);
    setDraft(text);
  };
  const [ready, setReady] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<"failed" | "loadFailed" | "deleteFailed" | null>(null);

  const load = useCallback(async () => {
    const mine = ++read.current;
    // The Mentor's reasons speak about gaps, so they wait while an assessment is open.
    const readContext = () => {
      if (role !== "mentor") return;
      void getMentorContext(roadmapId)
        .then((next) => mounted.current && mine === read.current && setContext(next))
        .catch(() => undefined);
    };
    try {
      const conversation =
        role === "tutor" && nodeId
          ? await getTutorConversation(nodeId, roadmapId)
          : await getMentorConversation(roadmapId);
      if (!mounted.current || mine !== read.current) return;
      setMessages(conversation.messages);
      setConversationId(conversation.id ?? null);
      setPaused(conversation.paused_by ?? null);
      if (conversation.paused_by) setContext(null);
      else readContext();
      setReady(true);
    } catch {
      if (!mounted.current || mine !== read.current) return;
      setError("loadFailed");
      readContext();
    }
  }, [nodeId, roadmapId, role]);

  // An extra. The conversation works without it.
  const loadEvidence = useCallback(async () => {
    if (role !== "tutor" || !nodeId) return;
    try {
      const next = await listStudyEvidence(nodeId, roadmapId);
      if (mounted.current) setEvidence(next.evidence);
    } catch {
      // Keep what is listed.
    }
  }, [nodeId, roadmapId, role]);

  useEffect(() => {
    mounted.current = true;
    void load();
    void loadEvidence();
    return () => {
      mounted.current = false;
    };
  }, [load, loadEvidence]);

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [messages, sending]);

  async function send() {
    const message = draft.trim();
    if (!message || sending || deleting || !ready) return;
    read.current += 1;
    setMessages((current) => [...current, { role: "user", content: message }]);
    write("");
    // One disclosure per message, including when the request fails.
    setPicked([]);
    setRevealed([]);
    setSending(true);
    setError(null);
    try {
      const run =
        role === "tutor" && nodeId
          ? await sendTutorMessage({
              message,
              node_id: nodeId,
              roadmap_id: roadmapId,
              help,
              evidence_ids: picked,
              reveal_ids: revealed,
              reviewed_at: Object.fromEntries(
                evidence.filter((item) => revealed.includes(item.id))
                  .map((item) => [item.id, item.updated_at]),
              ),
            })
          : await sendMentorMessage({ message, roadmap_id: roadmapId });
      if (!mounted.current) return;
      const { reply } = "tutor" in run ? run.tutor : run.mentor;
      setConversationId(run.conversation_id);
      setMessages((current) => [...current, { role: "assistant", content: reply }]);
      // The next solution needs its own request.
      setHelp("hint");
    } catch {
      // What she wrote meanwhile comes first.
      if (!readDraft(conversation).trim()) write(message);
      if (!mounted.current) return;
      setMessages((current) => current.slice(0, -1));
      setError("failed");
      // In another tab an assessment may have been opened, or the evidence edited.
      void load();
      void loadEvidence();
    } finally {
      if (mounted.current) setSending(false);
    }
  }

  async function forget() {
    if (!conversationId) return false;
    setDeleting(true);
    setError(null);
    read.current += 1;
    try {
      await deleteConversations(conversationId);
      if (!mounted.current) return true;
      setMessages([]);
      setPicked([]);
      setRevealed([]);
      setConversationId(null);
      input.current?.focus();
      return true;
    } catch {
      if (mounted.current) setError("deleteFailed");
      return false;
    } finally {
      if (mounted.current) setDeleting(false);
    }
  }

  async function leave() {
    if (!paused) return;
    try {
      await leaveAssessment(paused.node_id, paused.modality, paused.roadmap_id);
      await load();
    } catch {
      if (mounted.current) setError("failed");
    }
  }

  async function ignore(key: string) {
    try {
      await dismissMentorSuggestion(key, roadmapId);
      if (!mounted.current) return;
      setContext(
        (current) =>
          current && {
            ...current,
            suggestions: current.suggestions.filter((item) => item.key !== key),
          },
      );
    } catch {
      if (mounted.current) setError("failed");
    }
  }

  const empty =
    role === "tutor"
      ? t("tutorEmpty", { title: node?.title ?? "" })
      : t(context && context.validation_count === 0 ? "mentorStart" : "mentorEmpty");

  return (
    <>
      <div className="st-thread">
        {context?.suggestions.map((item) => (
          <Suggestion
            key={item.key}
            item={item}
            roadmapId={roadmapId}
            onOpen={onClose}
            onIgnore={() => void ignore(item.key)}
          />
        ))}
        {ready && messages.length === 0 && (
          <>
            <p>{empty}</p>
            {context?.next_title && <p>{t("nextSkill", { title: context.next_title })}</p>}
          </>
        )}
        <div role="log" aria-live="polite" className="st-messages" data-testid="assistant-messages">
          {messages.map((message, index) => (
            <p key={index} data-from={message.role}>
              <span className="sr-only">{message.role === "user" ? t("you") : t(role)}: </span>
              {message.content}
            </p>
          ))}
          {sending && <p className="text-text-secondary">{t("thinking")}</p>}
        </div>
        {conversationId && messages.length > 0 && !sending && (
          <ConfirmAction
            prompt={t("deletePrompt")}
            cancelLabel={t("cancel")}
            confirmLabel={t("deleteConfirm")}
            onConfirm={forget}
          >
            {t("delete")}
          </ConfirmAction>
        )}
        <div ref={end} />
      </div>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {t(error)}
        </p>
      )}

      <div>
        {paused ? (
          <div data-testid="assistant-paused">
            <p className="text-sm font-semibold text-text-primary">{t("pausedTitle")}</p>
            <p className="mt-1 text-sm text-text-secondary">
              {t("pausedBody", { title: paused.node_title })}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <ButtonLink
                href={nodePath("/validate", paused.node_id, paused.roadmap_id, { mode: paused.modality })}
                variant="ghost"
              >
                {t("pausedReturn")}
              </ButtonLink>
              <Button type="button" variant="quiet" onClick={() => void leave()}>
                {t("pausedLeave")}
              </Button>
            </div>
          </div>
        ) : (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
          >
            {role === "tutor" && (
              <fieldset>
                <legend className="mb-2 text-xs text-text-secondary">{t("helpLabel")}</legend>
                <div className="st-quick">
                  {HELP.map((level) => (
                    <label key={level}>
                      <input
                        type="radio"
                        name="assistant-help"
                        className="sr-only"
                        checked={help === level}
                        onChange={() => setHelp(level)}
                        data-testid={`assistant-help-${level}`}
                      />
                      {t(`help.${level}`)}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            {role === "tutor" && evidence.length > 0 && (
              <details open={picked.length > 0}>
                <summary className="cursor-pointer text-sm text-text-secondary">
                  {t("evidenceLabel")}
                </summary>
                <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto">
                  {evidence.map((item) => (
                    <li key={item.id}>
                      <label className="flex items-start gap-2 text-sm text-text-primary">
                        <input
                          type="checkbox"
                          className="mt-1 accent-accent"
                          checked={picked.includes(item.id)}
                          disabled={!picked.includes(item.id) && picked.length >= 5}
                          onChange={(event) => {
                            // Ticking it again starts hidden again.
                            setRevealed((current) => current.filter((id) => id !== item.id));
                            setPicked((current) =>
                              event.target.checked
                                ? [...current, item.id]
                                : current.filter((id) => id !== item.id),
                            );
                          }}
                        />
                        <span className="min-w-0 truncate">
                          {evidenceName(item)}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-text-secondary">{t("evidenceNote")}</p>
                <div className="mt-2 space-y-2">
                  {evidence
                    .filter((item) => picked.includes(item.id))
                    .map((item) => (
                      <SensitiveNotice
                        key={item.id}
                        title={evidenceName(item)}
                        findings={item.sensitive}
                        revealed={revealed.includes(item.id)}
                        onReveal={(reveal) =>
                          setRevealed((current) =>
                            reveal ? [...current, item.id] : current.filter((id) => id !== item.id),
                          )
                        }
                      />
                    ))}
                </div>
              </details>
            )}
            <div className="st-chat-bar">
              <input
                ref={input}
                value={draft}
                onChange={(event) => write(event.target.value)}
                maxLength={4000}
                aria-label={t("placeholder")}
                placeholder={t("placeholder")}
                className="st-input flex-1"
                data-testid="assistant-input"
              />
              <Button
                type="submit"
                aria-label={t("send")}
                disabled={!draft.trim() || sending || deleting || !ready}
                data-testid="assistant-send"
              >
                <Send className="h-[18px] w-[18px]" aria-hidden />
              </Button>
            </div>
          </form>
        )}
      </div>
    </>
  );
}

function Suggestion({
  item,
  roadmapId,
  onOpen,
  onIgnore,
}: {
  item: MentorContextSnapshot["suggestions"][number];
  roadmapId: string | null;
  onOpen: () => void;
  onIgnore: () => void;
}) {
  const t = useTranslations("assistant");
  const locale = useLocale();
  return (
    <section
      className="rounded-lg border border-warning/40 bg-surface-elevated p-4 text-sm"
      data-testid="mentor-suggestion"
    >
      <h3 className="font-semibold text-text-primary">
        {t("suggestionTitle", { title: item.node_title })}
      </h3>
      <p className="mt-1">
        {item.score != null && item.attempted_at
          ? t("suggestionReason", {
              score: item.score,
              date: formatDateTime(item.attempted_at, locale),
            })
          : t("suggestionReasonEarlier")}
      </p>
      {item.gaps[0] && <p className="mt-1">{t("suggestionGap", { gap: item.gaps[0] })}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <ButtonLink href={nodePath("/study", item.node_id, roadmapId)} onClick={onOpen} variant="ghost">
          {t("suggestionOpen")}
        </ButtonLink>
        <Button type="button" variant="quiet" onClick={onIgnore}>
          {t("suggestionIgnore")}
        </Button>
      </div>
      <p className="mt-2 text-xs">{t("suggestionNote")}</p>
    </section>
  );
}
