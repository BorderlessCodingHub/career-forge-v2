"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { PrivacySection, type Notice } from "@/components/privacy/PrivacySection";
import { usePrivateData } from "@/components/privacy/usePrivateData";
import { InlineConfirm } from "@/components/ui/InlineConfirm";
import { listShareLinks, revokeOneShareLink } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format-date";
import { useTrailTitle } from "@/lib/trail-title";
import type { ForgeShareSummary } from "@/types/contracts";

export function ShareLinks() {
  const t = useTranslations("privacyControls");
  const trailTitle = useTrailTitle();
  const locale = useLocale();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { data, failed, setData, retry } = usePrivateData(listShareLinks);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  function cancel(id: number) {
    setConfirmId(null);
    setNotice(null);
    document.getElementById(`revoke-share-${id}`)?.focus();
  }

  async function revoke(share: ForgeShareSummary) {
    setBusy(true);
    setNotice(null);
    try {
      await revokeOneShareLink(share.forge_public_id, share.id);
      setData((data ?? []).filter((row) => row.id !== share.id));
      setConfirmId(null);
      setNotice({ text: t("shareRevoked") });
      headingRef.current?.focus();
    } catch {
      setNotice({ text: t("shareRevokeFailed"), failed: true });
    } finally {
      setBusy(false);
    }
  }

  const shares = data ?? [];
  return (
    <PrivacySection
      ref={headingRef}
      id="public-links"
      title={t("shares")}
      about={t("sharesAbout")}
      notice={notice}
      state={failed ? "failed" : data ? "ready" : "loading"}
      onRetry={retry}
    >
      {shares.length === 0 ? (
        <p className="mt-3 text-sm text-text-secondary">{t("sharesEmpty")}</p>
      ) : (
        <ul className="mt-3 divide-y divide-border border-y border-border">
          {shares.map((share) => (
            <li key={share.id} className="py-3" data-testid={`share-link-${share.id}`}>
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 text-xs leading-5 text-text-secondary">
                  <p className="break-words text-sm text-text-primary">{trailTitle(share.forge_title)}</p>
                  <p>{t("linkNumber", { id: share.id })}</p>
                  <p>{t("shareCreated", { date: formatDateTime(share.created_at, locale) })}</p>
                  <p>{t("shareExpires", { date: formatDateTime(share.expires_at, locale) })}</p>
                  {share.evidence_count > 0 ? (
                    <p>{t("shareEvidence", { count: share.evidence_count })}</p>
                  ) : null}
                  {share.is_legacy ? <p className="mt-1 text-warning">{t("shareLegacy")}</p> : null}
                </div>
                <button
                  type="button"
                  id={`revoke-share-${share.id}`}
                  aria-label={t("revokeShareLabel", { id: share.id })}
                  aria-expanded={confirmId === share.id}
                  disabled={busy}
                  className="shrink-0 py-1 text-sm font-medium text-text-secondary hover:text-text-primary disabled:opacity-50"
                  onClick={() => {
                    if (confirmId === share.id) return cancel(share.id);
                    setNotice(null);
                    setConfirmId(share.id);
                  }}
                >
                  {t("revokeShare")}
                </button>
              </div>
              {confirmId === share.id ? (
                <InlineConfirm
                  prompt={t("revokeSharePrompt")}
                  cancelLabel={t("cancel")}
                  confirmLabel={t("confirmRevokeShare")}
                  busy={busy}
                  onCancel={() => cancel(share.id)}
                  onConfirm={() => void revoke(share)}
                />
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </PrivacySection>
  );
}
