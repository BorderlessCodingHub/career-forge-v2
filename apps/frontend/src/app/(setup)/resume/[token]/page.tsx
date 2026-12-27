"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui";
import { BrandLockup } from "@/components/ui/BrandLockup";
import {
  ResumeConflictError,
  consumeResumeLink,
  discardPendingAdopt,
  listForges,
  openForge,
  switchPendingAdopt,
} from "@/lib/api-client";

type Phase =
  | { status: "working" }
  | { status: "conflict"; localCount: number }
  | { status: "done" }
  | { status: "failed"; reason: "unavailable" | "switch" };

async function openActiveOrNewest(): Promise<void> {
  const { items } = await listForges();
  const target = items.find((item) => item.is_active) ?? items[0];
  if (target) {
    await openForge(target.public_id);
  }
}

export default function ResumeForgePage() {
  const params = useParams<{ token: string }>();
  const token = params.token;
  const router = useRouter();
  const t = useTranslations("resumeLink");
  const [phase, setPhase] = useState<Phase>({ status: "working" });
  const ranRef = useRef(false);

  useEffect(() => {
    if (!token || ranRef.current) return;
    ranRef.current = true;
    let cancelled = false;

    (async () => {
      try {
        await consumeResumeLink(token);
        if (cancelled) return;
        await openActiveOrNewest();
        if (cancelled) return;
        setPhase({ status: "done" });
        router.replace("/roadmap");
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ResumeConflictError) {
          setPhase({ status: "conflict", localCount: 1 });
          try {
            const { items } = await listForges();
            if (!cancelled) {
              setPhase({ status: "conflict", localCount: items.length });
            }
          } catch {
            /* keep count=1 */
          }
          return;
        }
        setPhase({
          status: "failed",
          reason: "unavailable",
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token, router]);

  async function handleSwitchToResume() {
    setPhase({ status: "working" });
    try {
      await switchPendingAdopt();
      await openActiveOrNewest();
      setPhase({ status: "done" });
      router.replace("/roadmap");
    } catch {
      setPhase({
        status: "failed",
        reason: "switch",
      });
    }
  }

  async function handleKeepLocal() {
    try {
      await discardPendingAdopt();
    } catch {
      /* still leave the resume visit */
    }
    router.replace("/forges");
  }

  return (
    <main
      className="studio-page grid min-h-[70vh] place-content-center"
      data-screen="resume-consume"
    >
      <div className="mx-auto max-w-md space-y-4 text-center">
        <div className="flex justify-center pb-2">
          <BrandLockup />
        </div>
        {phase.status === "working" ? (
          <p className="text-text-secondary" data-testid="resume-working">
            {t("restoring")}
          </p>
        ) : null}

        {phase.status === "conflict" ? (
          <div className="space-y-4 text-left" data-testid="resume-conflict">
            <h1 className="text-2xl font-semibold text-text-primary text-center">
              {t("conflict")}
            </h1>
            <p className="text-text-secondary text-center">
              {t("conflictNote", { count: phase.localCount })}
            </p>
            <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
              <Button
                data-testid="resume-keep-local"
                onClick={() => void handleKeepLocal()}
              >
                {t("keepLocal")}
              </Button>
              <Button
                variant="ghost"
                data-testid="resume-switch"
                onClick={() => void handleSwitchToResume()}
              >
                {t("switchToLink")}
              </Button>
            </div>
          </div>
        ) : null}

        {phase.status === "failed" ? (
          <>
            <h1 className="text-2xl font-semibold text-text-primary">
              {t("unavailable")}
            </h1>
            <p className="text-text-secondary" data-testid="resume-error">
              {t(phase.reason === "switch" ? "switchFailed" : "unavailableNote")}
            </p>
            <Link
              href="/"
              data-button="primary"
              className="bg-accent px-4 text-sm text-white"
              data-testid="resume-home"
            >
              {t("goHome")}
            </Link>
          </>
        ) : null}
      </div>
    </main>
  );
}
