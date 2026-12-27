"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import {
  BorderlessOAuthError,
  completeBorderlessOAuth,
} from "@/lib/api-client";
import { SIGN_IN_PATH, takeReturnPath } from "@/lib/entry";

export default function BorderlessCallbackPage() {
  const t = useTranslations("identity");
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const backRef = useRef<string | null>(null);

  useEffect(() => {
    // Read before the sign-in, which may clear what this browser kept.
    const back = (backRef.current ??= takeReturnPath());
    const failed = `${back}${back.includes("?") ? "&" : "?"}oauth=failed`;
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");
    if (params.get("error") || !code || !state) {
      router.replace(failed);
      return;
    }
    let cancelled = false;
    void completeBorderlessOAuth(code, state)
      .then(() => {
        if (!cancelled) router.replace(back);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (
          err instanceof BorderlessOAuthError &&
          (err.status === 403 || err.status === 409)
        ) {
          setMessage(err.message);
          return;
        }
        router.replace(failed);
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <main className="min-h-screen grid-dots flex items-center justify-center p-8">
      <div className="flex flex-col items-center">
        <p className="text-sm text-text-secondary" data-testid="borderless-oauth-callback">
          {message ?? t("borderlessOAuthWorking")}
        </p>
        {message ? (
          <Link
            href={SIGN_IN_PATH}
            className="mt-4 text-sm text-accent-ink underline-offset-2 hover:underline"
            data-testid="borderless-oauth-back"
          >
            {t("backToCareerForge")}
          </Link>
        ) : null}
      </div>
    </main>
  );
}
