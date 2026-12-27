"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { PrivacySection, type Notice } from "@/components/privacy/PrivacySection";
import { Button } from "@/components/ui/Button";
import { downloadMyData } from "@/lib/api-client";

export function ExportData() {
  const t = useTranslations("dataExport");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  async function download() {
    setBusy(true);
    setNotice(null);
    try {
      await downloadMyData();
      setNotice({ text: t("done") });
    } catch (error) {
      const paused = (error as { status?: number }).status === 409;
      setNotice({ text: t(paused ? "paused" : "failed"), failed: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <PrivacySection id="export" title={t("title")} about={t("about")} notice={notice}>
      <Button
        type="button"
        variant="ghost"
        className="mt-3"
        disabled={busy}
        onClick={() => void download()}
      >
        {t(busy ? "preparing" : "download")}
      </Button>
    </PrivacySection>
  );
}
