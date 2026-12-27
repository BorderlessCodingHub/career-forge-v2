"use client";

import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { SensitiveNotice } from "@/components/privacy/SensitiveNotice";
import { Button, DismissButton } from "@/components/ui";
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
}: AssistantDrawerProps) {
  const t = useTranslations("assistant");
  const panel = useRef<HTMLElement>(null);
  const open = role !== null;

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    panel.current?.focus();
    // Capture, so that Escape closes this panel and not also the one under it.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // A question inside the panel closes first.
      if (event.target instanceof Element && event.target.closest("[data-inline-confirm]")) return;
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      if (opener instanceof HTMLElement) opener.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onClose is new on every render
  }, [open]);

  if (role === null) return null;
  const about = role === "tutor" ? (node?.title ?? "") : roadmapTitle;

  return (
    <>
      <button
        type="button"
        aria-label={t("close")}
        tabIndex={-1}
        className="fixed inset-0 z-40 bg-black/40"
        onClick={onClose}
        data-testid="assistant-backdrop"
      />
      <aside
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={t("title")}
        className="fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col border-l border-border bg-surface-elevated shadow-xl outline-none"
        data-testid="assistant-drawer"
      >
        <div className="border-b border-border px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex gap-2" role="group" aria-label={t("choose")}>
              {(["tutor", "mentor"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={role === option}
                  disabled={option === "tutor" && !node}
                  onClick={() => onRole(option)}
                  className={`rounded-md border px-3 py-1.5 text-sm font-medium disabled:opacity-45 ${
                    role === option
                      ? "border-accent text-text-primary"
                      : "border-border text-text-secondary hover:text-text-primary"
                  }`}
                  data-testid={`assistant-role-${option}`}
                >
                  {t(option)}
                </button>
              ))}
            </div>
            <DismissButton label={t("close")} onClick={onClose} />
          </div>
          <p className="mt-2 text-sm text-text-secondary">
            {about
              ? t(role === "tutor" ? "tutorAbout" : "mentorAbout", { title: about })
              : t("mentorAboutTrail")}
          </p>
        </div>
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
  const [draft, setDraft] = useState("");
  const [ready, setReady] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<"failed" | "loadFailed" | "deleteFailed" | null>(null);

  const load = useCallback(async () => {
    const mine = ++read.current;
    try {
      const conversation =
        role === "tutor" && nodeId
          ? await getTutorConversation(nodeId, roadmapId)
          : await getMentorConversation(roadmapId);
      if (!mounted.current || mine !== read.current) return;
      setMessages(conversation.messages);
      setConversationId(conversation.id ?? null);
      setPaused(conversation.paused_by ?? null);
      setReady(true);
    } catch {
      if (mounted.current && mine === read.current) setError("loadFailed");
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
    if (role === "mentor") {
      void getMentorContext(roadmapId)
        .then((next) => mounted.current && setContext(next))
        .catch(() => undefined);
    }
    return () => {
      mounted.current = false;
    };
  }, [load, loadEvidence, roadmapId, role]);

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [messages, sending]);

  async function send() {
    const message = draft.trim();
    if (!message || sending || deleting || !ready) return;
    read.current += 1;
    setMessages((current) => [...current, { role: "user", content: message }]);
    setDraft("");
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
      if (!mounted.current) return;
      setMessages((current) => current.slice(0, -1));
      setDraft(message);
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
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-5">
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
          <div className="rounded-md border border-border bg-surface px-4 py-3 text-sm text-text-secondary">
            <p>{empty}</p>
            {context?.next_title && (
              <p className="mt-2">{t("nextSkill", { title: context.next_title })}</p>
            )}
          </div>
        )}
        <div role="log" aria-live="polite" className="space-y-3" data-testid="assistant-messages">
          {messages.map((message, index) => (
            <div
              key={index}
              className={`max-w-[90%] whitespace-pre-wrap rounded-md px-4 py-3 text-sm [overflow-wrap:anywhere] ${
                message.role === "user"
                  ? "ml-auto bg-accent/20 text-text-primary"
                  : "mr-auto border border-border bg-surface text-text-secondary"
              }`}
            >
              <span className="sr-only">{message.role === "user" ? t("you") : t(role)}: </span>
              {message.content}
            </div>
          ))}
          {sending && <p className="text-sm text-text-secondary">{t("thinking")}</p>}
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
        <p role="alert" className="px-5 pb-2 text-sm text-danger">
          {t(error)}
        </p>
      )}

      <div className="max-h-[60%] overflow-y-auto border-t border-border px-5 py-4">
        {paused ? (
          <div data-testid="assistant-paused">
            <p className="text-sm font-semibold text-text-primary">{t("pausedTitle")}</p>
            <p className="mt-1 text-sm text-text-secondary">
              {t("pausedBody", { title: paused.node_title })}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link
                href={nodePath("/validate", paused.node_id, paused.roadmap_id, { mode: paused.modality })}
                className="rounded-md border border-border px-4 py-2 text-sm font-medium text-text-primary hover:border-accent"
              >
                {t("pausedReturn")}
              </Link>
              <Button type="button" variant="ghost" onClick={() => void leave()}>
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
                <legend className="text-xs text-text-secondary">{t("helpLabel")}</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {HELP.map((level) => (
                    <label
                      key={level}
                      className="flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm text-text-primary has-[:checked]:border-accent"
                    >
                      <input
                        type="radio"
                        name="assistant-help"
                        className="accent-accent"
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
            <div className="flex gap-2">
              <input
                ref={input}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                maxLength={4000}
                aria-label={t("placeholder")}
                placeholder={t("placeholder")}
                className="min-w-0 flex-1 rounded-md border border-border bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted"
                data-testid="assistant-input"
              />
              <Button
                type="submit"
                disabled={!draft.trim() || sending || deleting || !ready}
                data-testid="assistant-send"
              >
                {t("send")}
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
      className="rounded-md border border-warning/40 bg-surface px-4 py-3 text-sm text-text-secondary"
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
        <Link
          href={nodePath("/study", item.node_id, roadmapId)}
          onClick={onOpen}
          className="font-medium text-text-primary underline underline-offset-4"
        >
          {t("suggestionOpen")}
        </Link>
        <button
          type="button"
          onClick={onIgnore}
          className="font-medium underline underline-offset-4 hover:text-text-primary"
        >
          {t("suggestionIgnore")}
        </button>
      </div>
      <p className="mt-2 text-xs">{t("suggestionNote")}</p>
    </section>
  );
}
