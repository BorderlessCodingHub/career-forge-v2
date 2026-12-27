"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { CvSignalList, hasSignals } from "@/components/privacy/CvSignalList";
import { PrivacySection, type Notice } from "@/components/privacy/PrivacySection";
import { usePrivateData } from "@/components/privacy/usePrivateData";
import { Button } from "@/components/ui/Button";
import { InlineConfirm } from "@/components/ui/InlineConfirm";
import { getCvData, keepCvData, removeCvData } from "@/lib/api-client";
import { getCvSignals, setCvSignals } from "@/lib/onboarding-session";
import type { CvSignals } from "@/types/contracts";

export function CvDataSection() {
  const t = useTranslations("cvData");
  const tp = useTranslations("privacyControls");
  const heading = useRef<HTMLHeadingElement>(null);
  const { data, failed, setData, retry } = usePrivateData(getCvData);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  async function change(save: () => Promise<CvSignals | null>) {
    setBusy(true);
    setNotice(null);
    try {
      const signals = await save();
      setData({ signals, confirmed: data?.confirmed ?? false });
      // The same list may be waiting in this browser for a new roadmap.
      if (getCvSignals()) setCvSignals(signals);
      setAsking(false);
      setNotice({ text: t("removed") });
      heading.current?.focus();
    } catch {
      setNotice({ text: t("removeFailed"), failed: true });
    } finally {
      setBusy(false);
    }
  }

  const signals = data?.signals ?? null;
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
      {hasSignals(signals) ? (
        <div className="mt-4 space-y-4">
          {data?.confirmed ? (
            <CvSignalList
              signals={signals}
              disabled={busy}
              onChange={(next) => void change(async () => (await keepCvData(next)).signals)}
            />
          ) : (
            <p className="text-sm text-text-secondary">{t("waiting")}</p>
          )}
          {asking ? (
            <InlineConfirm
              prompt={t("removeAllPrompt")}
              cancelLabel={tp("cancel")}
              confirmLabel={t("removeAllConfirm")}
              busy={busy}
              onCancel={() => setAsking(false)}
              onConfirm={() =>
                void change(async () => {
                  await removeCvData();
                  return null;
                })
              }
            />
          ) : (
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setAsking(true)}>
              {t("removeAll")}
            </Button>
          )}
        </div>
      ) : (
        <p className="mt-3 text-sm text-text-secondary">{t("empty")}</p>
      )}
    </PrivacySection>
  );
}
