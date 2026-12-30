"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";

import { ExperienceFields } from "@/components/diagnosis/ExperienceFields";
import { usePrivateData } from "@/components/privacy/usePrivateData";
import { Button, ButtonLink } from "@/components/ui";
import { getMyProfile, getPrivacySettings, updateMyProfile, updateStudyReminders } from "@/lib/api-client";
import { PROFILE_CHANGED } from "@/lib/initials";
import type { YearsXpRange } from "@/lib/onboarding-session";
import type { MeProfileResponse, PrivacySettings, ReminderChange } from "@/types/contracts";

import { Panel, PrivateAccountScreen } from "./parts";

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export function PreferencesPage() {
  const t = useTranslations("preferences");
  const ta = useTranslations("account");
  return (
    <PrivateAccountScreen
      back={{ href: "/account", label: ta("title") }}
      title={t("title")}
      lead={t("lead")}
      data-testid="preferences"
    >
      <Preferences />
    </PrivateAccountScreen>
  );
}

function Preferences() {
  const t = useTranslations("preferences");
  const profile = usePrivateData(getMyProfile);
  const privacy = usePrivateData(getPrivacySettings);
  if (profile.failed || privacy.failed) {
    return (
      <div className="ac-stack justify-items-start">
        <p role="alert">{t("loadFailed")}</p>
        <Button
          type="button"
          onClick={() => {
            profile.retry();
            privacy.retry();
          }}
        >
          {t("retry")}
        </Button>
      </div>
    );
  }
  if (!profile.data || !privacy.data) return <p role="status">{t("loading")}</p>;
  return <PreferencesForm profile={profile.data} privacy={privacy.data} />;
}

/** Only what differs from what was loaded or saved here. Another tab may have changed the rest. */
function changed<T extends object>(from: T, to: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(to).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(from[key as keyof T])),
  ) as Partial<T>;
}

function PreferencesForm({ profile, privacy }: { profile: MeProfileResponse; privacy: PrivacySettings }) {
  const t = useTranslations("preferences");
  const intake = profile.has_diagnosis ? profile.intake : null;
  const closing = Boolean(privacy.deletion_requested_at);
  const [name, setName] = useState(profile.display_name ?? "");
  const [aim, setAim] = useState(intake?.motivation ?? "");
  const [years, setYears] = useState<YearsXpRange | "">(intake?.years_xp ?? "");
  const [hours, setHours] = useState<number | null>(intake?.weekly_hours ?? null);
  const [remind, setRemind] = useState(privacy.study_reminders);
  const [days, setDays] = useState<number[]>(privacy.reminder_schedule?.days ?? []);
  const [time, setTime] = useState(privacy.reminder_schedule?.time.slice(0, 5) ?? "19:00");
  const [state, setState] = useState<"idle" | "busy" | "saved" | "failed" | "blank">("idle");
  const [kept, setKept] = useState(() => ({
    profile: {
      display_name: profile.display_name ?? "",
      motivation: aim,
      years_xp: years || null,
      weekly_hours: hours,
    },
    reminders: {
      study_reminders: remind,
      reminder_schedule: privacy.reminder_schedule
        ? { ...privacy.reminder_schedule, time: privacy.reminder_schedule.time.slice(0, 5) }
        : null,
    },
  }));
  // The time is hers: the one of this browser, unless she changes nothing.
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const saved = kept.reminders.reminder_schedule;
  const untouched = saved && saved.time === time && saved.days.join() === days.join();
  const timezone = untouched ? saved.timezone : here;
  const busy = state === "busy";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const now = {
      profile: {
        display_name: name.trim(),
        motivation: aim.trim(),
        years_xp: years || null,
        weekly_hours: hours,
      },
      reminders: {
        study_reminders: remind,
        reminder_schedule: days.length > 0 ? { days, time, timezone } : null,
      } satisfies ReminderChange,
    };
    if ((intake && !now.profile.motivation) || (kept.profile.display_name && !now.profile.display_name)) {
      setState("blank");
      return;
    }
    setState("busy");
    try {
      const about = changed(kept.profile, now.profile);
      if (Object.keys(about).length > 0) await updateMyProfile(about);
      setKept((before) => ({ ...before, profile: now.profile }));
      const reminders = closing ? {} : changed<ReminderChange>(kept.reminders, now.reminders);
      if (Object.keys(reminders).length > 0) await updateStudyReminders(reminders);
      setKept((before) => ({ ...before, reminders: now.reminders }));
      window.dispatchEvent(new Event(PROFILE_CHANGED));
      setState("saved");
    } catch {
      setState("failed");
    }
  }

  const problem = state === "failed" ? "saveFailed" : state === "blank" ? "blank" : null;
  const strengths = profile.diagnosis?.strengths ?? [];
  return (
    <form onSubmit={(event) => void submit(event)} onChange={() => setState("idle")}>
      <div className="ac-grid">
        <Panel title={t("learning")}>
          <fieldset className="ac-stack" disabled={busy}>
            <legend className="sr-only">{t("learning")}</legend>
            <label className="st-field">
              <span>{t("name")}</span>
              <input
                value={name}
                required={Boolean(profile.display_name)}
                maxLength={45}
                autoComplete="name"
                data-testid="preferences-name"
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <p className="ac-detail">{t("nameNote")}</p>
            {intake ? (
              <>
                <label className="st-field">
                  <span>{t("aim")}</span>
                  <textarea
                    rows={3}
                    required
                    maxLength={280}
                    value={aim}
                    data-testid="preferences-aim"
                    onChange={(event) => setAim(event.target.value)}
                  />
                </label>
                <ExperienceFields
                  yearsXp={years}
                  weeklyHours={hours}
                  onYearsXp={setYears}
                  onWeeklyHours={setHours}
                />
              </>
            ) : (
              <p className="ac-detail">{t("noDiagnosis")}</p>
            )}
          </fieldset>
        </Panel>
        <div className="ac-stack">
          <Panel title={t("skills")}>
            <p className="ac-detail">{strengths.length > 0 ? strengths.join(" · ") : t("skillsEmpty")}</p>
          </Panel>
          <Panel title={t("reminders")}>
            <fieldset className="ac-stack" disabled={closing || busy}>
              <legend className="sr-only">{t("reminders")}</legend>
              <label className="ac-option">
                <input
                  type="checkbox"
                  checked={remind}
                  data-testid="preferences-remind"
                  onChange={(event) => setRemind(event.target.checked)}
                />
                {t("remind")}
              </label>
              <p className="ac-detail">{t("remindNote")}</p>
              <fieldset className="ac-days">
                <legend>{t("days")}</legend>
                {DAYS.map((day, index) => (
                  <label key={day}>
                    <input
                      type="checkbox"
                      aria-label={t(`long.${day}`)}
                      checked={days.includes(index)}
                      onChange={(event) =>
                        setDays(
                          event.target.checked
                            ? [...days, index].sort((a, b) => a - b)
                            : days.filter((chosen) => chosen !== index),
                        )
                      }
                    />
                    <span aria-hidden>{t(`short.${day}`)}</span>
                  </label>
                ))}
              </fieldset>
              {days.length > 0 ? (
                <>
                  <label className="st-field">
                    <span>{t("time")}</span>
                    <input type="time" required value={time} onChange={(event) => setTime(event.target.value)} />
                  </label>
                  <p className="ac-detail">{t("timezone", { zone: timezone.replaceAll("_", " ") })}</p>
                </>
              ) : (
                <p className="ac-detail">{t("anyDay")}</p>
              )}
            </fieldset>
            {closing ? <p className="ac-detail">{t("closing")}</p> : null}
          </Panel>
        </div>
      </div>
      <div className="ac-actions mt-6">
        <Button type="submit" disabled={busy} data-testid="preferences-save">
          {t(busy ? "saving" : "save")}
          <Check className="h-[17px] w-[17px]" aria-hidden />
        </Button>
        <ButtonLink href="/account" variant="quiet">{t("cancel")}</ButtonLink>
        <p role={problem ? "alert" : "status"} className={problem ? "text-warning" : undefined}>
          {problem ? t(problem) : state === "saved" ? t("saved") : null}
        </p>
      </div>
    </form>
  );
}
