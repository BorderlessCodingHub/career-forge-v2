"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/Button";
import {
  type ForgeShareSummary,
  listForges,
  listShareLinks,
  revokeOneShareLink,
} from "@/lib/api-client";

type OwnedShare = ForgeShareSummary & { publicId: string; title: string };

async function loadShares(): Promise<OwnedShare[]> {
  const { items } = await listForges();
  const perForge = await Promise.all(
    items.map(async ({ public_id: publicId, title }) =>
      (await listShareLinks(publicId)).map((share) => ({ ...share, publicId, title })),
    ),
  );
  return perForge.flat();
}

export function ShareLinks() {
  const t = useTranslations("privacyControls");
  const locale = useLocale();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [shares, setShares] = useState<OwnedShare[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<"shareRevoked" | "shareRevokeFailed" | null>(null);

  useEffect(() => {
    let ignore = false;
    setFailed(false);
    loadShares()
      .then((rows) => { if (!ignore) setShares(rows); })
      .catch(() => { if (!ignore) setFailed(true); });
    return () => { ignore = true; };
  }, [retry]);

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });

  function cancel(id: number) {
    setConfirmId(null);
    setNotice(null);
    document.getElementById(`revoke-share-${id}`)?.focus();
  }

  async function revoke(share: OwnedShare) {
    setBusy(true);
    setNotice(null);
    try {
      await revokeOneShareLink(share.publicId, share.id);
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
    <section className="mt-8" aria-labelledby="public-links">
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
                  <p className="break-words text-sm text-text-primary">{share.title}</p>
                  <p>{t("shareCreated", { date: formatDate(share.created_at) })}</p>
                  <p>{t("shareExpires", { date: formatDate(share.expires_at) })}</p>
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
                <div
                  role="group"
                  aria-labelledby={`revoke-share-prompt-${share.id}`}
                  aria-busy={busy}
                  className="mt-3 rounded-md border border-border bg-surface p-4"
                  onKeyDown={(event) => {
                    if (event.key === "Escape" && !busy) cancel(share.id);
                  }}
                >
                  <p id={`revoke-share-prompt-${share.id}`} className="text-sm leading-6 text-text-primary">
                    {t("revokeSharePrompt")}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button type="button" variant="ghost" autoFocus disabled={busy} onClick={() => cancel(share.id)}>
                      {t("cancel")}
                    </Button>
                    <Button type="button" disabled={busy} onClick={() => void revoke(share)}>
                      {t("confirmRevokeShare")}
                    </Button>
                  </div>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
