"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { PrivacySection, type Notice } from "@/components/privacy/PrivacySection";
import { ConfirmAction } from "@/components/ui/ConfirmAction";
import { requestAccountDeletion } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format-date";
import type { PrivacySettings } from "@/types/contracts";

type DeleteAccountProps = {
  settings: PrivacySettings;
  onChange: (next: PrivacySettings) => void;
};

/** What the request does, before she confirms, and where it stands after. */
export function DeleteAccount({ settings, onChange }: DeleteAccountProps) {
  const t = useTranslations("accountDeletion");
  const tp = useTranslations("privacyControls");
  const locale = useLocale();
  const heading = useRef<HTMLHeadingElement>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const requestedAt = settings.deletion_requested_at;
  const erase = settings.deletion_within_days;
  const backups = settings.backups_kept_days;

  async function request() {
    setNotice(null);
    try {
      onChange(await requestAccountDeletion());
      heading.current?.focus();
      return true;
    } catch {
      setNotice({ text: t("failed"), failed: true });
      return false;
    }
  }

  if (settings.deletion_completed_at) {
    return (
      <PrivacySection
        ref={heading}
        id="delete-account"
        title={t("receipt")}
        about={t("retained")}
        notice={null}
      >
        <p role="status" className="mt-3 text-sm text-text-primary">
          {t("completed", { date: formatDateTime(settings.deletion_completed_at, locale) })}
        </p>
      </PrivacySection>
    );
  }

  const effects = [
    { name: "now", text: t("nowBody") },
    {
      name: "erased",
      text: `${t("erasedBody")} ${erase ? t("eraseTerm", { days: erase }) : t("eraseTermUnset")}`,
    },
    {
      name: "outside",
      text: `${t("outsideBody")} ${t("retained")} ${backups ? t("backupTerm", { days: backups }) : t("backupTermUnset")}`,
    },
  ] as const;

  return (
    <PrivacySection
      ref={heading}
      id="delete-account"
      title={t("title")}
      about={t(requestedAt ? "aboutPending" : "about")}
      notice={notice}
    >
      {requestedAt ? (
        <p
          role="status"
          className="mt-3 rounded-md border border-border bg-surface p-4 text-sm leading-6 text-text-primary"
        >
          {t("status", { date: formatDateTime(requestedAt, locale) })}
        </p>
      ) : null}
      <dl className="mt-4 space-y-3 text-sm leading-6">
        {effects.map((effect) => (
          <div key={effect.name}>
            <dt className="text-text-primary">
              {t(requestedAt && effect.name === "now" ? "stopped" : effect.name)}
            </dt>
            <dd className="text-text-secondary">{effect.text}</dd>
          </div>
        ))}
      </dl>
      {requestedAt ? null : (
        <ConfirmAction
          prompt={t("prompt")}
          cancelLabel={tp("cancel")}
          confirmLabel={t("confirm")}
          className="mt-4"
          onConfirm={request}
        >
          {t("request")}
        </ConfirmAction>
      )}
    </PrivacySection>
  );
}
