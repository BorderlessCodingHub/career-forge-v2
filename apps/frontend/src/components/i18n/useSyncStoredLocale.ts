"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { getMyProfile, updateMyLocale } from "@/lib/api-client";
import { readLocaleCookie, syncStoredLocale, writeLocaleCookie } from "@/lib/locale";
import { loadEmailIdentitySession } from "@/lib/user-session";

export function useSyncStoredLocale(active: boolean) {
  const router = useRouter();

  useEffect(() => {
    if (!active) return;
    void loadEmailIdentitySession()
      .then((externalId) => {
        if (!externalId) return;
        return syncStoredLocale({
          readCookie: () => readLocaleCookie(),
          writeCookie: writeLocaleCookie,
          readStored: async () => (await getMyProfile()).ui_locale,
          persist: updateMyLocale,
          refresh: () => router.refresh(),
        });
      })
      .catch(() => undefined);
  }, [active, router]);
}
