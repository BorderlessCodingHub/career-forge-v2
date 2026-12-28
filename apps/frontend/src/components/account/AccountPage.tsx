"use client";

import {
  Languages, Layers, LockKeyhole, MessageSquare, RefreshCw, Terminal, UserRound,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useState } from "react";

import { SignOutButton } from "@/components/auth/SignOutButton";
import { LocaleSwitch } from "@/components/i18n/LocaleSwitch";
import { usePrivateData } from "@/components/privacy/usePrivateData";
import { Button, ButtonLink } from "@/components/ui";
import {
  getBillingSummary,
  getIdentityMode,
  getMyProfile,
  getPrivacySettings,
  listLearnerAgentCredentials,
  requestCareerForgePasswordReset,
} from "@/lib/api-client";
import { initialsOf } from "@/lib/initials";

import { NavRow, Panel, PrivateAccountScreen, Row } from "./parts";
import { Quota } from "./Quota";

const RINGS = Array.from({ length: 24 }, (_, index) => index);

export function AccountPage() {
  const t = useTranslations("account");
  return (
    <PrivateAccountScreen
      eyebrow={t("eyebrow")}
      title={t("title")}
      actions={<SignOutButton appearance="ghost" />}
      data-testid="account"
    >
      <AccountPanels />
    </PrivateAccountScreen>
  );
}

function AccountPanels() {
  const t = useTranslations("account");
  const { data: profile, failed, retry } = usePrivateData(getMyProfile);
  const { data: privacy } = usePrivateData(getPrivacySettings);
  const { data: agents } = usePrivateData(listLearnerAgentCredentials);
  const { data: mode } = usePrivateData(getIdentityMode);
  const billing = usePrivateData(getBillingSummary);
  const hours = profile?.intake?.weekly_hours;
  const about = [
    hours ? t("hours", { hours }) : null,
    privacy ? t(privacy.study_reminders ? "remindersOn" : "remindersOff") : null,
  ].filter(Boolean);

  return (
    <div className="ac-grid ac-offset">
      <div className="ac-stack">
        <section className="ac-badge" aria-label={t("badge")}>
          <svg className="ac-engraving" viewBox="0 0 212 200" aria-hidden fill="none" stroke="currentColor" strokeWidth=".8">
            {RINGS.map((i) => (
              <ellipse key={i} cx="140" cy="104" rx={75 + i} ry={20 + i * 2} transform={`rotate(${i * 4 - 78} 140 104)`} />
            ))}
          </svg>
          <div className="ac-between">
            <span className="studio-tag">Career Forge</span>
            <Layers className="h-6 w-6" aria-hidden />
          </div>
          <div className="ac-avatar" aria-hidden>{initialsOf(profile)}</div>
          <div>
            {profile ? (
              <>
                <h2>{profile.display_name ?? t("noName")}</h2>
                <p>{profile.email}</p>
              </>
            ) : failed ? (
              <>
                <p role="alert">{t("profileFailed")}</p>
                <Button type="button" variant="ghost" onClick={retry}>{t("retry")}</Button>
              </>
            ) : (
              <p role="status">{t("loading")}</p>
            )}
          </div>
        </section>
        <Panel title={t("access")}>
          {billing.data ? (
            <Quota summary={billing.data} />
          ) : billing.failed ? (
            <p role="alert">{t("quotaFailed")}</p>
          ) : (
            <p role="status">{t("loading")}</p>
          )}
          <ButtonLink href="/account/subscription" variant="ghost">{t("manageSubscription")}</ButtonLink>
        </Panel>
      </div>
      <div className="ac-stack">
        <Panel title={t("study")}>
          <NavRow href="/account/preferences" icon={UserRound} label={t("preferences")} detail={about.join(" · ")} />
          <NavRow href="/forges" icon={Layers} label={t("trails")} detail={t("trailsNote")} />
          <NavRow
            href="/coding-agent"
            icon={Terminal}
            label={t("agents")}
            detail={
              agents === null ? t("agentsNote")
              : agents.length === 0 ? t("agentsNone")
              : t("agentsCount", { count: agents.length })
            }
          />
        </Panel>
        <Panel title={t("data")}>
          <NavRow href="/privacy" icon={LockKeyhole} label={t("privacy")} detail={t("privacyNote")} />
          {mode?.method === "borderless_password" && profile?.email ? (
            <PasswordRow email={profile.email} />
          ) : null}
          {profile?.email ? (
            <NavRow href="/feedback?from=%2Faccount" icon={MessageSquare} label={t("feedback")} detail={t("feedbackNote")} />
          ) : null}
          <Row icon={Languages} label={t("language")} detail={t("languageNote")}>
            <span><LocaleSwitch /></span>
          </Row>
        </Panel>
      </div>
    </div>
  );
}

/** Works for a Career Forge password. The answer is the same when there is none. */
function PasswordRow({ email }: { email: string }) {
  const t = useTranslations("account");
  const [state, setState] = useState<"idle" | "busy" | "sent" | "failed">("idle");
  const send = useCallback(async () => {
    setState("busy");
    try {
      await requestCareerForgePasswordReset(email);
      setState("sent");
    } catch {
      setState("failed");
    }
  }, [email]);
  return (
    <Row
      icon={RefreshCw}
      label={t("password")}
      detail={
        <span role={state === "failed" ? "alert" : "status"}>
          {t(state === "sent" ? "passwordSent" : state === "failed" ? "passwordFailed" : "passwordNote")}
        </span>
      }
    >
      <Button type="button" variant="ghost" disabled={state === "busy"} onClick={() => void send()}>
        {t("passwordSend")}
      </Button>
    </Row>
  );
}
