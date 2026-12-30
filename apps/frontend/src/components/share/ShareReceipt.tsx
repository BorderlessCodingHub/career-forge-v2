"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui";
import { absoluteAppUrl, revokeOneShareLink } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format-date";
import type { ForgeShareMintResponse } from "@/types/contracts";

type ShareReceiptProps = {
  publicId: string;
  link: ForgeShareMintResponse;
  onRevoked: () => void;
};

/** The server keeps only a hash, so this is the one place the address can be read. */
export function ShareReceipt({ publicId, link, onRevoked }: ShareReceiptProps) {
  const t = useTranslations("sharePrivacy");
  const privacy = useTranslations("privacyControls");
  const locale = useLocale();
  const url = absoluteAppUrl(link.path);
  const [copied, setCopied] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [revokeFailed, setRevokeFailed] = useState(false);

  const copy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }, [url]);

  useEffect(() => {
    void copy();
  }, [copy]);

  async function revoke() {
    setBusy(true);
    setRevokeFailed(false);
    try {
      await revokeOneShareLink(publicId, link.id);
      onRevoked();
    } catch {
      setRevokeFailed(true);
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 space-y-3 text-sm text-text-secondary" data-testid="share-receipt">
      <p>{privacy("linkNumber", { id: link.id })}</p>
      <p role="status">
        {copied === null ? null : `${t(copied ? "copied" : "copyFailed")} `}
        <time dateTime={link.expires_at}>
          {t("expires", { date: formatDateTime(link.expires_at, locale) })}
        </time>
      </p>
      <input
        readOnly
        aria-label={t("address")}
        className="w-full min-w-0 rounded-md border border-border bg-bg px-3 py-2 text-text-primary"
        value={url}
        onFocus={(event) => event.target.select()}
      />
      <p>{t("addressOnce")}</p>
      {revokeFailed ? <p role="alert" className="text-warning">{t("revokeFailed")}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="ghost" disabled={busy} onClick={() => void copy()}>
          {t("copyAgain")}
        </Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={() => void revoke()}>
          {t("revokeThis")}
        </Button>
      </div>
    </div>
  );
}
