"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/Button";
import { InlineConfirm } from "@/components/ui/InlineConfirm";
import { listShareLinks, revokeOneShareLink } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format-date";
import type { ForgeShareSummary } from "@/types/contracts";

export function ShareLinks() {
  const t = useTranslations("privacyControls");
  const locale = useLocale();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [shares, setShares] = useState<ForgeShareSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<"shareRevoked" | "shareRevokeFailed" | null>(null);

  useEffect(() => {
    let ignore = false;
    setFailed(false);
    listShareLinks()
      .then((rows) => { if (!ignore) setShares(rows); })
      .catch(() => { if (!ignore) setFailed(true); });
    return () => { ignore = true; };
  }, [retry]);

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
      setShares((rows) => rows?.filter((row) => row.id !== share.id) ?? null);
      setConfirmId(null);
      setNotice("shareRevoked");
      headingRef.current?.focus();
    } catch {
      setNotice("shareRevokeFailed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-10" aria-labelledby="public-links">
      <h2
        id="public-links"
        ref={headingRef}
        tabIndex={-1}
        className="text-sm font-medium text-text-primary outline-none"
      >
        {t("shares")}
      </h2>
      <p className="mt-2 text-sm leading-6 text-text-secondary">{t("sharesAbout")}</p>
      {notice ? (
        <p
          role={notice === "shareRevokeFailed" ? "alert" : "status"}
          className={`mt-3 text-sm ${notice === "shareRevokeFailed" ? "text-warning" : "text-text-secondary"}`}
        >
          {t(notice)}
        </p>
      ) : null}
      {failed ? (
        <div className="mt-3">
          <p role="alert" className="text-sm text-warning">{t("sharesFailed")}</p>
          <Button type="button" variant="ghost" className="mt-3" onClick={() => setRetry((n) => n + 1)}>
            {t("retry")}
          </Button>
        </div>
      ) : shares === null ? (
        <p role="status" className="mt-3 text-sm text-text-secondary">{t("sharesLoading")}</p>
      ) : shares.length === 0 ? (
        <p className="mt-3 text-sm text-text-secondary">{t("sharesEmpty")}</p>
      ) : (
        <ul className="mt-3 divide-y divide-border border-y border-border">
          {shares.map((share) => (
            <li key={share.id} className="py-3" data-testid={`share-link-${share.id}`}>
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 text-xs leading-5 text-text-secondary">
                  <p className="break-words text-sm text-text-primary">{share.forge_title}</p>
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
    </section>
  );
}
