"use client";

import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore, type ReactNode } from "react";

import { hasLogoutFailure, signOut, subscribeEmailIdentity } from "@/lib/user-session";

export function SessionBoundary({ children }: { children: ReactNode }) {
  const failed = useSyncExternalStore(subscribeEmailIdentity, hasLogoutFailure, () => false);
  const [busy, setBusy] = useState(false);
  const t = useTranslations("chrome");

  if (!failed && !busy) return children;

  return (
    <main className="grid min-h-screen place-content-center gap-4 p-8">
      <p role="alert" className="max-w-md">{t("signOutFailed")}</p>
      <button
        className="rounded-md border border-border p-3 disabled:opacity-50"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const result = await signOut({ skipConfirm: true });
          if (result !== "signed-out") setBusy(false);
        }}
      >
        {t("retrySignOut")}
      </button>
    </main>
  );
}
