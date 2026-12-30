"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { CvSignalList } from "@/components/privacy/CvSignalList";
import { PrivacySection, type Notice } from "@/components/privacy/PrivacySection";
import { usePrivateData } from "@/components/privacy/usePrivateData";
import { ConfirmAction } from "@/components/ui/ConfirmAction";
import { getCvData, keepCvData, removeCvData } from "@/lib/api-client";
import { clearCvAttachment, getCvSignals, setCvSignals } from "@/lib/onboarding-session";
import type { CvData } from "@/types/contracts";

export function CvDataSection() {
  const t = useTranslations("cvData");
  const tp = useTranslations("privacyControls");
  const heading = useRef<HTMLHeadingElement>(null);
  const { data, failed, setData, retry } = usePrivateData(getCvData);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  async function change(save: () => Promise<CvData>): Promise<boolean> {
    setBusy(true);
    setNotice(null);
    try {
      const result = await save();
      // A résumé still waiting for her review is another one, and stays.
      if (!result.waiting && getCvSignals()) setCvSignals(result.confirmed);
      setData(result);
      setNotice({ text: t("removed") });
      heading.current?.focus();
      return true;
    } catch {
      setNotice({ text: t("removeFailed"), failed: true });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function removeAll(): Promise<CvData> {
    await removeCvData();
    clearCvAttachment();
    return { confirmed: null, waiting: null };
  }

  return (
    <PrivacySection
      ref={heading}
      id="cv-data"
      title={t("title")}
      about={t("about")}
      notice={notice}
      state={failed ? "failed" : data ? "ready" : "loading"}
      onRetry={retry}
    >
      {data?.confirmed || data?.waiting ? (
        <div className="mt-4 space-y-4">
          {data.confirmed ? (
            <CvSignalList
              signals={data.confirmed}
              disabled={busy}
              onChange={(next) => void change(() => keepCvData(next))}
            />
          ) : null}
          {data.waiting ? <p className="text-sm text-text-secondary">{t("waiting")}</p> : null}
          <ConfirmAction
            prompt={t("removeAllPrompt")}
            cancelLabel={tp("cancel")}
            confirmLabel={t("removeAllConfirm")}
            disabled={busy}
            onConfirm={() => change(removeAll)}
          >
            {t("removeAll")}
          </ConfirmAction>
        </div>
      ) : (
        <p className="mt-3 text-sm text-text-secondary">{t("empty")}</p>
      )}
    </PrivacySection>
  );
}
