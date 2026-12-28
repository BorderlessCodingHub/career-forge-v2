"use client";

import { Terminal } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { clearPrivateIntake } from "@/lib/onboarding-session";

import { NavRow } from "@/components/account/parts";
import { ConversationHistory } from "@/components/privacy/ConversationHistory";
import { CvDataSection } from "@/components/privacy/CvDataSection";
import { DeleteAccount } from "@/components/privacy/DeleteAccount";
import { ExportData } from "@/components/privacy/ExportData";
import { ShareLinks } from "@/components/privacy/ShareLinks";
import { usePrivateData } from "@/components/privacy/usePrivateData";
import { Button } from "@/components/ui/Button";
import { getPrivacySettings, updateStudyReminders } from "@/lib/api-client";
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
        <p className="st-panel mb-6 text-text-primary">
          {t("deletionPending")}{" "}
          <a href="#delete-account" className="underline underline-offset-4">{t("deletionStatus")}</a>
        </p>
      ) : null}
      <div className="ac-grid">
        <div className="ac-stack">
          <ExportData />
          <CvDataSection />
          <ConversationHistory />
          {settings ? (
            <DeleteAccount
              settings={settings}
              onChange={(next) => {
                setData(next);
                setRequests((n) => n + 1);
              }}
            />
          ) : null}
        </div>
        <div className="ac-stack">
          <ReminderSettings settings={settings} failed={failed} onChange={setData} onRetry={retry} />
          <section className="st-panel ac-panel">
            <h2>{t("connections")}</h2>
            <NavRow href="/coding-agent" icon={Terminal} label={t("agents")} detail={t("agentsNote")} />
          </section>
          {/* The request withdraws every link, so the list is read again. */}
          <ShareLinks key={requests} />
        </div>
      </div>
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
      const saved = await updateStudyReminders({ study_reminders: enabled });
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
      <section className="st-panel ac-panel">
        <p role="alert" className="text-sm text-warning">{t("loadFailed")}</p>
        <Button type="button" variant="ghost" className="mt-3" onClick={onRetry}>
          {t("retry")}
        </Button>
      </section>
    ) : <p role="status" className="st-panel">{t("loading")}</p>;
  }

  const on = settings.study_reminders;

  return (
    <section className="st-panel ac-panel" aria-labelledby="reminders">
      <div className="ac-between">
        <h2 id="reminders">{t("study")}</h2>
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
            className={`flex h-6 w-10 items-center rounded-full border p-0.5 ${on ? "justify-end border-accent bg-accent" : "justify-start border-text-muted bg-bg"}`}
          >
            <span className="h-4 w-4 rounded-full bg-text-primary" />
          </span>
          {t(on ? "on" : "off")}
        </button>
      </div>
      <p id="reminders-description" className="ac-detail">{t("about")}</p>
      <Link href="/account/preferences" className="ac-detail underline underline-offset-4">{t("chooseDays")}</Link>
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
