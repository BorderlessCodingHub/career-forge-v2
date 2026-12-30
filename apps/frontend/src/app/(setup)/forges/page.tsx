"use client";

import { useRouter } from "next/navigation";
import { ArrowRight, MoreHorizontal, Pencil, Plus, RotateCcw, Share2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { ProductEntryGate } from "@/components/auth";
import { LegacyLinksNotice } from "@/components/share/LegacyLinksNotice";
import { ShareReceipt } from "@/components/share/ShareReceipt";
import { ShareReview } from "@/components/share/ShareReview";
import { PageHeading, ProgressBar, Sheet, StudioArt } from "@/components/studio";
import { Button, ButtonLink, InlineConfirm } from "@/components/ui";
import { PaywallPanel } from "@/components/billing/PaywallPanel";
import {
  absoluteAppUrl,
  emailResumeLink,
  getMyProfile,
  listForges,
  mintResumeLink,
  openForge,
  revokeShareLink,
  startForgeRunFromProfile,
  updateForgeTitle,
} from "@/lib/api-client";
import { useDismiss } from "@/lib/hooks/useDismiss";
import { machineOf } from "@/lib/studio-art";
import { useTrailTitle } from "@/lib/trail-title";
import { hydrateOnboardingFromProfile } from "@/lib/profile-reuse";
import { setForgeRunId } from "@/lib/forge-session";
import { isPaywallError, type PaywallError } from "@/lib/paywall";
import { useEmailIdentity } from "@/lib/use-email-identity";
import type { ForgeArtifactSummary, ForgeShareMintResponse } from "@/types/contracts";

type ForgeOverflowMenuProps = {
  publicId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  busy: boolean;
  canEmailResume: boolean;
  copiedResume: boolean;
  emailedResume: boolean;
  onResume: () => void;
  onEmailResume: () => void;
  onRevoke: () => void;
};

function ForgeOverflowMenu({
  publicId,
  open,
  onOpenChange,
  busy,
  canEmailResume,
  copiedResume,
  emailedResume,
  onResume,
  onEmailResume,
  onRevoke,
}: ForgeOverflowMenuProps) {
  const t = useTranslations("recovery");
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => onOpenChange(false), [onOpenChange]);
  useDismiss(open, rootRef, triggerRef, close);

  return (
    <div className="relative" ref={rootRef}>
      <Button
        ref={triggerRef}
        type="button"
        variant="quiet"
        className="px-2"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={menuId}
        aria-label={t("moreActions")}
        id={`forge-overflow-${publicId}`}
        data-testid={`forge-overflow-${publicId}`}
        disabled={busy}
        onClick={() => onOpenChange(!open)}
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden />
      </Button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          className="absolute right-0 z-20 mt-1 min-w-[11rem] rounded-md border border-border bg-surface py-1 shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            className="block w-full px-3 py-2 text-left text-sm text-text-secondary hover:bg-bg hover:text-text-primary disabled:opacity-45"
            data-testid={`forge-resume-${publicId}`}
            disabled={busy}
            onClick={() => {
              onResume();
            }}
          >
            {copiedResume ? t("resumeCopied") : t("copyResume")}
          </button>
          {canEmailResume ? (
            <button
              type="button"
              role="menuitem"
              className="block w-full px-3 py-2 text-left text-sm text-text-secondary hover:bg-bg hover:text-text-primary disabled:opacity-45"
              data-testid={`forge-resume-email-${publicId}`}
              disabled={busy || emailedResume}
              onClick={() => {
                onEmailResume();
              }}
            >
              {emailedResume ? t("resumeEmailed") : t("emailResume")}
            </button>
          ) : null}
          <button
            type="button"
            role="menuitem"
            className="block w-full px-3 py-2 text-left text-sm text-text-secondary hover:bg-bg hover:text-text-primary disabled:opacity-45"
            data-testid={`forge-revoke-${publicId}`}
            disabled={busy}
            onClick={() => {
              onRevoke();
              onOpenChange(false);
            }}
          >
            {t("revokeShare")}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default function ForgesListPage() {
  return (
    <ProductEntryGate>
      <ForgesListPageContent />
    </ProductEntryGate>
  );
}

function ForgesListPageContent() {
  const router = useRouter();
  const t = useTranslations("recovery");
  const share = useTranslations("sharePrivacy");
  const tBench = useTranslations("bench");
  const trailTitle = useTrailTitle();
  const format = useFormatter();
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    publicId: string;
    link: ForgeShareMintResponse;
  } | null>(null);
  const [revokeAllId, setRevokeAllId] = useState<string | null>(null);
  const [revokedAllId, setRevokedAllId] = useState<string | null>(null);
  const [items, setItems] = useState<ForgeArtifactSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [paywall, setPaywall] = useState<PaywallError | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [hasDiagnosis, setHasDiagnosis] = useState(false);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const emailVerified = useEmailIdentity();

  function closeRowPanels() {
    setReviewId(null);
    setRevokeAllId(null);
    setRevokedAllId(null);
  }

  function dismissPanel(trigger: string) {
    document.getElementById(trigger)?.focus();
    closeRowPanels();
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [res, profile] = await Promise.all([
          listForges(),
          getMyProfile().catch(() => null),
        ]);
        if (!cancelled) {
          setItems(res.items);
          // The report sends her here to share the active one.
          const url = new URL(window.location.href);
          if (url.searchParams.get("share") === "active") {
            url.searchParams.delete("share");
            window.history.replaceState(window.history.state, "", url);
            setReviewId(res.items.find((item) => item.is_active)?.public_id ?? null);
          }
          setHasDiagnosis(Boolean(profile?.has_diagnosis));
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : t("failedLoad"));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [t]);

  /** Only for a trail she named: otherwise the goal is already the title. */
  function goalName(item: ForgeArtifactSummary): string | null {
    const name = item.goal_id ? trailTitle(item.goal_id) : null;
    return name === trailTitle(item.title) ? null : name;
  }

  function createdOn(item: ForgeArtifactSummary): string {
    return format.dateTime(new Date(item.created_at), { dateStyle: "medium" });
  }

  async function handleOpen(publicId: string) {
    setBusyId(publicId);
    setError(null);
    setMenuOpenId(null);
    try {
      await openForge(publicId);
      router.push("/roadmap");
    } catch (err) {
      setBusyId(null);
      setError(err instanceof Error ? err.message : t("failedOpen"));
    }
  }

  async function copyResumeLink(publicId: string): Promise<void> {
    setBusyId(`${publicId}-resume`);
    setError(null);
    try {
      const minted = await mintResumeLink(publicId);
      const url = absoluteAppUrl(minted.path);
      await navigator.clipboard.writeText(url);
      setCopied(`${publicId}-resume`);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("failedMint"));
    } finally {
      setBusyId(null);
    }
  }

  async function handleEmailResume(publicId: string): Promise<void> {
    setBusyId(`${publicId}-email-resume`);
    setError(null);
    try {
      await emailResumeLink(publicId);
      setCopied(`${publicId}-email-resume`);
      setMenuOpenId(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("failedEmail"),
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleRevoke(publicId: string) {
    setBusyId(`${publicId}-revoke`);
    setError(null);
    try {
      await revokeShareLink(publicId);
      if (receipt?.publicId === publicId) setReceipt(null);
      closeRowPanels();
      setRevokedAllId(publicId);
      // The trigger is disabled until this request settles.
      setTimeout(() => document.getElementById(`forge-overflow-${publicId}`)?.focus());
    } catch (err) {
      setError(t("failedRevoke"));
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveTitle(publicId: string) {
    const next = editTitle.trim();
    if (!next) {
      setError(t("titleEmpty"));
      return;
    }
    setBusyId(`${publicId}-title`);
    setError(null);
    try {
      const updated = await updateForgeTitle(publicId, next);
      setItems((prev) =>
        prev.map((item) => (item.public_id === publicId ? updated : item)),
      );
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("failedRename"));
    } finally {
      setBusyId(null);
    }
  }

  async function handleReforgeFromProfile() {
    setBusyId("reforge");
    setError(null);
    setPaywall(null);
    try {
      const profile = await getMyProfile();
      if (!profile.has_diagnosis || !profile.diagnosis) {
        setError(t("noDiagnosis"));
        setBusyId(null);
        return;
      }
      const hydrated = hydrateOnboardingFromProfile(profile);
      if (hydrated) {
        router.push("/onboarding/edit");
        return;
      }
      const forge = await startForgeRunFromProfile();
      setForgeRunId(forge.run_id);
      router.push("/forge");
    } catch (err) {
      setBusyId(null);
      if (isPaywallError(err)) {
        setPaywall(err);
        return;
      }
      setError(
        err instanceof Error ? err.message : t("failedStart"),
      );
    }
  }

  const otherPrimary = editingId !== null || reviewId !== null || paywall !== null;

  return (
    <main className="studio-page" data-width="wide" data-screen="forges-list">
      <PageHeading
        eyebrow={t("eyebrow")}
        title={t("title")}
        actions={
          items.length > 0 ? (
            <ButtonLink href="/?new=1" variant="ghost">
              {t("newTrail")}
              <Plus className="h-4 w-4" aria-hidden />
            </ButtonLink>
          ) : null
        }
      />
      <div className="space-y-6">
        <LegacyLinksNotice />

        {loading ? <p className="text-text-secondary">{t("loading")}</p> : null}
        {paywall ? <PaywallPanel checkoutAvailable={paywall.checkoutAvailable} /> : null}
        {error ? (
          <p role="alert" className="text-sm text-danger" data-testid="forges-error">
            {error}
          </p>
        ) : null}
        {!loading && items.length === 0 ? (
          <div className="st-stack items-start">
            <p className="st-copy">{t("empty")}</p>
            <ButtonLink href="/?new=1">{t("startOne")}</ButtonLink>
          </div>
        ) : null}

        <ul className="st-library">
          {items.map((item) => (
            <li
              key={item.public_id}
              className={`st-panel st-stack ${
                [reviewId, revokeAllId, receipt?.publicId].includes(item.public_id)
                  ? "col-span-full"
                  : ""
              }`}
              data-testid={`forge-row-${item.public_id}`}
            >
              <div className="st-between">
                <p className="studio-tag">
                  {item.is_active ? (
                    <>
                      <b aria-hidden /> {t("active")}
                    </>
                  ) : (
                    tBench(`short.${machineOf(item.goal_id)}`)
                  )}
                </p>
                {editingId !== item.public_id ? (
                  <div className="flex">
                    <Button
                      variant="quiet"
                      data-testid={`forge-rename-${item.public_id}`}
                      disabled={busyId !== null}
                      onClick={() => {
                        setMenuOpenId(null);
                        closeRowPanels();
                        setEditingId(item.public_id);
                        setEditTitle(trailTitle(item.title));
                      }}
                    >
                      {t("rename")}
                      <Pencil className="h-4 w-4" aria-hidden />
                    </Button>
                    <ForgeOverflowMenu
                      publicId={item.public_id}
                      open={menuOpenId === item.public_id}
                      onOpenChange={(open) => {
                        setMenuOpenId(open ? item.public_id : null);
                        if (open) closeRowPanels();
                      }}
                      busy={busyId !== null}
                      canEmailResume={emailVerified}
                      copiedResume={copied === `${item.public_id}-resume`}
                      emailedResume={copied === `${item.public_id}-email-resume`}
                      onResume={() => void copyResumeLink(item.public_id)}
                      onEmailResume={() => void handleEmailResume(item.public_id)}
                      onRevoke={() => setRevokeAllId(item.public_id)}
                    />
                  </div>
                ) : null}
              </div>
              <Sheet>
                <StudioArt goalId={item.goal_id} value={1 + item.validated} compact />
              </Sheet>
              {editingId === item.public_id ? (
                <div className="st-stack">
                  <input
                    className="st-input"
                    aria-label={t("name")}
                    value={editTitle}
                    data-testid={`forge-title-input-${item.public_id}`}
                    onChange={(e) => setEditTitle(e.target.value)}
                    maxLength={200}
                  />
                  <div className="st-row">
                    <Button
                      data-testid={`forge-title-save-${item.public_id}`}
                      disabled={busyId !== null}
                      onClick={() => void handleSaveTitle(item.public_id)}
                    >
                      {t("save")}
                    </Button>
                    <Button
                      variant="quiet"
                      disabled={busyId !== null}
                      onClick={() => setEditingId(null)}
                    >
                      {t("cancel")}
                    </Button>
                  </div>
                </div>
              ) : (
                <h2 className="[overflow-wrap:anywhere]">{trailTitle(item.title)}</h2>
              )}
              <div className="st-between">
                <p>{t("validatedOf", { validated: item.validated, total: item.skills })}</p>
                {item.study_pct !== null ? (
                  <strong>{t("studyPct", { pct: item.study_pct })}</strong>
                ) : null}
              </div>
              {item.study_pct !== null ? (
                <ProgressBar value={item.study_pct} max={100} label={t("studyLabel")} />
              ) : null}
              <small className="text-text-secondary">
                {[goalName(item), t("createdOn", { date: createdOn(item) })]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
              <div className="st-row">
                <Button
                  variant={item.is_active && !otherPrimary ? "primary" : "ghost"}
                  data-testid={`forge-open-${item.public_id}`}
                  disabled={busyId !== null}
                  onClick={() => void handleOpen(item.public_id)}
                >
                  {t("open")}
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Button>
                <Button
                  variant="quiet"
                  id={`forge-share-${item.public_id}`}
                  data-testid={`forge-share-${item.public_id}`}
                  disabled={busyId !== null}
                  onClick={() => {
                    setMenuOpenId(null);
                    closeRowPanels();
                    setReviewId(item.public_id);
                  }}
                >
                  {t("share")}
                  <Share2 className="h-4 w-4" aria-hidden />
                </Button>
              </div>
              {reviewId === item.public_id ? (
                <ShareReview
                  publicId={item.public_id}
                  onCancel={() => dismissPanel(`forge-share-${item.public_id}`)}
                  onCreated={(link) => {
                    closeRowPanels();
                    setReceipt({ publicId: item.public_id, link });
                  }}
                />
              ) : null}
              {revokeAllId === item.public_id ? (
                <InlineConfirm
                  prompt={share("revokeAllPrompt")}
                  cancelLabel={t("cancel")}
                  confirmLabel={share("confirmRevokeAll")}
                  busy={busyId !== null}
                  onCancel={() => dismissPanel(`forge-overflow-${item.public_id}`)}
                  onConfirm={() => void handleRevoke(item.public_id)}
                />
              ) : null}
              {revokedAllId === item.public_id ? (
                <p role="status" className="mt-3 text-sm text-text-secondary">
                  {share("revokedAll")}
                </p>
              ) : null}
              {receipt?.publicId === item.public_id ? (
                <ShareReceipt
                  key={receipt.link.id}
                  publicId={item.public_id}
                  link={receipt.link}
                  onRevoked={() => {
                    setReceipt(null);
                    document.getElementById(`forge-overflow-${item.public_id}`)?.focus();
                  }}
                />
              ) : null}
            </li>
          ))}
        </ul>
        {hasDiagnosis ? (
          <div className="st-row st-actions">
            <Button
              variant="quiet"
              data-testid="forges-reforge-profile"
              disabled={busyId !== null}
              onClick={() => void handleReforgeFromProfile()}
            >
              {t("reuseProfile")}
              <RotateCcw className="h-4 w-4" aria-hidden />
            </Button>
            <small className="text-text-secondary">{t("reuse")}</small>
          </div>
        ) : null}
      </div>
    </main>
  );
}
