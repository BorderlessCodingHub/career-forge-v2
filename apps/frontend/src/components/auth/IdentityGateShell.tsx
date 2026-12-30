"use client";

import { Suspense, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";

import { LocaleSwitch } from "@/components/i18n/LocaleSwitch";
import { BackLink, SplitPage, StudioArt } from "@/components/studio";
import { BrandLockup } from "@/components/ui/BrandLockup";

type IdentityGateShellProps = {
  title?: string;
  lead?: string;
  /** The panel beside the title. */
  children: ReactNode;
  /** Optional data-screen for agent-verify / product docs (password path). */
  screen?: string;
};

export function IdentityGateShell(props: IdentityGateShellProps) {
  // The account pages are built ahead of time, where there is no address to read.
  return (
    <Suspense>
      <Shell {...props} />
    </Suspense>
  );
}

function Shell({ title, lead, children, screen }: IdentityGateShellProps) {
  const t = useTranslations("identity");
  const tc = useTranslations("chrome");
  const params = useSearchParams();
  // She pressed "Create my roadmap" on the bench.
  const starting = params.get("new") === "start";
  return (
    <div data-testid="identity-gate" {...(screen ? { "data-screen": screen } : {})}>
      <header className="relative z-30 border-b border-border" data-testid="identity-gate-topbar">
        <div className="mx-auto flex h-16 w-[90%] max-w-[1320px] items-center justify-between gap-6 min-[901px]:h-[78px]">
          <BrandLockup markSize={32} className="shrink-0" />
          <LocaleSwitch />
        </div>
      </header>
      <SplitPage
        back={
          <BackLink href="/" data-testid="identity-gate-back">
            {tc("bench")}
          </BackLink>
        }
        title={title ?? t(starting ? "newTrailTitle" : "gateTitle")}
        lead={lead ?? t(starting ? "newTrailLead" : "gateLead")}
        art={<StudioArt goalId={params.get("goal") ?? "rag-engineer"} />}
      >
        <div className="st-panel st-form">{children}</div>
      </SplitPage>
    </div>
  );
}
