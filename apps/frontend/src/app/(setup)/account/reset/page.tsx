"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";

import { IdentityGateShell } from "@/components/auth/IdentityGateShell";
import { Button } from "@/components/ui";
import { isExpiredAccountLink } from "@/lib/account-link";
import { resetCareerForgePassword } from "@/lib/api-client";
import { SIGN_IN_PATH } from "@/lib/entry";

const PASSWORD_MIN_LENGTH = 8;

export default function ResetCareerForgePasswordPage() {
  const t = useTranslations("identity");
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);

  async function handleSubmit() {
    const token = new URLSearchParams(window.location.search).get("token") ?? "";
    if (!token) {
      setExpired(true);
      return;
    }
    if (password.length < PASSWORD_MIN_LENGTH) {
      setError(t("passwordTooShort"));
      return;
    }
    if (password !== confirmPassword) {
      setError(t("passwordMismatch"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await resetCareerForgePassword(token, password);
      router.push(SIGN_IN_PATH);
    } catch (err) {
      if (isExpiredAccountLink(err)) setExpired(true);
      else setError(t("couldNotSavePassword"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <IdentityGateShell
      screen="account-reset"
      title={t("resetTitle")}
      lead={t("resetLead")}
    >
        <h2>{t("chooseNewPassword")}</h2>
        {expired ? (
          <>
            <p className="text-sm text-text-primary" data-testid="account-link-expired">
              {t("linkExpired")}
            </p>
            <Link
              href="/?account=forgot"
              className="w-fit text-sm font-semibold text-accent-ink underline-offset-2 hover:underline"
              data-testid="account-link-again"
            >
              {t("requestAnotherLink")}
            </Link>
          </>
        ) : (
          <form
            className="st-stack"
            onSubmit={(event) => {
              event.preventDefault();
              void handleSubmit();
            }}
          >
            <label className="st-field">
              <span>{t("password")}</span>
              <input
                type="password"
                autoComplete="new-password"
                value={password}
                disabled={busy}
                data-testid="account-reset-password"
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <label className="st-field">
              <span>{t("confirmPassword")}</span>
              <input
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                disabled={busy}
                data-testid="account-reset-confirm"
                onChange={(event) => setConfirmPassword(event.target.value)}
              />
            </label>
            <Button type="submit" className="w-full" disabled={busy} data-testid="account-reset-submit">
              {t("chooseNewPassword")}
            </Button>
            {error ? (
              <p className="text-sm text-danger" data-testid="account-reset-error">
                {error}
              </p>
            ) : null}
          </form>
        )}
    </IdentityGateShell>
  );
}
