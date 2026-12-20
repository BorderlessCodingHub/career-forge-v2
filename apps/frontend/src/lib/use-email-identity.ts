"use client";

import { useEffect, useState } from "react";

import {
  hasEmailIdentity,
  loadEmailIdentitySession,
  subscribeEmailIdentity,
} from "@/lib/user-session";

/** In-memory Email identity after the layout session probe. */
export function useEmailIdentity(): boolean {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    const sync = () => setSignedIn(hasEmailIdentity());
    const unsubscribe = subscribeEmailIdentity(sync);
    void loadEmailIdentitySession()
      .then(sync)
      .catch(() => setSignedIn(false));
    return unsubscribe;
  }, []);

  return signedIn;
}
