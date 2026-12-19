"use client";

import { useEffect } from "react";

import { loadEmailIdentitySession } from "@/lib/user-session";

/** Load Email identity once into memory. Drops the pre-cookie localStorage JWT. */
export function EmailSessionHydrator() {
  useEffect(() => {
    void loadEmailIdentitySession().catch(() => {
      // ProductEntryGate surfaces probe failures on gated routes.
    });
  }, []);
  return null;
}
