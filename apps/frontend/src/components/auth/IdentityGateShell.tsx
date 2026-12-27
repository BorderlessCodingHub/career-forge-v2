"use client";

import type { ReactNode } from "react";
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

export function IdentityGateShell({ title, lead, children, screen }: IdentityGateShellProps) {
  const t = useTranslations("identity");
  const tc = useTranslations("chrome");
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
          <BackLink href="/welcome" data-testid="identity-gate-back-welcome">
            {tc("backToWelcome")}
          </BackLink>
        }
        title={title ?? t("gateTitle")}
        lead={lead ?? t("gateLead")}
        art={<StudioArt goalId="rag-engineer" />}
      >
        <div className="st-panel st-form">{children}</div>
      </SplitPage>
    </div>
  );
}
