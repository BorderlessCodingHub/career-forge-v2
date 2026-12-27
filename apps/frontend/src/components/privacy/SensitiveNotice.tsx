"use client";

import { useTranslations } from "next-intl";

import type { SensitiveFinding } from "@/types/contracts";

type SensitiveNoticeProps = {
  findings: SensitiveFinding[];
  /** The evidence it is about, when several are on screen. */
  title?: string;
  /** Whether it goes out as written. Without a choice, this only warns. */
  revealed?: boolean;
  onReveal?: (revealed: boolean) => void;
};

/** What looks like a secret or personal data, before the evidence goes anywhere. */
export function SensitiveNotice({ findings, title, revealed = false, onReveal }: SensitiveNoticeProps) {
  const t = useTranslations("sensitive");
  if (findings.length === 0) {
    return <p className="text-sm text-text-secondary">{t("limits")}</p>;
  }
  return (
    <div
      className="rounded-md border border-warning/40 bg-surface px-4 py-3 text-sm text-text-secondary"
      data-testid="sensitive-notice"
    >
      <p className="font-medium text-text-primary [overflow-wrap:anywhere]">
        {title ? t("headingFor", { title }) : t("heading")}
      </p>
      <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto">
        {findings.map((item, index) => (
          <li key={index}>
            {t(item.kind)}:{" "}
            <span className="font-mono text-xs text-text-primary [overflow-wrap:anywhere]">
              {item.text.length > 60 ? `${item.text.slice(0, 60)}…` : item.text}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2">{t(onReveal ? (revealed ? "shown" : "hidden") : "warnOnly")}</p>
      {onReveal && (
        <label className="mt-2 flex items-start gap-2 text-text-primary">
          <input
            type="checkbox"
            className="mt-1 accent-accent"
            checked={revealed}
            onChange={(event) => onReveal(event.target.checked)}
          />
          {t("reveal")}
        </label>
      )}
    </div>
  );
}
