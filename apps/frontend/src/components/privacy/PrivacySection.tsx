"use client";

import { useTranslations } from "next-intl";
import { forwardRef, type ReactNode } from "react";

import { Button } from "@/components/ui/Button";

export type Notice = { text: string; failed?: boolean } | null;

type PrivacySectionProps = {
  id: string;
  title: string;
  about: string;
  notice?: Notice;
  /** Set for a section that reads its own data. */
  state?: "loading" | "failed" | "ready";
  onRetry?: () => void;
  children?: ReactNode;
};

/** One subject on the privacy page. The ref is its heading, to take the focus back. */
export const PrivacySection = forwardRef<HTMLHeadingElement, PrivacySectionProps>(
  function PrivacySection({ id, title, about, notice, state = "ready", onRetry, children }, ref) {
    const t = useTranslations("privacyControls");
    return (
      <section className="mt-10" aria-labelledby={id}>
        <h2 id={id} ref={ref} tabIndex={-1} className="text-sm font-medium text-text-primary outline-none">
          {title}
        </h2>
        <p className="mt-2 text-sm leading-6 text-text-secondary">{about}</p>
        {notice ? (
          <p
            role={notice.failed ? "alert" : "status"}
            className={`mt-3 text-sm ${notice.failed ? "text-warning" : "text-text-secondary"}`}
          >
            {notice.text}
          </p>
        ) : null}
        {state === "loading" ? (
          <p role="status" className="mt-3 text-sm text-text-secondary">{t("sectionLoading")}</p>
        ) : state === "failed" ? (
          <div className="mt-3">
            <p role="alert" className="text-sm text-warning">{t("sectionFailed")}</p>
            <Button type="button" variant="ghost" className="mt-3" onClick={onRetry}>
              {t("retry")}
            </Button>
          </div>
        ) : (
          children
        )}
      </section>
    );
  },
);
