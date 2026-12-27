"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCallback, useRef, useState } from "react";

import { PrivacySection, type Notice } from "@/components/privacy/PrivacySection";
import { usePrivateData } from "@/components/privacy/usePrivateData";
import { ConfirmAction } from "@/components/ui/ConfirmAction";
import { InlineConfirm } from "@/components/ui/InlineConfirm";
import { deleteConversations, listConversations, readSavedConversation } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format-date";
import { useTrailTitle } from "@/lib/trail-title";

const actionClass =
  "py-1 text-sm font-medium text-text-secondary hover:text-text-primary disabled:opacity-50";

/** What was said, so she can decide what to keep. */
function SavedMessages({ id }: { id: string }) {
  const t = useTranslations("conversations");
  const read = useCallback(() => readSavedConversation(id), [id]);
  const { data, failed } = usePrivateData(read);
  if (failed) return <p role="alert" className="mt-2 text-sm text-warning">{t("readFailed")}</p>;
  if (!data) return <p role="status" className="mt-2 text-sm text-text-secondary">{t("reading")}</p>;
  return (
    <ol className="mt-3 max-h-80 space-y-3 overflow-y-auto border-l border-border pl-3" tabIndex={0}>
      {data.map((message, index) => (
        <li key={index} className="text-sm leading-6 text-text-secondary">
          <p className="text-xs font-semibold text-text-primary">{t(message.role === "user" ? "you" : "answer")}</p>
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{message.content}</p>
        </li>
      ))}
    </ol>
  );
}

export function ConversationHistory() {
  const t = useTranslations("conversations");
  const trailTitle = useTrailTitle();
  const tp = useTranslations("privacyControls");
  const locale = useLocale();
  const heading = useRef<HTMLHeadingElement>(null);
  const { data, failed, setData, retry } = usePrivateData(listConversations);
  const [reading, setReading] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  /** One conversation, or all of them. */
  async function remove(id?: string): Promise<boolean> {
    setBusy(true);
    setNotice(null);
    try {
      await deleteConversations(id);
      setData(id ? (data ?? []).filter((item) => item.id !== id) : []);
      setAsking(null);
      setNotice({ text: t(id ? "deleted" : "allDeleted") });
      heading.current?.focus();
      return true;
    } catch {
      setNotice({ text: t("deleteFailed"), failed: true });
      return false;
    } finally {
      setBusy(false);
    }
  }

  const items = data ?? [];
  return (
    <PrivacySection
      ref={heading}
      id="conversations"
      title={t("title")}
      about={t("about")}
      notice={notice}
      state={failed ? "failed" : data ? "ready" : "loading"}
      onRetry={retry}
    >
      {items.length === 0 ? (
        <p className="mt-3 text-sm text-text-secondary">{t("empty")}</p>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-border border-y border-border">
            {items.map((item) => {
              const trail = item.roadmap_title ? trailTitle(item.roadmap_title) : null;
              const about = item.node_title ?? trail;
              const name = t(item.assistant);
              return (
                <li key={item.id} className="py-3" data-testid="conversation-row">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 text-xs leading-5 text-text-secondary">
                      <p className="text-sm text-text-primary [overflow-wrap:anywhere]">
                        {item.node_title ? t("named", { assistant: name, about: item.node_title }) : name}
                      </p>
                      <p className="[overflow-wrap:anywhere]">{trail ?? t(item.archived ? "archived" : "earlier")}</p>
                      <p>
                        {t("detail", {
                          count: item.messages,
                          date: formatDateTime(item.last_at, locale),
                        })}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-4">
                      <button
                        type="button"
                        aria-label={t(reading === item.id ? "closeLabel" : "readLabel", {
                          assistant: name, about: about ?? "",
                        })}
                        aria-expanded={reading === item.id}
                        className={actionClass}
                        onClick={() => setReading(reading === item.id ? null : item.id)}
                      >
                        {t(reading === item.id ? "close" : "read")}
                      </button>
                      <button
                        type="button"
                        id={`delete-conversation-${item.id}`}
                        aria-label={t("deleteLabel", { assistant: name, about: about ?? "" })}
                        aria-expanded={asking === item.id}
                        disabled={busy}
                        className={actionClass}
                        onClick={() => {
                          setNotice(null);
                          setAsking(asking === item.id ? null : item.id);
                        }}
                      >
                        {t("delete")}
                      </button>
                    </div>
                  </div>
                  {reading === item.id && <SavedMessages id={item.id} />}
                  {asking === item.id && (
                    <InlineConfirm
                      prompt={t("deletePrompt")}
                      cancelLabel={tp("cancel")}
                      confirmLabel={t("deleteConfirm")}
                      busy={busy}
                      onCancel={() => {
                        setAsking(null);
                        document.getElementById(`delete-conversation-${item.id}`)?.focus();
                      }}
                      onConfirm={() => void remove(item.id)}
                    />
                  )}
                </li>
              );
            })}
          </ul>
          <ConfirmAction
            prompt={t("deleteAllPrompt")}
            cancelLabel={tp("cancel")}
            confirmLabel={t("deleteAllConfirm")}
            className="mt-3"
            disabled={busy}
            onConfirm={() => remove()}
          >
            {t("deleteAll")}
          </ConfirmAction>
        </>
      )}
    </PrivacySection>
  );
}
