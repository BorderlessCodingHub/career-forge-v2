"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { SensitiveNotice } from "@/components/privacy/SensitiveNotice";
import { SharedCopy } from "@/components/share/SharedCopy";
import { Button } from "@/components/ui";
import {
  fetchSharePreview,
  listStudyEvidence,
  mintShareLink,
  type ShareExpiryDays,
} from "@/lib/api-client";
import { evidenceName } from "@/lib/evidence-name";
import { useTrailTitle } from "@/lib/trail-title";
import type {
  EvidencePick,
  ForgeShareMintResponse,
  SharePreview,
  StudyEvidence,
} from "@/types/contracts";

const NOTHING: EvidencePick = { evidence_ids: [], reveal_ids: [] };
/** Same limit as the API. */
const MAX_EVIDENCE = 20;

type ShareReviewProps = {
  publicId: string;
  onCancel: () => void;
  onCreated: (link: ForgeShareMintResponse) => void;
};

export function ShareReview({ publicId, onCancel, onCreated }: ShareReviewProps) {
  const t = useTranslations("sharePrivacy");
  const trailTitle = useTrailTitle();
  const [preview, setPreview] = useState<SharePreview | null>(null);
  const [previewed, setPreviewed] = useState<EvidencePick | null>(null);
  const [evidence, setEvidence] = useState<StudyEvidence[]>([]);
  const [evidenceFailed, setEvidenceFailed] = useState(false);
  const [pick, setPick] = useState(NOTHING);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [days, setDays] = useState<ShareExpiryDays>(7);
  const [busy, setBusy] = useState(false);
  const [notCreated, setNotCreated] = useState<"failed" | "changed" | null>(null);
  const expiryRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    expiryRef.current?.focus();
  }, []);

  useEffect(() => {
    let ignore = false;
    setPreviewFailed(false);
    fetchSharePreview(publicId, pick)
      .then((data) => {
        if (ignore) return;
        setPreview(data);
        setPreviewed(pick);
      })
      .catch(() => {
        if (ignore) return;
        // An older preview would show something else than the link.
        setPreview(null);
        setPreviewFailed(true);
      });
    return () => { ignore = true; };
  }, [pick, publicId, retry]);

  useEffect(() => {
    let ignore = false;
    listStudyEvidence(null, publicId)
      .then((data) => { if (!ignore) setEvidence(data.evidence); })
      .catch(() => { if (!ignore) setEvidenceFailed(true); });
    return () => { ignore = true; };
  }, [publicId, retry]);

  function choose(name: keyof EvidencePick, id: string, chosen: boolean) {
    setPick((current) => {
      const next = { ...current, [name]: current[name].filter((item) => item !== id) };
      if (chosen) next[name].push(id);
      // Ticking it again starts hidden again.
      if (name === "evidence_ids" && !chosen) {
        next.reveal_ids = next.reveal_ids.filter((item) => item !== id);
      }
      return next;
    });
  }

  async function create() {
    if (!preview) return;
    setBusy(true);
    setNotCreated(null);
    try {
      onCreated(
        await mintShareLink(publicId, days, { ...pick, preview_version: preview.version }),
      );
    } catch (error) {
      const changed = (error as { status?: number }).status === 409;
      setNotCreated(changed ? "changed" : "failed");
      if (changed) {
        // She approves the new copy, or none. What she had revealed is hidden again.
        setPreview(null);
        setPick((current) => ({ ...current, reveal_ids: [] }));
        setRetry((n) => n + 1);
      }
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
      {evidence.length > 0 ? (
        <fieldset className="min-w-0 space-y-2" data-testid="share-evidence-pick">
          <legend className="font-medium text-text-primary">{t("pick")}</legend>
          <p>{t("pickNote")}</p>
          <ul className="max-h-60 space-y-2 overflow-y-auto">
            {evidence.map((item) => {
              const chosen = pick.evidence_ids.includes(item.id);
              return (
                <li key={item.id}>
                  <label className="flex items-start gap-2 text-text-primary">
                    <input
                      type="checkbox"
                      className="mt-1 accent-accent"
                      checked={chosen}
                      disabled={!chosen && pick.evidence_ids.length >= MAX_EVIDENCE}
                      onChange={(event) => choose("evidence_ids", item.id, event.target.checked)}
                    />
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      {evidenceName(item)}
                      {item.node_title ? (
                        <span className="block text-xs text-text-secondary">{item.node_title}</span>
                      ) : null}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          {evidence
            .filter((item) => pick.evidence_ids.includes(item.id))
            .map((item) => (
              <SensitiveNotice
                key={item.id}
                title={evidenceName(item)}
                findings={item.sensitive}
                revealed={pick.reveal_ids.includes(item.id)}
                onReveal={(reveal) => choose("reveal_ids", item.id, reveal)}
              />
            ))}
        </fieldset>
      ) : evidenceFailed ? (
        <p role="status">{t("pickFailed")}</p>
      ) : null}
      {preview ? (
        <div
          className="max-h-72 overflow-y-auto rounded-md border border-border bg-bg p-3"
          role="region"
          aria-label={t("previewLabel")}
          tabIndex={0}
        >
          <p className="mb-3 break-words text-base font-semibold text-text-primary">
            {trailTitle(preview.track.title)}
          </p>
          <SharedCopy copy={preview} />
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
      {notCreated === "changed" ? (
        <p role="alert" className="text-warning">{t("changed")}</p>
      ) : notCreated ? (
        <p role="alert" className="text-warning">
          {t("createFailed")}{" "}
          <Link href="/privacy" className="underline">{t("checkLinks")}</Link>
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>{t("cancel")}</Button>
        <Button type="button" disabled={!preview || previewed !== pick || busy} onClick={() => void create()}>
          {t("confirm")}
        </Button>
      </div>
    </fieldset>
  );
}
