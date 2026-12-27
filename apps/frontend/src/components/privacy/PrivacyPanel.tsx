"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { clearPrivateIntake } from "@/lib/onboarding-session";

import { ConversationHistory } from "@/components/privacy/ConversationHistory";
import { CvDataSection } from "@/components/privacy/CvDataSection";
import { DeleteAccount } from "@/components/privacy/DeleteAccount";
import { ExportData } from "@/components/privacy/ExportData";
import { ShareLinks } from "@/components/privacy/ShareLinks";
import { usePrivateData } from "@/components/privacy/usePrivateData";
import { Button } from "@/components/ui/Button";
import { getPrivacySettings, setStudyReminders } from "@/lib/api-client";
import type { PrivacySettings } from "@/types/contracts";

export function PrivacyPanel() {
  const { data: settings, failed, setData, retry } = usePrivateData(getPrivacySettings);
  const [requests, setRequests] = useState(0);
  const t = useTranslations("privacyControls");
  const pending = Boolean(settings?.deletion_requested_at && !settings.deletion_completed_at);
  useEffect(() => {
    if (!pending) return;
    const timer = window.setInterval(retry, 60000);
    window.addEventListener("focus", retry);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", retry);
    };
  }, [pending, retry]);

  useEffect(() => {
    if (settings?.deletion_completed_at) {
      clearPrivateIntake();
    }
  }, [settings?.deletion_completed_at]);

  if (settings?.deletion_completed_at) {
    return <DeleteAccount settings={settings} onChange={setData} />;
  }
  return (
    <>
      {settings?.deletion_requested_at ? (
        <p className="mt-8 rounded-md border border-border bg-surface p-4 text-sm leading-6 text-text-primary">
          {t("deletionPending")}{" "}
          <a href="#delete-account" className="underline underline-offset-4">{t("deletionStatus")}</a>
        </p>
      ) : null}
      <ReminderSettings settings={settings} failed={failed} onChange={setData} onRetry={retry} />
      {/* The request withdraws every link, so the list is read again. */}
      <ShareLinks key={requests} />
      <CvDataSection />
      <ConversationHistory />
      <ExportData />
      {settings ? (
        <DeleteAccount
          settings={settings}
          onChange={(next) => {
            setData(next);
            setRequests((n) => n + 1);
          }}
        />
      ) : null}
    </>
  );
}

type ReminderSettingsProps = {
  settings: PrivacySettings | null;
  failed: boolean;
  onChange: (next: PrivacySettings) => void;
  onRetry: () => void;
};

function ReminderSettings({ settings, failed, onChange, onRetry }: ReminderSettingsProps) {
  const t = useTranslations("privacyControls");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<"savedOff" | "savedOn" | "saveFailed" | null>(null);

  async function toggle(enabled: boolean) {
    setBusy(true);
    setNotice(null);
    try {
      const saved = await setStudyReminders(enabled);
      onChange(saved);
      setNotice(saved.study_reminders ? "savedOn" : "savedOff");
    } catch {
      setNotice("saveFailed");
    } finally {
      setBusy(false);
    }
  }

  if (!settings) {
    return failed ? (
      <section className="mt-8">
        <p role="alert" className="text-sm text-warning">{t("loadFailed")}</p>
        <Button type="button" variant="ghost" className="mt-3" onClick={onRetry}>
          {t("retry")}
        </Button>
      </section>
    ) : <p role="status" className="mt-8 text-sm text-text-secondary">{t("loading")}</p>;
  }

  const on = settings.study_reminders;

  return (
    <section className="mt-8" aria-labelledby="reminders">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 id="reminders" className="text-sm font-medium text-text-primary">{t("study")}</h2>
        <button
          type="button"
          role="switch"
          aria-labelledby="reminders"
          aria-describedby="reminders-description"
          aria-checked={on}
          disabled={busy || Boolean(settings.deletion_requested_at)}
          className="inline-flex items-center gap-2 text-sm text-text-secondary hover:text-text-primary disabled:opacity-50"
          onClick={() => void toggle(!on)}
        >
          <span
            aria-hidden
            className={`flex h-6 w-10 items-center rounded-full border border-border p-0.5 ${on ? "justify-end bg-accent" : "justify-start bg-surface"}`}
          >
            <span className="h-4 w-4 rounded-full bg-text-primary" />
          </span>
          {t(on ? "on" : "off")}
        </button>
      </div>
      <p id="reminders-description" className="mt-2 text-sm leading-6 text-text-secondary">{t("about")}</p>
      {notice ? (
        <p
          role={notice === "saveFailed" ? "alert" : "status"}
          className={`mt-2 text-sm ${notice === "saveFailed" ? "text-warning" : "text-text-secondary"}`}
        >
          {t(notice)}
        </p>
      ) : null}
    </section>
  );
}
