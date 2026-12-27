"use client";

import { MessageSquare, Send, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState, type FormEvent } from "react";

import { AccountScreen, Panel, Row } from "@/components/account/parts";
import { Button } from "@/components/ui";
import {
  FeedbackLimitError,
  getMyProfile,
  submitLearnerFeedback,
} from "@/lib/api-client";
import { loadEmailIdentitySession } from "@/lib/user-session";

type Phase = "loading" | "signed-out" | "no-email" | "unavailable" | "ready";

function notePath(): string | null {
  if (typeof window === "undefined") return null;
  const from = new URLSearchParams(window.location.search).get("from");
  if (from && from.startsWith("/") && !from.includes("://")) return from;
  return window.location.pathname || null;
}

export function FeedbackPage() {
  const t = useTranslations("feedback");
  const [phase, setPhase] = useState<Phase>("loading");
  const [email, setEmail] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [thanks, setThanks] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void loadEmailIdentitySession()
      .then((externalId) => {
        if (cancelled) return null;
        if (!externalId) {
          setPhase("signed-out");
          return null;
        }
        return getMyProfile();
      })
      .then((profile) => {
        if (cancelled || !profile) return;
        if (!profile.email) {
          setPhase("no-email");
          return;
        }
        setEmail(profile.email);
        setPhase("ready");
      })
      .catch(() => {
        if (!cancelled) setPhase("unavailable");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!message.trim()) {
      setThanks(false);
      setError(t("required"));
      return;
    }
    setSending(true);
    setError(null);
    try {
      await submitLearnerFeedback({ message, path: notePath() });
      setMessage("");
      setThanks(true);
    } catch (cause) {
      setThanks(false);
      setError(cause instanceof FeedbackLimitError ? t("limit") : t("failed"));
    } finally {
      setSending(false);
    }
  }

  const blocked =
    phase === "signed-out" ? t("signedOut")
    : phase === "no-email" ? t("noEmail")
    : phase === "unavailable" ? t("unavailable")
    : null;

  return (
    <AccountScreen
      back={{ href: "/account", label: t("account") }}
      title={t("title")}
      lead={t("lead")}
    >
      <div className="ac-grid">
        <Panel title={t("yourMessage")}>
          {blocked ? <p data-testid="feedback-blocked">{blocked}</p> : null}
          {phase === "ready" && email ? (
            <form className="ac-stack" onSubmit={(event) => void submit(event)}>
              <div className="st-field">
                <label htmlFor="feedback-message">{t("messageLabel")}</label>
                <textarea
                  id="feedback-message"
                  value={message}
                  maxLength={2000}
                  rows={6}
                  disabled={sending}
                  data-testid="feedback-message"
                  onChange={(event) => setMessage(event.target.value)}
                />
              </div>
              {thanks ? (
                <p role="status" className="text-text-primary" data-testid="feedback-thanks">
                  {t("thanks")}
                </p>
              ) : null}
              {error ? (
                <p className="text-warning" role="alert" data-testid="feedback-error">
                  {error}
                </p>
              ) : null}
              <div className="ac-actions">
                <Button type="submit" disabled={sending} data-testid="feedback-submit">
                  {sending ? t("sending") : t("submit")}
                  <Send className="h-[17px] w-[17px]" aria-hidden />
                </Button>
              </div>
            </form>
          ) : null}
        </Panel>
        <Panel title={t("channel")}>
          <Row
            icon={MessageSquare}
            label={t("answer")}
            detail={<span data-testid="feedback-courtesy">{t("courtesy")}</span>}
          />
          {email ? (
            <Row icon={UserRound} label={t("emailLabel")} detail={<span data-testid="feedback-email">{email}</span>} />
          ) : null}
        </Panel>
      </div>
    </AccountScreen>
  );
}
