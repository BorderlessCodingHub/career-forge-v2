"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { SharedRoadmapNodes } from "@/components/share/SharedRoadmapNodes";
import { Button } from "@/components/ui";
import { fetchSharePreview, mintShareLink, type ShareExpiryDays } from "@/lib/api-client";
import type { ForgeShareMintResponse, RoadmapResponse } from "@/types/contracts";

type ShareReviewProps = {
  publicId: string;
  onCancel: () => void;
  onCreated: (link: ForgeShareMintResponse) => void;
};

export function ShareReview({ publicId, onCancel, onCreated }: ShareReviewProps) {
  const t = useTranslations("sharePrivacy");
  const [preview, setPreview] = useState<RoadmapResponse | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [days, setDays] = useState<ShareExpiryDays>(7);
  const [busy, setBusy] = useState(false);
  const [createFailed, setCreateFailed] = useState(false);
  const expiryRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    expiryRef.current?.focus();
  }, []);

  useEffect(() => {
    let ignore = false;
    setPreviewFailed(false);
    fetchSharePreview(publicId)
      .then((data) => { if (!ignore) setPreview(data); })
      .catch(() => { if (!ignore) setPreviewFailed(true); });
    return () => { ignore = true; };
  }, [publicId, retry]);

  async function create() {
    setBusy(true);
    setCreateFailed(false);
    try {
      onCreated(await mintShareLink(publicId, days));
    } catch {
      setCreateFailed(true);
      setBusy(false);
    }
  }

  return (
    <fieldset
      className="mt-4 min-w-0 space-y-3 rounded-md border border-border px-4 pb-4 text-sm text-text-secondary"
      disabled={busy}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !busy) onCancel();
      }}
    >
      <legend className="px-1 font-medium text-text-primary">{t("heading")}</legend>
      <p>{t("visible")}</p>
      {preview ? (
        <div
          className="max-h-72 overflow-y-auto rounded-md border border-border bg-bg p-3"
          role="region"
          aria-label={t("previewLabel")}
          tabIndex={0}
        >
          <p className="mb-3 break-words text-base font-semibold text-text-primary">
            {preview.track.title}
          </p>
          <SharedRoadmapNodes nodes={preview.nodes} />
        </div>
      ) : previewFailed ? (
        <div>
          <p role="alert" className="text-warning">{t("previewFailed")}</p>
          <Button type="button" variant="ghost" className="mt-2" onClick={() => setRetry((n) => n + 1)}>
            {t("retry")}
          </Button>
        </div>
      ) : (
        <p role="status">{t("previewLoading")}</p>
      )}
      <p>{t("private")}</p>
      <label className="flex flex-wrap items-center gap-2 py-1 text-text-primary">
        {t("expiry")}
        <select
          ref={expiryRef}
          className="rounded-md border border-border bg-bg px-3 py-2"
          value={days}
          onChange={(event) => setDays(Number(event.target.value) as ShareExpiryDays)}
        >
          <option value="1">{t("oneDay")}</option>
          <option value="7">{t("sevenDays")}</option>
          <option value="30">{t("thirtyDays")}</option>
        </select>
      </label>
      {createFailed ? (
        <p role="alert" className="text-warning">
          {t("createFailed")}{" "}
          <Link href="/privacy" className="underline">{t("checkLinks")}</Link>
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>{t("cancel")}</Button>
        <Button type="button" disabled={!preview || busy} onClick={() => void create()}>
          {t("confirm")}
        </Button>
      </div>
    </fieldset>
  );
}
