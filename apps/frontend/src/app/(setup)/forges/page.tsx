"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleDot, MoreHorizontal, Plus } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";

import { ProductEntryGate } from "@/components/auth";
import { LegacyLinksNotice } from "@/components/share/LegacyLinksNotice";
import { ShareReceipt } from "@/components/share/ShareReceipt";
import { ShareReview } from "@/components/share/ShareReview";
import { PageHeading } from "@/components/studio";
import { Button, InlineConfirm } from "@/components/ui";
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
  onShare: () => void;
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
  onShare,
  onResume,
  onEmailResume,
  onRevoke,
}: ForgeOverflowMenuProps) {
  const t = useTranslations("recovery");
  const share = useTranslations("sharePrivacy");
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        onOpenChange(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onOpenChange(false);
      }
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onOpenChange]);

  return (
    <div className="relative" ref={rootRef}>
      <Button
        type="button"
        variant="ghost"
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
            data-testid={`forge-share-${publicId}`}
            disabled={busy}
            onClick={() => {
              onShare();
            }}
          >
            {share("review")}
          </button>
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

  function dismissPanel(publicId: string) {
    document.getElementById(`forge-overflow-${publicId}`)?.focus();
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

  return (
    <main
      className="studio-page"
      data-screen="forges-list"
    >
      <div className="space-y-6">
        <PageHeading
          eyebrow={t("eyebrow")}
          title={t("title")}
          lead={t("lead")}
          actions={
            <Link href="/?new=1" data-button="ghost" className="border border-border px-4 text-sm">
              {t("newTrail")}
              <Plus className="h-4 w-4" aria-hidden />
            </Link>
          }
        />

        <LegacyLinksNotice />

        {hasDiagnosis ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border px-5 py-4">
            <p className="text-sm text-text-secondary">
              {t("reuse")}
            </p>
            <Button
              variant="ghost"
              data-testid="forges-reforge-profile"
              disabled={busyId !== null}
              onClick={() => void handleReforgeFromProfile()}
            >
              {t("reforge")}
            </Button>
          </div>
        ) : null}

        {loading ? (
          <p className="text-text-secondary">{t("loading")}</p>
        ) : null}
        {paywall ? (
          <PaywallPanel checkoutAvailable={paywall.checkoutAvailable} />
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-danger" data-testid="forges-error">
            {error}
          </p>
        ) : null}
        {!loading && items.length === 0 ? (
          <p className="text-text-secondary">
            {t("empty")}{" "}
            <Link href="/?new=1" className="text-accent-ink">
              {t("startOne")}
            </Link>
            .
          </p>
        ) : null}

        <ul className="space-y-3">
          {items.map((item) => (
            <li
              key={item.public_id}
              className={`rounded-card border bg-surface p-5 ${item.is_active ? "border-accent" : "border-border"}`}
              data-testid={`forge-row-${item.public_id}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 basis-40">
                  {editingId === item.public_id ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        className="min-h-11 min-w-0 flex-1 basis-40 rounded-md border border-border bg-bg px-3 text-sm text-text-primary"
                        aria-label={t("name")}
                        value={editTitle}
                        data-testid={`forge-title-input-${item.public_id}`}
                        onChange={(e) => setEditTitle(e.target.value)}
                        maxLength={200}
                      />
                      <Button
                        data-testid={`forge-title-save-${item.public_id}`}
                        disabled={busyId !== null}
                        onClick={() => void handleSaveTitle(item.public_id)}
                      >
                        {t("save")}
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={busyId !== null}
                        onClick={() => setEditingId(null)}
                      >
                        {t("cancel")}
                      </Button>
                    </div>
                  ) : (
                    <>
                      {item.is_active ? (
                        <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-accent-ink">
                          <CircleDot className="h-3.5 w-3.5" aria-hidden />
                          {t("active")}
                        </p>
                      ) : null}
                      <h2 className="text-lg text-text-primary [overflow-wrap:anywhere]">
                        {trailTitle(item.title)}
                      </h2>
                    </>
                  )}
                  <p className="mt-0.5 text-sm text-text-secondary">
                    {[goalName(item), t("createdOn", { date: createdOn(item) })].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    variant={item.is_active && editingId === null ? "primary" : "ghost"}
                    data-testid={`forge-open-${item.public_id}`}
                    disabled={busyId !== null}
                    onClick={() => void handleOpen(item.public_id)}
                  >
                    {t("open")}
                  </Button>
                  {editingId !== item.public_id ? (
                    <Button
                      variant="ghost"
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
                    </Button>
                  ) : null}
                  {editingId !== item.public_id ? (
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
                      onShare={() => {
                        setMenuOpenId(null);
                        setReviewId(item.public_id);
                      }}
                      onResume={() => void copyResumeLink(item.public_id)}
                      onEmailResume={() =>
                        void handleEmailResume(item.public_id)
                      }
                      onRevoke={() => setRevokeAllId(item.public_id)}
                    />
                  ) : null}
                </div>
              </div>
              {reviewId === item.public_id ? (
                <ShareReview
                  publicId={item.public_id}
                  onCancel={() => dismissPanel(item.public_id)}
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
                  onCancel={() => dismissPanel(item.public_id)}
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
      </div>
    </main>
  );
}
